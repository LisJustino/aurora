begin;

-- Aviso no fim do Pomodoro com a tela bloqueada: enquanto o relógio anda, o aparelho que tem os avisos
-- ligados guarda aqui só a hora em que a rodada acaba e se é foco ou pausa. Uma linha por conta, trocada
-- a cada rodada e apagada ao pausar, encerrar ou depois do envio. Nada do conteúdo das tarefas fica aqui.
create table if not exists public.pomodoro_alerts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  fire_at timestamptz not null,
  kind text not null check (kind in ('focus', 'break')),
  created_at timestamptz not null default now()
);
create index if not exists pomodoro_alerts_fire_idx on public.pomodoro_alerts (fire_at);

alter table public.pomodoro_alerts enable row level security;
alter table public.pomodoro_alerts force row level security;
revoke all on table public.pomodoro_alerts from public, anon, authenticated;

-- Avisos de Pomodoro que venceram na janela [p_now - 10 min, p_now], com os aparelhos inscritos da conta.
-- Chamado só pela função task-reminders (service_role).
create or replace function public.due_pomodoro_alerts(p_now timestamptz default now())
returns table (
  user_id uuid,
  kind text,
  fire_at timestamptz,
  subscription_id uuid,
  endpoint text,
  p256dh text,
  auth text
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.user_id, a.kind, a.fire_at, s.id, s.endpoint, s.p256dh, s.auth
  from public.pomodoro_alerts a
  join public.push_subscriptions s on s.user_id = a.user_id
  where a.fire_at between p_now - interval '10 minutes' and p_now
  order by a.fire_at
  limit 500;
$$;

revoke all on function public.due_pomodoro_alerts(timestamptz) from public, anon, authenticated;
grant execute on function public.due_pomodoro_alerts(timestamptz) to service_role;

-- A cada minuto, o banco chama a função task-reminders só para os avisos do Pomodoro, num pedido à parte
-- (action dispatch-pomodoro). Fica separado da chamada dos lembretes de tarefa e de hábito, que não muda.
create or replace function public.dispatch_pomodoro_alerts()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  target text;
  secret text;
begin
  if not exists (select 1 from public.due_pomodoro_alerts(now())) then
    return 0;
  end if;
  select decrypted_secret into target from vault.decrypted_secrets where name = 'task_reminders_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'task_reminders_cron_secret';
  if target is null or secret is null then
    return null;
  end if;
  return net.http_post(
    url := target,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
    body := jsonb_build_object('action', 'dispatch-pomodoro'),
    timeout_milliseconds := 20000
  );
end;
$$;

revoke all on function public.dispatch_pomodoro_alerts() from public, anon, authenticated;

select cron.schedule('dispatch-pomodoro-alerts', '* * * * *', 'select public.dispatch_pomodoro_alerts()');

-- Avisos que ficaram para trás (aparelho sem inscrição, função fora do ar) somem no dia seguinte.
create or replace function public.purge_old_pomodoro_alerts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  delete from public.pomodoro_alerts where fire_at < now() - interval '1 day';
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.purge_old_pomodoro_alerts() from public, anon, authenticated;

select cron.schedule('purge-old-pomodoro-alerts', '37 3 * * *', 'select public.purge_old_pomodoro_alerts()');

commit;
