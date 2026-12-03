-- Trilha imutável de consentimentos legais (LGPD art. 8º, § 2º),
-- eliminação definitiva dos registros de Ciclo (LGPD art. 8º, § 5º e art. 18, VI)
-- e limpeza programável de sugestões públicas expiradas.
begin;

create table if not exists public.legal_consent_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  document_type text not null check (document_type in ('terms', 'privacy', 'cycle')),
  document_version text not null check (char_length(btrim(document_version)) between 1 and 32),
  action text not null check (action in ('accepted', 'revoked')),
  recorded_at timestamptz not null default now()
);

create index if not exists legal_consent_events_user_recorded_idx
  on public.legal_consent_events (user_id, recorded_at desc);

alter table public.legal_consent_events enable row level security;
alter table public.legal_consent_events force row level security;

revoke all on table public.legal_consent_events from public, anon, authenticated;
grant select on table public.legal_consent_events to authenticated;

drop policy if exists "Owners can view their own legal consent events" on public.legal_consent_events;
create policy "Owners can view their own legal consent events"
  on public.legal_consent_events
  for select
  to authenticated
  using (user_id = (select auth.uid()) and public.has_authenticated_user());

create or replace function public.record_legal_consent_event(
  p_document_type text,
  p_document_version text,
  p_action text default 'accepted'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  normalized_type text := btrim(coalesce(p_document_type, ''));
  normalized_version text := btrim(coalesce(p_document_version, ''));
  normalized_action text := btrim(coalesce(p_action, ''));
  recorded_timestamp timestamptz;
begin
  if current_user_id is null then
    raise exception 'Uma sessão autenticada é obrigatória'
      using errcode = '28000';
  end if;

  if normalized_type not in ('terms', 'privacy', 'cycle')
    or normalized_action not in ('accepted', 'revoked')
    or char_length(normalized_version) < 1
    or char_length(normalized_version) > 32 then
    raise exception 'Evento de consentimento inválido'
      using errcode = '22023';
  end if;

  insert into public.legal_consent_events (user_id, document_type, document_version, action)
  values (current_user_id, normalized_type, normalized_version, normalized_action)
  returning recorded_at into recorded_timestamp;

  return jsonb_build_object(
    'recorded', true,
    'document_type', normalized_type,
    'document_version', normalized_version,
    'action', normalized_action,
    'recorded_at', recorded_timestamp
  );
end;
$$;

revoke all on function public.record_legal_consent_event(text, text, text) from public, anon;
grant execute on function public.record_legal_consent_event(text, text, text) to authenticated;

-- Eliminação definitiva dos registros de Ciclo (mantendo peso do Perfil e meta de água dos Hábitos).
create or replace function public.purge_cycle_data()
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  deleted_days integer := 0;
  deleted_periods integer := 0;
  deleted_trash integer := 0;
begin
  if current_user_id is null or not public.has_authenticated_user() then
    raise exception 'Uma sessão autenticada é obrigatória'
      using errcode = '28000';
  end if;

  delete from public.cycle_days
  where user_id = current_user_id;
  get diagnostics deleted_days = row_count;

  delete from public.cycle_periods
  where user_id = current_user_id;
  get diagnostics deleted_periods = row_count;

  delete from public.trash_records
  where user_id = current_user_id
    and collection in ('cycle', 'cycleLog');
  get diagnostics deleted_trash = row_count;

  return jsonb_build_object(
    'purged', true,
    'cycle_days', deleted_days,
    'cycle_periods', deleted_periods,
    'trash_records', deleted_trash
  );
end;
$$;

revoke all on function public.purge_cycle_data() from public, anon;
grant execute on function public.purge_cycle_data() to authenticated;

-- Limpeza de retenção para sugestões públicas (> 365 dias) e hashes de controle de abuso (> 24 horas).
create or replace function public.prune_expired_public_suggestions()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed_rate_limits integer := 0;
  removed_suggestions integer := 0;
begin
  delete from public.public_suggestion_rate_limits
  where window_started_at < now() - interval '1 day';
  get diagnostics removed_rate_limits = row_count;

  delete from public.public_suggestions
  where created_at < now() - interval '365 days';
  get diagnostics removed_suggestions = row_count;

  return jsonb_build_object(
    'removed_rate_limits', removed_rate_limits,
    'removed_suggestions', removed_suggestions
  );
end;
$$;

revoke all on function public.prune_expired_public_suggestions() from public, anon, authenticated;
grant execute on function public.prune_expired_public_suggestions() to service_role;

commit;
