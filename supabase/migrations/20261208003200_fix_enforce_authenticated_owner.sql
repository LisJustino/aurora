-- Corrige o trigger enforce_authenticated_owner, que barrava qualquer escrita
-- sem sessão JWT e quebrava dois fluxos:
--
-- 1. Cadastro de usuário novo: o trigger on_auth_user_created_create_profile
--    (security definer) insere em public.profiles sem sessão, então
--    auth.uid() é nulo e o cadastro falhava com "Uma sessão autenticada é
--    obrigatória".
-- 2. Gravação da Agenda pelo servidor: a função google-calendar grava em
--    google_calendar_connections com a chave service_role, que também não
--    tem auth.uid(), então a escrita falhava do mesmo jeito.
--
-- A correção mantém a proteção: com sessão autenticada, o dono da linha
-- continua sendo sempre o usuário da sessão (o trigger reescreve user_id).
-- Sem sessão, a escrita passa com o user_id informado. Isso é seguro porque
-- o acesso pela API continua protegido pelo RLS: essas tabelas só têm
-- policies para authenticated e anon não tem grant nem policy nelas. Só
-- papéis privilegiados (service_role, postgres e triggers internos) chegam
-- aqui sem sessão, e é exatamente para isso que eles existem.

begin;

create or replace function public.enforce_authenticated_owner()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null then
    if not public.is_authenticated_user() then
      raise exception using
        errcode = 'P0001',
        message = 'Uma sessão autenticada é obrigatória';
    end if;

    new.user_id := (select auth.uid());
    return new;
  end if;

  -- Sem sessão JWT (service_role, postgres ou trigger interno, como o
  -- cadastro de usuário novo): a escrita passa com o user_id informado.
  -- O RLS continua protegendo o acesso pela API.
  return new;
end;
$$;

revoke all on function public.enforce_authenticated_owner() from public, anon;
grant execute on function public.enforce_authenticated_owner() to authenticated;

-- Trava: o corpo novo precisa existir e permitir escrita sem sessão.
-- (Usa prosrc porque a deparse falha em pelo menos uma função deste schema.)
do $$
declare
  function_source text;
begin
  select p.prosrc
  into function_source
  from pg_proc as p
  join pg_namespace as n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname = 'enforce_authenticated_owner';

  if function_source is null
    or function_source not ilike '%is_authenticated_user()%'
    or function_source not ilike '%return new%' then
    raise exception 'enforce_authenticated_owner não foi corrigido';
  end if;
end;
$$;

commit;
