-- Apaga as tabelas relacionais mortas do Pomodoro e das notificações push
-- (timer_state, pomodoro_daily_stats e push_subscriptions).
--
-- Os dados já tinham sido apagados em 20261123230000_remove_pomodoro_data.sql,
-- mas as tabelas ficaram porque três funções ainda as listavam. Esta migration
-- redefine essas funções sem elas e só depois apaga as tabelas:
--   - load_relational_account (snapshot da conta)
--   - apply_relational_changes (allowlist de escrita)
--   - clear_relational_data (ordem de limpeza da conta)
-- Também tira 'timer_state' da lista de tabelas aceitas em trash_records.
--
-- NÃO apaga as tabelas de treino (gym_templates, gym_template_exercises,
-- gym_logs): o app ainda as lê e grava em src/js/data/relational-account-store.js,
-- mesmo sem tela de treino. Nem as fatias 'pomodoro' do cofre legado
-- (user_data/user_keys), que continuam em uso pelo importador legado.
begin;

-- 1. load_relational_account sem timer_state e pomodoro_daily_stats.
create or replace function public.load_relational_account(p_include_cycle boolean default true)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  account_snapshot jsonb;
begin
  if (select auth.uid()) is null then
    raise exception 'Uma sessão autenticada é necessária para carregar os dados.'
      using errcode = '28000';
  end if;

  select jsonb_build_object(
    'profiles', coalesce((select jsonb_agg(to_jsonb(t)) from public.profiles as t), '[]'::jsonb),
    'user_settings', coalesce((select jsonb_agg(to_jsonb(t)) from public.user_settings as t), '[]'::jsonb),
    'task_lists', coalesce((select jsonb_agg(to_jsonb(t)) from public.task_lists as t), '[]'::jsonb),
    'tags', coalesce((select jsonb_agg(to_jsonb(t)) from public.tags as t), '[]'::jsonb),
    'tasks', coalesce((select jsonb_agg(to_jsonb(t)) from public.tasks as t), '[]'::jsonb),
    'subtasks', coalesce((select jsonb_agg(to_jsonb(t)) from public.subtasks as t), '[]'::jsonb),
    'task_tag_assignments', coalesce((select jsonb_agg(to_jsonb(t)) from public.task_tag_assignments as t), '[]'::jsonb),
    'weekly_reflections', coalesce((select jsonb_agg(to_jsonb(t)) from public.weekly_reflections as t), '[]'::jsonb),
    'daily_checkins', coalesce((select jsonb_agg(to_jsonb(t)) from public.daily_checkins as t), '[]'::jsonb),
    'habits', coalesce((select jsonb_agg(to_jsonb(t)) from public.habits as t), '[]'::jsonb),
    'habit_logs', coalesce((select jsonb_agg(to_jsonb(t)) from public.habit_logs as t), '[]'::jsonb),
    'water_logs', coalesce((select jsonb_agg(to_jsonb(t)) from public.water_logs as t), '[]'::jsonb),
    'gym_templates', coalesce((select jsonb_agg(to_jsonb(t)) from public.gym_templates as t), '[]'::jsonb),
    'gym_template_exercises', coalesce((select jsonb_agg(to_jsonb(t)) from public.gym_template_exercises as t), '[]'::jsonb),
    'gym_logs', coalesce((select jsonb_agg(to_jsonb(t)) from public.gym_logs as t), '[]'::jsonb),
    'finance_accounts', coalesce((select jsonb_agg(to_jsonb(t)) from public.finance_accounts as t), '[]'::jsonb),
    'finance_recurrences', coalesce((select jsonb_agg(to_jsonb(t)) from public.finance_recurrences as t), '[]'::jsonb),
    'finance_transactions', coalesce((select jsonb_agg(to_jsonb(t)) from public.finance_transactions as t), '[]'::jsonb),
    'finance_budgets', coalesce((select jsonb_agg(to_jsonb(t)) from public.finance_budgets as t), '[]'::jsonb),
    'finance_goals', coalesce((select jsonb_agg(to_jsonb(t)) from public.finance_goals as t), '[]'::jsonb),
    'cycle_periods', case when p_include_cycle
      then coalesce((select jsonb_agg(to_jsonb(t)) from public.cycle_periods as t), '[]'::jsonb)
      else '[]'::jsonb end,
    'cycle_days', case when p_include_cycle
      then coalesce((select jsonb_agg(to_jsonb(t)) from public.cycle_days as t), '[]'::jsonb)
      else '[]'::jsonb end,
    'weight_logs', coalesce((select jsonb_agg(to_jsonb(t)) from public.weight_logs as t), '[]'::jsonb),
    'trash_records', coalesce((select jsonb_agg(to_jsonb(t)) from public.trash_records as t
      where p_include_cycle or t.collection not in ('cycle', 'cycleLog')), '[]'::jsonb)
  ) into account_snapshot;

  return account_snapshot;
end;
$$;

revoke all on function public.load_relational_account(boolean) from public, anon;
grant execute on function public.load_relational_account(boolean) to authenticated;

-- 2. apply_relational_changes sem timer_state, pomodoro_daily_stats e
--    push_subscriptions na allowlist (o restante é idêntico a
--    20261105100000_daily_checkins.sql).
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
  if not public.has_totp_aal2() then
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

-- 3. clear_relational_data sem push_subscriptions, pomodoro_daily_stats e
--    timer_state na ordem de limpeza (o restante é idêntico a
--    20261125213000_security_and_cleanup_hardening.sql).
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
  if (select auth.uid()) is null or not public.has_totp_aal2() then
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

-- 4. A lixeira não aceita mais 'timer_state' como tabela de entidade. Apaga
--    primeiro eventuais registros órfãos que ainda citem as tabelas mortas,
--    para a validação da constraint não falhar.
delete from public.trash_records
where entity_table in ('timer_state', 'pomodoro_daily_stats', 'push_subscriptions');

alter table public.trash_records
  drop constraint if exists trash_records_entity_table_check;
alter table public.trash_records
  add constraint trash_records_entity_table_check check (entity_table in (
    'tasks', 'habits', 'water_logs', 'cycle_periods', 'cycle_days',
    'finance_accounts', 'finance_transactions', 'finance_budgets',
    'finance_goals', 'finance_recurrences'
  )) not valid;
alter table public.trash_records
  validate constraint trash_records_entity_table_check;

-- 5. Apaga as tabelas mortas. As policies *_own_aal2, os triggers
--    *_set_updated_at e enforce_authenticated_owner e os índices *_user_id_idx
--    delas somem junto com as tabelas.
drop table if exists public.pomodoro_daily_stats;
drop table if exists public.timer_state;
drop table if exists public.push_subscriptions;

-- 6. Trava: nenhuma das três tabelas pode existir e nenhuma das três funções
--    redefinidas pode continuar citando elas.
do $$
declare
  definition text;
begin
  if to_regclass('public.pomodoro_daily_stats') is not null
    or to_regclass('public.timer_state') is not null
    or to_regclass('public.push_subscriptions') is not null then
    raise exception 'As tabelas mortas do Pomodoro/push não foram apagadas';
  end if;

  for definition in
    select pg_get_functiondef(p.oid)
    from pg_proc as p
    join pg_namespace as n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('load_relational_account', 'apply_relational_changes', 'clear_relational_data')
  loop
    if definition ilike '%pomodoro_daily_stats%'
      or definition ilike '%timer_state%'
      or definition ilike '%push_subscriptions%' then
      raise exception 'Uma função redefinida ainda cita uma tabela morta';
    end if;
  end loop;
end;
$$;

commit;
