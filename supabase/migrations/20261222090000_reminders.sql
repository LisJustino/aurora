begin;

-- Lembretes opcionais. O app calcula a agenda (com as mesmas contas que mostra na tela) e guarda aqui
-- só os próximos avisos; o banco dispara. Nada é gravado para quem não ligou os lembretes.

-- Aparelhos inscritos. A tabela já existia; volta a ser criada onde foi removida.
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

create table if not exists public.reminders (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null check (length(key) between 1 and 200),
  kind text not null check (kind in ('bills', 'tasks', 'habits', 'cycle', 'test')),
  fire_at timestamptz not null,
  -- Dia no fuso da pessoa, para o limite de avisos por dia.
  day date not null,
  title text not null check (length(title) between 1 and 120),
  body text not null default '' check (length(body) <= 200),
  url text not null default '/inicio' check (url ~ '^/[^/\\]' and length(url) <= 200),
  sent_at timestamptz,
  primary key (user_id, key)
);
create index if not exists reminders_pending_idx on public.reminders (fire_at) where sent_at is null;
alter table public.reminders enable row level security;
alter table public.reminders force row level security;
revoke all on table public.reminders from public, anon, authenticated;

-- Chave pública do servidor de avisos, que o navegador pede para inscrever o aparelho.
create or replace function public.reminder_public_key()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select public_key from public.push_server_keys where id = 1;
$$;

create or replace function public.register_reminder_device(
  p_endpoint text, p_p256dh text, p_auth text, p_time_zone text default 'America/Sao_Paulo'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid := auth.uid();
begin
  if owner is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  -- Só os serviços de aviso dos navegadores: o servidor nunca chama outro endereço.
  if p_endpoint is null or p_endpoint !~
    '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)/' then
    raise exception 'invalid-endpoint' using errcode = '22023';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, time_zone)
  values (owner, p_endpoint, p_p256dh, p_auth, coalesce(p_time_zone, 'America/Sao_Paulo'))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, time_zone = excluded.time_zone;
  -- No máximo 10 aparelhos: sai o mais antigo.
  delete from public.push_subscriptions
  where id in (
    select id from public.push_subscriptions
    where user_id = owner and endpoint <> p_endpoint
    order by created_at desc offset 9
  );
end;
$$;

