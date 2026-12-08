-- Renomeia public.has_totp_aal2() para public.is_authenticated_user().
--
-- A função já não verifica MFA desde 20261028200000_remove_mfa_requirement.sql:
-- ela só delega para has_authenticated_user() (auth.uid() não nulo). O nome
-- antigo mente, e as policies *_own_aal2 carregam o mesmo nome errado.
--
-- O novo nome é is_authenticated_user() porque has_authenticated_user() já
-- existe e faz exatamente a mesma coisa; criar outro has_* duplicado só
-- trocaria uma confusão por outra. Uma consolidação futura pode apontar tudo
-- para has_authenticated_user() e apagar esta função, mas isso é outro passo.
--
-- ATENÇÃO: um rename sozinho NÃO basta. As policies guardam a referência como
-- OID e sobrevivem ao rename, mas os corpos das funções PL/pgSQL são guardados
-- como texto-fonte e resolvidos por nome a cada parse: renomear sem redefinir
-- quebra apply_relational_changes, clear_relational_data e
-- enforce_authenticated_owner com "function public.has_totp_aal2() does not
-- exist". Por isso esta migration redefine as três com o nome novo.
begin;

alter function public.has_totp_aal2() rename to is_authenticated_user;

comment on function public.is_authenticated_user() is
  'Verifica apenas se há uma sessão autenticada; não exige MFA.';

revoke all on function public.is_authenticated_user() from public, anon;
grant execute on function public.is_authenticated_user() to authenticated;

