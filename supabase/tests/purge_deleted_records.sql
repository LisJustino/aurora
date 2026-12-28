-- Prova que a limpeza diária tira do banco o que foi apagado de vez, e só isso.
--
-- Roda no banco local do CI depois das migrations, no mesmo padrão de
-- supabase/tests/rls_isolation.sql. Tudo dentro de uma transação, com
-- rollback no fim, para não deixar lixo no banco de teste.

begin;

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values (
  'c7c0d0e7-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', 'limpeza@example.invalid', '',
  now(), '{"provider":"email","providers":["email"]}'::jsonb,
  '{"name":"Limpeza","preferred_name":"Limpeza","age_confirmed":true}'::jsonb,
  now(), now()
);

-- Os registros nascem com a sessão da dona, como no app. A limpeza roda sem sessão nenhuma.
select set_config(
  'request.jwt.claims',
  '{"sub":"c7c0d0e7-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1","amr":[{"method":"password"}]}',
  true
);

-- 1. O que cada registro deve fazer.
create temporary table cases (
  what text primary key,
  table_name text not null,
  stays boolean not null,
  id uuid not null default gen_random_uuid()
) on commit drop;

create function pg_temp.id_of(p_what text) returns uuid
language sql stable as $$ select id from pg_temp.cases where what = p_what $$;

insert into cases (what, table_name, stays) values
  ('tarefa viva', 'tasks', true),
  ('subtarefa tirada da tarefa viva', 'subtasks', false),
  ('tarefa apagada de vez', 'tasks', false),
  ('subtarefa viva da tarefa apagada de vez', 'subtasks', false),
  ('tarefa apagada há uma hora', 'tasks', true),
  ('tarefa na lixeira', 'tasks', true),
  ('subtarefa dela', 'subtasks', true),
  ('etiqueta dela', 'task_tag_assignments', true),
  ('lista que só ela usa', 'task_lists', true),
  ('entrada dela na lixeira', 'trash_records', true),
  ('tarefa há 31 dias na lixeira', 'tasks', false),
  ('lista que só a vencida usava', 'task_lists', false),
  ('entrada vencida', 'trash_records', false),
  ('tarefa tirada da lixeira há uma hora', 'tasks', true),
  ('entrada tirada há uma hora', 'trash_records', true),
  ('tarefa tirada da lixeira há dois dias', 'tasks', false),
  ('entrada tirada há dois dias', 'trash_records', false),
  ('etiqueta viva', 'tags', true),
  ('etiqueta que ninguém usa', 'tags', false),
  ('hábito vivo', 'habits', true),
  ('dia marcado', 'habit_logs', true),
  ('dia desmarcado', 'habit_logs', false),
  ('hábito na lixeira', 'habits', true),
  ('dia do hábito na lixeira', 'habit_logs', true),
  ('entrada do hábito', 'trash_records', true),
  ('conta na lixeira', 'finance_accounts', true),
  ('lançamento da conta na lixeira', 'finance_transactions', true),
  ('entrada da conta', 'trash_records', true),
  ('entrada do lançamento', 'trash_records', true),
  ('conta apagada de vez', 'finance_accounts', false),
  ('lançamento da conta apagada de vez', 'finance_transactions', false),
  ('conta fixa da conta apagada de vez', 'finance_recurrences', false),
  ('cartão pago pela conta apagada de vez', 'finance_accounts', true),
  ('conta apagada com lançamento vivo', 'finance_accounts', true),
  ('conta apagada que recebeu transferência', 'finance_accounts', true),
  ('conta apagada com conta fixa viva', 'finance_accounts', true),
  ('conta apagada com objetivo vivo', 'finance_accounts', true),
  ('lançamento vivo', 'finance_transactions', true),
  ('conta fixa apagada com mês pago', 'finance_recurrences', true),
  ('conta fixa viva', 'finance_recurrences', true),
  ('objetivo vivo', 'finance_goals', true),
  ('página do Diário apagada', 'diary_entries', false),
  ('dia do Ciclo apagado', 'cycle_days', false),
  ('período do Ciclo apagado', 'cycle_periods', false);

-- 2. Os registros.
insert into public.task_lists (id, name, deleted_at) values
  (pg_temp.id_of('lista que só ela usa'), 'Lista da lixeira', now() - interval '10 days'),
  (pg_temp.id_of('lista que só a vencida usava'), 'Lista vencida', now() - interval '31 days');