create or replace function public.forget_reminder_device(p_endpoint text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid := auth.uid();
  remaining integer;
begin
  if owner is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  -- Sem endereço: solta todos os aparelhos (sair da conta em todos).
  delete from public.push_subscriptions where user_id = owner and (p_endpoint is null or endpoint = p_endpoint);
  select count(*) into remaining from public.push_subscriptions where user_id = owner;
  -- Sem aparelho nenhum, a agenda de avisos também sai.
  if remaining = 0 then
    delete from public.reminders where user_id = owner;
  end if;
  return remaining;
end;
$$;

-- Troca a agenda inteira de uma vez. O que já foi enviado fica, para nunca repetir.
create or replace function public.sync_reminders(p_items jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid := auth.uid();
  saved integer := 0;
begin
  if owner is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 200 then
    raise exception 'invalid-items' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('reminders:' || owner::text, 0));
  delete from public.reminders where user_id = owner and sent_at is null and kind <> 'test';
  if not exists (select 1 from public.push_subscriptions where user_id = owner) then
    return 0;
  end if;
  insert into public.reminders (user_id, key, kind, fire_at, day, title, body, url)
  select owner, item.key, item.kind, item.fire_at, item.day, item.title, coalesce(item.body, ''), coalesce(item.url, '/inicio')
  from jsonb_to_recordset(p_items)
    as item(key text, kind text, fire_at timestamptz, day date, title text, body text, url text)
  where item.kind <> 'test'
    and item.fire_at between now() - interval '1 minute' and now() + interval '62 days'
  on conflict (user_id, key) do nothing;
  get diagnostics saved = row_count;
  return saved;
end;
$$;

create or replace function public.send_test_reminder()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid := auth.uid();
begin
  if owner is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if not exists (select 1 from public.push_subscriptions where user_id = owner) then
    raise exception 'no-device' using errcode = '22023';
  end if;
  insert into public.reminders (user_id, key, kind, fire_at, day, title, body, url)
  values (owner, 'test', 'test', now(), current_date, 'Os lembretes estão funcionando', 'É assim que o Aurora avisa.', '/inicio')
  on conflict (user_id, key) do update set fire_at = excluded.fire_at, day = excluded.day, sent_at = null;
end;
$$;

revoke all on function public.reminder_public_key() from public, anon, authenticated;
revoke all on function public.register_reminder_device(text, text, text, text) from public, anon, authenticated;
revoke all on function public.forget_reminder_device(text) from public, anon, authenticated;
revoke all on function public.sync_reminders(jsonb) from public, anon, authenticated;
revoke all on function public.send_test_reminder() from public, anon, authenticated;
grant execute on function public.reminder_public_key() to authenticated;
grant execute on function public.register_reminder_device(text, text, text, text) to authenticated;
grant execute on function public.forget_reminder_device(text) to authenticated;
grant execute on function public.sync_reminders(jsonb) to authenticated;
grant execute on function public.send_test_reminder() to authenticated;

-- Avisos da hora: marca como enviado antes de mandar, para dois disparos juntos não repetirem.
-- Passou de 10 minutos, não manda mais. No máximo 3 por dia para cada pessoa (o de teste não conta).
create or replace function public.claim_due_reminders()
returns table (
  subscription_id uuid, endpoint text, p256dh text, auth text,
  user_id uuid, key text, title text, body text, url text
)
language sql
volatile
security definer
set search_path = ''
as $$
  with due as (
    select r.user_id, r.key, r.kind,
      row_number() over (partition by r.user_id, r.day, r.kind = 'test' order by r.fire_at, r.key) as position,
      (select count(*) from public.reminders s
        where s.user_id = r.user_id and s.day = r.day and s.kind <> 'test' and s.sent_at is not null) as already
    from public.reminders r
    where r.sent_at is null
      and r.fire_at between now() - interval '10 minutes' and now()
      and exists (select 1 from public.push_subscriptions p where p.user_id = r.user_id)
    order by r.fire_at
    limit 500
  ), claimed as (
    update public.reminders r
    set sent_at = now()
    from due
    where r.user_id = due.user_id and r.key = due.key and r.sent_at is null
      and (due.kind = 'test' or due.position + due.already <= 3)
    returning r.user_id, r.key, r.title, r.body, r.url
  )
  select p.id, p.endpoint, p.p256dh, p.auth, c.user_id, c.key, c.title, c.body, c.url
  from claimed c
  join public.push_subscriptions p on p.user_id = c.user_id;
$$;
revoke all on function public.claim_due_reminders() from public, anon, authenticated;
grant execute on function public.claim_due_reminders() to service_role;

create or replace function public.purge_old_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  delete from public.reminders where fire_at < now() - interval '3 days';
  get diagnostics removed = row_count;
  return removed;
end;
$$;
revoke all on function public.purge_old_reminders() from public, anon, authenticated;

-- Só acorda a função de envio quando há aviso na hora, ou para ela criar as chaves na primeira vez.
create or replace function public.dispatch_reminders()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  target text;
  secret text;
begin
  if exists (select 1 from public.push_server_keys) and not exists (
    select 1 from public.reminders r
    where r.sent_at is null and r.fire_at between now() - interval '10 minutes' and now()
      and exists (select 1 from public.push_subscriptions p where p.user_id = r.user_id)
  ) then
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
    body := jsonb_build_object('action', 'dispatch-reminders'),
    timeout_milliseconds := 20000
  );
end;
$$;
revoke all on function public.dispatch_reminders() from public, anon, authenticated;

-- O disparo antigo (só tarefas) sai, para ninguém receber o mesmo aviso duas vezes.
select cron.unschedule(jobid) from cron.job where jobname = 'dispatch-task-reminders';
select cron.schedule('dispatch-reminders', '* * * * *', 'select public.dispatch_reminders()');
select cron.schedule('purge-old-reminders', '41 3 * * *', 'select public.purge_old_reminders()');

commit;