-- 1. apply_relational_changes com o nome novo (o restante é idêntico a
--    20261208003000_remove_dead_relational_tables.sql).
create or replace function public.apply_relational_changes(p_changes jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  change jsonb;
  table_name text;
  version_column text;
  column_list text;
  selected_columns text;
  update_list text;
  conflict_target text;
  rows_value jsonb;
  row_value jsonb;
  version_value jsonb;
  current_updated_at timestamptz;
  expected_updated_at timestamptz;
  changed_versions jsonb;
  deleted_versions jsonb;
  table_versions jsonb;
  result jsonb := '[]'::jsonb;
  replace_missing boolean;
  table_allowlist constant text[] := array[
    'profiles', 'user_settings', 'task_lists', 'tags', 'tasks', 'subtasks',
    'task_tag_assignments', 'weekly_reflections', 'daily_checkins',
    'habits', 'habit_logs', 'water_logs',
    'gym_templates', 'gym_template_exercises', 'gym_logs', 'finance_accounts',
    'finance_recurrences', 'finance_transactions', 'finance_budgets', 'finance_goals',
    'cycle_periods', 'cycle_days', 'weight_logs', 'trash_records'
  ];
begin
  if not public.is_authenticated_user() then
    raise exception 'Uma sessão autenticada é obrigatória';
  end if;
  if jsonb_typeof(p_changes) <> 'array' or octet_length(p_changes::text) > 10000000 then
    raise exception 'Formato ou tamanho de gravação inválido';
  end if;

  for change in select value from jsonb_array_elements(p_changes)
  loop
    table_name := change ->> 'table';
    rows_value := change -> 'rows';
    if not table_name = any(table_allowlist)
      or jsonb_typeof(rows_value) <> 'array'
      or (change ? 'expected_versions' and jsonb_typeof(change -> 'expected_versions') <> 'array')
      or (change ? 'replace_missing' and jsonb_typeof(change -> 'replace_missing') <> 'boolean') then
      raise exception 'Tabela ou lote de gravação inválido';
    end if;

    conflict_target := case
      when table_name in ('profiles', 'user_settings') then 'user_id'
      else 'id'
    end;
    version_column := conflict_target;
    replace_missing := coalesce((change ->> 'replace_missing')::boolean, true);
    perform pg_advisory_xact_lock(hashtextextended(
      table_name || ':' || auth.uid()::text,
      0
    ));

    select
      string_agg(format('%I', attribute.attname), ', ' order by attribute.attnum),
      string_agg(format('(record_value).%I', attribute.attname), ', ' order by attribute.attnum),
      string_agg(
        format('%1$I = excluded.%1$I', attribute.attname),
        ', ' order by attribute.attnum
      ) filter (where attribute.attname not in ('id', 'created_at', 'updated_at'))
    into column_list, selected_columns, update_list
    from pg_catalog.pg_attribute as attribute
    where attribute.attrelid = format('public.%I', table_name)::regclass
      and attribute.attnum > 0
      and not attribute.attisdropped
      and attribute.attname not in ('created_at', 'updated_at');

    for version_value in
      select value
      from jsonb_array_elements(coalesce(change -> 'expected_versions', '[]'::jsonb))
    loop
      expected_updated_at := nullif(version_value ->> 'expected_updated_at', '')::timestamptz;
      perform pg_advisory_xact_lock(hashtextextended(
        table_name || ':' || (version_value ->> version_column),
        0
      ));
      execute format(
        'select target.updated_at from public.%I target where target.%I = ($1 ->> %L)::uuid for update',
        table_name,
        version_column,
        version_column
      )
      into current_updated_at
      using version_value;

      if current_updated_at is distinct from expected_updated_at then
        raise exception using
          errcode = 'P0001',
          message = 'version_conflict: A linha foi atualizada em outro dispositivo. Recarregue os dados da conta e tente novamente.';
      end if;
    end loop;

    for row_value in select value from jsonb_array_elements(rows_value)
    loop
      if row_value ? 'expected_updated_at' then
        expected_updated_at := nullif(row_value ->> 'expected_updated_at', '')::timestamptz;
        perform pg_advisory_xact_lock(hashtextextended(
          table_name || ':' || (row_value ->> version_column),
          0
        ));
        execute format(
          'select target.updated_at from public.%I target where target.%I = ($1 ->> %L)::uuid for update',
          table_name,
          version_column,
          version_column
        )
        into current_updated_at
        using row_value;

        if current_updated_at is distinct from expected_updated_at then
          raise exception using
            errcode = 'P0001',
            message = 'version_conflict: A linha foi atualizada em outro dispositivo. Recarregue os dados da conta e tente novamente.';
        end if;
      end if;
    end loop;

    if jsonb_array_length(rows_value) > 0 then
      execute format(
        'with saved as (
           insert into public.%I (%s)
           select %s from jsonb_populate_recordset(null::public.%I, $1) as record_value
           on conflict (%I) do update set %s
           returning id, user_id, updated_at
         )
         select coalesce(
           jsonb_agg(jsonb_build_object(''id'', id, ''user_id'', user_id, ''updated_at'', updated_at)),
           ''[]''::jsonb
         ) from saved',
        table_name,
        column_list,
        selected_columns,
        table_name,
        conflict_target,
        update_list
      )
      into changed_versions
      using rows_value;
    else
      changed_versions := '[]'::jsonb;
    end if;

    table_versions := changed_versions;
    if replace_missing and exists (
      select 1
      from pg_catalog.pg_attribute as attribute
      where attribute.attrelid = format('public.%I', table_name)::regclass
        and attribute.attname = 'deleted_at'
        and not attribute.attisdropped
    ) then
      execute format(
        'with deleted as (
           update public.%I target
           set deleted_at = now()
           where target.user_id = (select auth.uid())
             and target.deleted_at is null
             and target.id <> all(coalesce(
               array(select (record_value ->> ''id'')::uuid from jsonb_array_elements($1) as record_value),
               array[]::uuid[]
             ))
           returning target.id, target.user_id, target.updated_at
         )
         select coalesce(
           jsonb_agg(jsonb_build_object(''id'', id, ''user_id'', user_id, ''updated_at'', updated_at)),
           ''[]''::jsonb
         ) from deleted',
        table_name
      )
      into deleted_versions
      using rows_value;
      table_versions := table_versions || deleted_versions;
    end if;

    result := result || jsonb_build_array(jsonb_build_object(
      'table', table_name,
      'rows', table_versions
    ));
  end loop;

  return result;
end;
$$;

revoke all on function public.apply_relational_changes(jsonb) from public, anon;
grant execute on function public.apply_relational_changes(jsonb) to authenticated;

-- 2. clear_relational_data com o nome novo (o restante é idêntico a
--    20261208003000_remove_dead_relational_tables.sql).
create or replace function public.clear_relational_data()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  table_name text;
  table_order constant text[] := array[
    'trash_records', 'weight_logs', 'cycle_days', 'cycle_periods',
    'finance_transactions', 'finance_recurrences', 'finance_goals', 'finance_budgets',
    'finance_accounts', 'gym_logs',
    'gym_template_exercises', 'gym_templates', 'water_logs',
    'habit_logs', 'habits',
    'daily_checkins', 'weekly_reflections', 'task_tag_assignments', 'subtasks', 'tasks', 'tags', 'task_lists'
  ];
