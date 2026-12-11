begin;

-- Lembrete no horário da tarefa: o aparelho que liga os avisos guarda aqui o endereço de entrega que o
-- navegador criou (endpoint e chaves públicas) e o fuso do aparelho. Nada do conteúdo das tarefas fica aqui.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) between 40 and 200),
  auth text not null check (length(auth) between 16 and 64),
  time_zone text not null default 'America/Sao_Paulo' check (length(time_zone) between 1 and 64),
  created_at timestamptz not null default now(),
  last_sent_at timestamptz
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
alter table public.push_subscriptions force row level security;
revoke all on table public.push_subscriptions from public, anon, authenticated;

-- Lembretes já enviados, para não mandar duas vezes. Some com a tarefa e é limpo depois de 3 dias.
create table if not exists public.task_reminder_sends (
  task_id uuid not null references public.tasks (id) on delete cascade,
  remind_at timestamptz not null,
  sent_at timestamptz not null default now(),
  primary key (task_id, remind_at)
);

alter table public.task_reminder_sends enable row level security;
alter table public.task_reminder_sends force row level security;
revoke all on table public.task_reminder_sends from public, anon, authenticated;

-- Lembretes que vencem na janela [p_now - 10 min, p_now]: tarefa aberta, com dia, hora e lembrete,
-- convertida pelo fuso do aparelho inscrito. Chamado só pela função task-reminders (service_role).
create or replace function public.due_task_reminders(p_now timestamptz default now())
returns table (
  task_id uuid,
  subscription_id uuid,
  title text,
  planned_time time,
  remind_minutes smallint,
  remind_at timestamptz,
  endpoint text,
  p256dh text,
  auth text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    t.id,
    s.id,
    t.title::text,
    t.planned_time,
    t.remind_minutes,
    ((t.due_date + t.planned_time) at time zone s.time_zone) - make_interval(mins => t.remind_minutes),
    s.endpoint,
    s.p256dh,
    s.auth
  from public.tasks t
  join public.push_subscriptions s on s.user_id = t.user_id
  where t.is_completed = false
    and t.deleted_at is null
    and t.remind_minutes is not null
    and t.planned_time is not null
    and t.due_date between (p_now at time zone 'UTC')::date - 2 and (p_now at time zone 'UTC')::date + 2
    and ((t.due_date + t.planned_time) at time zone s.time_zone) - make_interval(mins => t.remind_minutes)
      between p_now - interval '10 minutes' and p_now
    and not exists (
      select 1 from public.task_reminder_sends r
      where r.task_id = t.id
        and r.remind_at = ((t.due_date + t.planned_time) at time zone s.time_zone) - make_interval(mins => t.remind_minutes)
    )
  order by 6
  limit 500;
$$;

revoke all on function public.due_task_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.due_task_reminders(timestamptz) to service_role;

create or replace function public.purge_old_task_reminder_sends()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  delete from public.task_reminder_sends where sent_at < now() - interval '3 days';
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.purge_old_task_reminder_sends() from public, anon, authenticated;

-- Chaves do servidor para assinar os avisos (VAPID). A própria função cria o par na primeira vez;
-- ninguém digita nem vê a chave privada. Só a função (service_role) lê.
create table if not exists public.push_server_keys (
  id smallint primary key default 1 check (id = 1),
  public_key text not null,
  private_key text not null,
  created_at timestamptz not null default now()
);

alter table public.push_server_keys enable row level security;
alter table public.push_server_keys force row level security;
revoke all on table public.push_server_keys from public, anon, authenticated;

-- Senha que o banco manda ao chamar a função; criada aqui, guardada no Vault, conferida pela função.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'task_reminders_cron_secret') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'task_reminders_cron_secret',
      'Senha da chamada do banco para a função task-reminders'
    );
  end if;
end;
$$;

create or replace function public.task_reminders_cron_ok(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    p_secret is not null and length(p_secret) = 64 and exists (
      select 1 from vault.decrypted_secrets where name = 'task_reminders_cron_secret' and decrypted_secret = p_secret
    ),
    false
  );
$$;

revoke all on function public.task_reminders_cron_ok(text) from public, anon, authenticated;
grant execute on function public.task_reminders_cron_ok(text) to service_role;

-- A cada minuto, o banco chama a função task-reminders. O endereço fica no Vault (task_reminders_url),
-- gravado à parte em cada projeto: https://<projeto>.supabase.co/functions/v1/task-reminders
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create or replace function public.dispatch_task_reminders()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  target text;
  secret text;
begin
  select decrypted_secret into target from vault.decrypted_secrets where name = 'task_reminders_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'task_reminders_cron_secret';
  if target is null or secret is null then
    return null;
  end if;
  -- Só chama quando há algum lembrete na janela, para não acordar a função à toa.
  if not exists (select 1 from public.due_task_reminders(now())) then
    return 0;
  end if;
  return net.http_post(
    url := target,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
    body := jsonb_build_object('action', 'dispatch'),
    timeout_milliseconds := 20000
  );
end;
$$;

revoke all on function public.dispatch_task_reminders() from public, anon, authenticated;

select cron.schedule('dispatch-task-reminders', '* * * * *', 'select public.dispatch_task_reminders()');
select cron.schedule('purge-old-task-reminder-sends', '23 3 * * *', 'select public.purge_old_task_reminder_sends()');

commit;
