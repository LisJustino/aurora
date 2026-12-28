-- "Apagar de vez" passa a apagar do banco. Até aqui, a linha só ganhava uma data em deleted_at e ficava guardada para
-- sempre, contra o que a Política de Privacidade diz. Agora, todo dia, sai do banco:
--   1. o que passou dos 30 dias na lixeira, como o app já faz quando a conta abre;
--   2. o que foi apagado há mais de um dia e não está na lixeira.
-- O que outro registro ainda usa fica. O que está na lixeira também: sem a linha dele, não há o que restaurar.
begin;

create or replace function public.purge_deleted_records()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Um dia de folga, para não brigar com um aparelho que esteja com a conta aberta.
  gone_before constant timestamptz := now() - interval '1 day';
  in_trash uuid[];
  table_name text;
begin
  delete from public.trash_records
  where deleted_at < gone_before or removed_at < now() - interval '30 days';
  in_trash := array(select entity_id from public.trash_records where entity_id is not null);

  -- As partes de uma tarefa ou de um hábito esperam na lixeira junto com ele.
  delete from public.subtasks where deleted_at < gone_before and task_id <> all (in_trash);
  delete from public.task_tag_assignments where deleted_at < gone_before and task_id <> all (in_trash);
  delete from public.habit_logs where deleted_at < gone_before and habit_id <> all (in_trash);

  foreach table_name in array array[
    'tasks', 'habits', 'water_logs', 'gym_template_exercises', 'gym_templates', 'gym_logs',
    'finance_transactions', 'finance_budgets', 'finance_goals', 'cycle_periods', 'cycle_days', 'weight_logs',
    'weekly_reflections', 'daily_checkins', 'diary_entries'
  ]
  loop
    execute format('delete from public.%I where deleted_at < $1 and id <> all ($2)', table_name)
    using gone_before, in_trash;
  end loop;

  -- Por último, o que os outros usam: a lista de um item na lixeira, a conta fixa de um lançamento já pago.
  delete from public.task_lists as list
  where list.deleted_at < gone_before
    and not exists (select 1 from public.tasks where list_id = list.id);
  delete from public.tags as tag
  where tag.deleted_at < gone_before
    and not exists (select 1 from public.task_tag_assignments where tag_id = tag.id);
  delete from public.finance_recurrences as fixed
  where fixed.deleted_at < gone_before and fixed.id <> all (in_trash)
    and not exists (select 1 from public.finance_transactions where recurrence_id = fixed.id);
  delete from public.finance_accounts as account
  where account.deleted_at < gone_before and account.id <> all (in_trash)
    and not exists (select 1 from public.finance_transactions where account.id in (account_id, to_account_id))
    and not exists (select 1 from public.finance_recurrences where account_id = account.id)
    and not exists (select 1 from public.finance_goals where linked_account_id = account.id);
end;
$$;
revoke all on function public.purge_deleted_records() from public, anon, authenticated;

-- A 20261029050000 manda tirar as tabelas de estudos, mas a produção ficou com elas, vazias e sem uso. Uma linha nova
-- ali seguraria uma tarefa apagada e pararia a limpeza de todos: ninguém mais grava nelas.
do $$
begin
  if to_regclass('public.study_sessions') is not null then
    revoke all on public.study_sessions, public.study_subjects from anon, authenticated;
  end if;
end;
$$;

select cron.schedule('purge-deleted-records', '47 3 * * *', 'select public.purge_deleted_records()');

commit;