insert into public.tasks (id, title, list_id, deleted_at) values
  (pg_temp.id_of('tarefa viva'), 'Viva', null, null),
  (pg_temp.id_of('tarefa apagada de vez'), 'De vez', null, now() - interval '2 days'),
  (pg_temp.id_of('tarefa apagada há uma hora'), 'Agora', null, now() - interval '1 hour'),
  (pg_temp.id_of('tarefa na lixeira'), 'Na lixeira', pg_temp.id_of('lista que só ela usa'), now() - interval '10 days'),
  (pg_temp.id_of('tarefa há 31 dias na lixeira'), 'Vencida', pg_temp.id_of('lista que só a vencida usava'), now() - interval '31 days'),
  (pg_temp.id_of('tarefa tirada da lixeira há uma hora'), 'Tirada agora', null, now() - interval '10 days'),
  (pg_temp.id_of('tarefa tirada da lixeira há dois dias'), 'Tirada antes', null, now() - interval '10 days');

insert into public.subtasks (id, task_id, title, deleted_at) values
  (pg_temp.id_of('subtarefa tirada da tarefa viva'), pg_temp.id_of('tarefa viva'), 'Tirada', now() - interval '2 days'),
  (pg_temp.id_of('subtarefa viva da tarefa apagada de vez'), pg_temp.id_of('tarefa apagada de vez'), 'Vai junto', null),
  (pg_temp.id_of('subtarefa dela'), pg_temp.id_of('tarefa na lixeira'), 'Espera junto', now() - interval '10 days');

insert into public.tags (id, name, deleted_at) values
  (pg_temp.id_of('etiqueta viva'), 'viva', null),
  (pg_temp.id_of('etiqueta que ninguém usa'), 'solta', now() - interval '2 days');
insert into public.task_tag_assignments (id, task_id, tag_id, deleted_at) values
  (pg_temp.id_of('etiqueta dela'), pg_temp.id_of('tarefa na lixeira'), pg_temp.id_of('etiqueta viva'), now() - interval '10 days');

insert into public.habits (id, name, scheduled_days, deleted_at) values
  (pg_temp.id_of('hábito vivo'), 'Vivo', '{1,2,3}', null),
  (pg_temp.id_of('hábito na lixeira'), 'Na lixeira', '{1,2,3}', now() - interval '10 days');
insert into public.habit_logs (id, habit_id, log_date, status, deleted_at) values
  (pg_temp.id_of('dia marcado'), pg_temp.id_of('hábito vivo'), '2026-12-01', 'completed', null),
  (pg_temp.id_of('dia desmarcado'), pg_temp.id_of('hábito vivo'), '2026-12-02', 'completed', now() - interval '2 days'),
  (pg_temp.id_of('dia do hábito na lixeira'), pg_temp.id_of('hábito na lixeira'), '2026-12-01', 'completed', now() - interval '10 days');

insert into public.finance_accounts (id, name, account_type, initial_cents, deleted_at) values
  (pg_temp.id_of('conta na lixeira'), 'Na lixeira', 'checking', 1000, now() - interval '10 days'),
  (pg_temp.id_of('conta apagada de vez'), 'De vez', 'checking', 1000, now() - interval '2 days'),
  (pg_temp.id_of('conta apagada com lançamento vivo'), 'Com lançamento', 'checking', 1000, now() - interval '2 days'),
  (pg_temp.id_of('conta apagada que recebeu transferência'), 'Que recebeu', 'checking', 1000, now() - interval '2 days'),
  (pg_temp.id_of('conta apagada com conta fixa viva'), 'Com conta fixa', 'checking', 1000, now() - interval '2 days'),
  (pg_temp.id_of('conta apagada com objetivo vivo'), 'Com objetivo', 'savings', 1000, now() - interval '2 days');
insert into public.finance_accounts (id, name, account_type, initial_cents, linked_account_id) values
  (pg_temp.id_of('cartão pago pela conta apagada de vez'), 'Cartão', 'credit', 0, pg_temp.id_of('conta apagada de vez'));

insert into public.finance_recurrences (id, transaction_type, account_id, amount_cents, day_of_month, start_month, deleted_at) values
  (pg_temp.id_of('conta fixa da conta apagada de vez'), 'out', pg_temp.id_of('conta apagada de vez'), 100, 5, '2026-12-01', now() - interval '2 days'),
  (pg_temp.id_of('conta fixa apagada com mês pago'), 'out', pg_temp.id_of('conta apagada com lançamento vivo'), 100, 5, '2026-12-01', now() - interval '2 days'),
  (pg_temp.id_of('conta fixa viva'), 'out', pg_temp.id_of('conta apagada com conta fixa viva'), 100, 5, '2026-12-01', null);

insert into public.finance_transactions (id, transaction_type, account_id, to_account_id, amount_cents, transaction_date, recurrence_id, deleted_at) values
  (pg_temp.id_of('lançamento da conta na lixeira'), 'out', pg_temp.id_of('conta na lixeira'), null, 100, '2026-12-01', null, now() - interval '10 days'),
  (pg_temp.id_of('lançamento da conta apagada de vez'), 'out', pg_temp.id_of('conta apagada de vez'), null, 100, '2026-12-01', pg_temp.id_of('conta fixa da conta apagada de vez'), now() - interval '2 days'),
  (pg_temp.id_of('lançamento vivo'), 'tr', pg_temp.id_of('conta apagada com lançamento vivo'), pg_temp.id_of('conta apagada que recebeu transferência'), 100, '2026-12-01', pg_temp.id_of('conta fixa apagada com mês pago'), null);

