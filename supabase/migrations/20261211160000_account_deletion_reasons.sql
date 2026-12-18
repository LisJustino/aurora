begin;

-- Motivo escolhido ao apagar a conta. Sem ligação com a pessoa: só o código do motivo e o dia.
create table if not exists public.account_deletion_reasons (
  id bigint generated always as identity primary key,
  reason text not null check (
    reason in ('not-using', 'other-app', 'hard-to-use', 'missing-feature', 'privacy', 'other')
  ),
  created_on date not null default current_date
);

alter table public.account_deletion_reasons enable row level security;
alter table public.account_deletion_reasons force row level security;
revoke all on table public.account_deletion_reasons from public, anon, authenticated;

-- Chamado só pela função delete-account (service_role), depois que a exclusão foi confirmada.
-- Também apaga motivos com mais de 365 dias.
create or replace function public.record_account_deletion_reason(p_reason text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_reason is null or p_reason not in ('not-using', 'other-app', 'hard-to-use', 'missing-feature', 'privacy', 'other') then
    return false;
  end if;
  insert into public.account_deletion_reasons (reason) values (p_reason);
  delete from public.account_deletion_reasons where created_on < current_date - 365;
  return true;
end;
$$;

revoke all on function public.record_account_deletion_reason(text) from public, anon, authenticated;
grant execute on function public.record_account_deletion_reason(text) to service_role;

-- Limpeza diária que não depende de alguém apagar a conta: nenhum motivo passa de 365 dias.
create extension if not exists pg_cron with schema pg_catalog;

create or replace function public.purge_old_account_deletion_reasons()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  delete from public.account_deletion_reasons where created_on < current_date - 365;
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.purge_old_account_deletion_reasons() from public, anon, authenticated;

select cron.schedule(
  'purge-old-account-deletion-reasons',
  '17 3 * * *',
  'select public.purge_old_account_deletion_reasons()'
);

commit;