begin
  if (select auth.uid()) is null or not public.is_authenticated_user() then
    raise exception 'Uma sessão autenticada é obrigatória';
  end if;

  foreach table_name in array table_order
  loop
    execute format(
      'delete from public.%I where user_id = (select auth.uid())',
      table_name
    );
  end loop;

  insert into public.profiles (user_id)
  values ((select auth.uid()))
  on conflict (user_id) do update
  set display_name = '',
      preferred_name = '',
      sex = null,
      age = null,
      weight_kg = null,
      height_cm = null,
      timezone = 'America/Sao_Paulo',
      theme = 'rose',
      appearance = '{}'::jsonb;

  insert into public.user_settings (user_id)
  values ((select auth.uid()))
  on conflict (user_id) do update
  set preferences = '{}'::jsonb,
      enabled_areas = '{}'::jsonb,
      account_types = array['checking', 'savings', 'investment']::text[];
end;
$$;

revoke all on function public.clear_relational_data() from public, anon;
grant execute on function public.clear_relational_data() to authenticated;

-- 3. enforce_authenticated_owner com o nome novo (o restante é idêntico a
--    20261127000000_relational_owner_enforcement.sql). Os triggers que a
--    chamam continuam valendo; só o corpo muda.
create or replace function public.enforce_authenticated_owner()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not public.is_authenticated_user() then
    raise exception using
      errcode = 'P0001',
      message = 'Uma sessão autenticada é obrigatória';
  end if;

  new.user_id := (select auth.uid());
  return new;
end;
$$;

revoke all on function public.enforce_authenticated_owner() from public, anon;
grant execute on function public.enforce_authenticated_owner() to authenticated;

-- 4. Renomeia as policies *_own_aal2 para *_own em todas as tabelas públicas
--    (ex.: tasks_select_own_aal2 vira tasks_select_own). O corpo das policies
--    passa a citar is_authenticated_user() automaticamente com o rename,
--    porque policies guardam a referência por OID.
do $$
declare
  policy_record record;
  new_name text;
begin
  for policy_record in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and policyname like '%_aal2'
  loop
    new_name := replace(policy_record.policyname, '_aal2', '');
    if exists (
      select 1 from pg_policies
      where schemaname = 'public'
        and tablename = policy_record.tablename
        and policyname = new_name
    ) then
      raise exception 'Conflito ao renomear policy em public.%: % já existe',
        policy_record.tablename, new_name;
    end if;
    execute format(
      'alter policy %I on public.%I rename to %I',
      policy_record.policyname, policy_record.tablename, new_name
    );
  end loop;
end;
$$;

-- Trava: o nome antigo não pode existir mais em função nenhuma, no texto-fonte
-- de função nenhuma nem em policy nenhuma do schema public, e as três funções
-- redefinidas precisam citar o nome novo.
-- (Usa prosrc em vez de pg_get_functiondef: a deparse falha em pelo menos uma
-- função deste schema.)
do $$
declare
  source text;
begin
  if to_regprocedure('public.has_totp_aal2()') is not null then
    raise exception 'A função has_totp_aal2() ainda existe';
  end if;

  if to_regprocedure('public.is_authenticated_user()') is null then
    raise exception 'A função is_authenticated_user() não existe';
  end if;

  if exists (
    select 1 from pg_policies
    where schemaname = 'public' and policyname ilike '%aal2%'
  ) then
    raise exception 'Ainda existe policy com aal2 no nome no schema public';
  end if;

  for source in
    select p.prosrc
    from pg_proc as p
    join pg_namespace as n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('apply_relational_changes', 'clear_relational_data', 'enforce_authenticated_owner')
  loop
    if source ilike '%has_totp_aal2%' then
      raise exception 'Uma função ainda cita has_totp_aal2()';
    end if;
    if source not ilike '%is_authenticated_user%' then
      raise exception 'Uma função não cita is_authenticated_user()';
    end if;
  end loop;
end;
$$;

commit;