insert into public.finance_goals (id, name, target_cents, linked_account_id) values
  (pg_temp.id_of('objetivo vivo'), 'Viagem', 1000, pg_temp.id_of('conta apagada com objetivo vivo'));

insert into public.diary_entries (id, entry_date, body, deleted_at) values
  (pg_temp.id_of('página do Diário apagada'), '2026-12-01', 'Apagada', now() - interval '2 days');
insert into public.cycle_days (id, log_date, deleted_at) values
  (pg_temp.id_of('dia do Ciclo apagado'), '2026-12-01', now() - interval '2 days');
insert into public.cycle_periods (id, start_date, deleted_at) values
  (pg_temp.id_of('período do Ciclo apagado'), '2026-12-01', now() - interval '2 days');

insert into public.trash_records (id, legacy_id, entry_legacy_id, collection, record_key, record_index, label, entity_table, entity_id, removed_at, deleted_at)
select pg_temp.id_of(entry), entry, entry, collection, what, 0, what, cases.table_name, cases.id, now() - in_trash_for, gone_at
from (values
  ('entrada dela na lixeira', 'tasks', 'tarefa na lixeira', interval '10 days', null::timestamptz),
  ('entrada vencida', 'tasks', 'tarefa há 31 dias na lixeira', interval '31 days', null),
  ('entrada tirada há uma hora', 'tasks', 'tarefa tirada da lixeira há uma hora', interval '10 days', now() - interval '1 hour'),
  ('entrada tirada há dois dias', 'tasks', 'tarefa tirada da lixeira há dois dias', interval '10 days', now() - interval '2 days'),
  ('entrada do hábito', 'habits', 'hábito na lixeira', interval '10 days', null),
  ('entrada da conta', 'finance.accounts', 'conta na lixeira', interval '10 days', null),
  ('entrada do lançamento', 'finance.tx', 'lançamento da conta na lixeira', interval '10 days', null)
) as entries (entry, collection, trashed, in_trash_for, gone_at)
join cases on cases.what = entries.trashed;

-- 3. A limpeza, como o agendador chama: sem sessão.
select set_config('request.jwt.claims', '', true);
select public.purge_deleted_records();

do $$
declare
  item record;
  is_there boolean;
  wrong text[] := '{}';
begin
  for item in select * from cases loop
    execute format('select exists (select 1 from public.%I where id = $1)', item.table_name)
    into is_there using item.id;
    if is_there <> item.stays then
      wrong := wrong || format('%s (%s)', item.what, case when is_there then 'ficou' else 'saiu' end);
    end if;
  end loop;
  if cardinality(wrong) > 0 then
    raise exception 'A limpeza errou em: %', array_to_string(wrong, ', ');
  end if;

  if exists (
    select 1 from public.finance_accounts
    where id = pg_temp.id_of('cartão pago pela conta apagada de vez') and linked_account_id is not null
  ) then
    raise exception 'O cartão continuou ligado à conta que saiu';
  end if;
end;
$$;

-- 4. Tabela nova não pode ficar de fora nem travar a limpeza, e só o agendador pode chamar a função.
do $$
declare
  body constant text := (select prosrc from pg_proc where oid = 'public.purge_deleted_records()'::regprocedure);
  forgotten text;
begin
  select string_agg(c.table_name, ', ') into forgotten
  from information_schema.columns as c
  where c.table_schema = 'public' and c.column_name = 'deleted_at' and body !~ ('\m' || c.table_name || '\M');
  if forgotten is not null then
    raise exception 'A limpeza não conhece: %', forgotten;
  end if;

  -- Quem aponta para um registro e não deixa apagá-lo pararia a limpeza de todos.
  select string_agg(distinct holder.relname, ', ') into forgotten
  from pg_constraint as link
  join pg_class as holder on holder.oid = link.conrelid
  join pg_attribute as gone on gone.attrelid = link.confrelid and gone.attname = 'deleted_at'
  where link.contype = 'f' and link.confdeltype in ('a', 'r')
    and has_table_privilege('authenticated', holder.oid, 'insert') and body !~ ('\m' || holder.relname || '\M');
  if forgotten is not null then
    raise exception 'Pode travar a limpeza: %', forgotten;
  end if;

  if has_function_privilege('anon', 'public.purge_deleted_records()', 'execute')
    or has_function_privilege('authenticated', 'public.purge_deleted_records()', 'execute') then
    raise exception 'A limpeza não pode ser chamada pelo app';
  end if;
  if not exists (select 1 from cron.job where jobname = 'purge-deleted-records') then
    raise exception 'A limpeza não está agendada';
  end if;
end;
$$;

rollback;
