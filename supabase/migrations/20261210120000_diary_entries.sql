-- Diário de hoje (Etapa 3, rodada 33): uma entrada por dia, com texto, humor
-- opcional (1 = Difícil a 5 = Ótimo) e o caminho de uma foto opcional (a foto em
-- si fica para a fase do Storage). Só a dona lê e grava (RLS).
--
-- Também redefine as três funções da conta para incluir a tabela nova:
--   - load_relational_account (copiada de 20261208003000_remove_dead_relational_tables.sql)
--   - apply_relational_changes (copiada de 20261208003100_rename_has_totp_aal2.sql)
--   - clear_relational_data (copiada de 20261208003100_rename_has_totp_aal2.sql)
-- O resto de cada função é idêntico à versão anterior; só a tabela nova entra nas listas.
begin;

create table public.diary_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  legacy_id text,
  entry_date date not null,
  body text not null default '' check (char_length(body) <= 20000),
  mood smallint check (mood between 1 and 5),
  photo_path text check (photo_path is null or char_length(photo_path) <= 500),
  is_test_data boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, entry_date)
);

create unique index diary_entries_legacy_id_unique
  on public.diary_entries (user_id, legacy_id) where legacy_id is not null;
create index diary_entries_user_date_idx
  on public.diary_entries (user_id, entry_date desc) where deleted_at is null;

create trigger diary_entries_set_updated_at
  before update on public.diary_entries
  for each row execute function public.set_updated_at();
create trigger enforce_authenticated_owner
  before insert or update of user_id on public.diary_entries
  for each row execute function public.enforce_authenticated_owner();

alter table public.diary_entries enable row level security;
create policy diary_entries_select_own on public.diary_entries
  for select to authenticated
  using (user_id = (select auth.uid()) and public.is_authenticated_user());
create policy diary_entries_insert_own on public.diary_entries
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_authenticated_user());
create policy diary_entries_update_own on public.diary_entries
  for update to authenticated
  using (user_id = (select auth.uid()) and public.is_authenticated_user())
  with check (user_id = (select auth.uid()) and public.is_authenticated_user());
create policy diary_entries_delete_own on public.diary_entries
  for delete to authenticated
  using (user_id = (select auth.uid()) and public.is_authenticated_user());
grant select, insert, update, delete on public.diary_entries to authenticated;
revoke all on public.diary_entries from public, anon;

-- 1. load_relational_account com diary_entries.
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
    'diary_entries', coalesce((select jsonb_agg(to_jsonb(t)) from public.diary_entries as t), '[]'::jsonb),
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

-- 2. apply_relational_changes com diary_entries na allowlist.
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
    'task_tag_assignments', 'weekly_reflections', 'daily_checkins', 'diary_entries',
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

-- 3. clear_relational_data apaga também o diário.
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
    'diary_entries', 'daily_checkins', 'weekly_reflections', 'task_tag_assignments', 'subtasks', 'tasks', 'tags', 'task_lists'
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

commit;
