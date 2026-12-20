-- Devolve o nome antigo public.has_totp_aal2() como um atalho para public.is_authenticated_user().
--
-- Em 16/12 a função foi renomeada direto no banco, mas apply_relational_changes, clear_relational_data,
-- replace_user_slices e import_user_slices ainda chamam o nome antigo pelo texto do corpo. Sem este atalho,
-- toda gravação da conta falha com "function public.has_totp_aal2() does not exist" (404 na RPC).
-- O atalho só delega; não muda quem pode gravar.
create or replace function public.has_totp_aal2()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select public.is_authenticated_user();
$$;

comment on function public.has_totp_aal2() is
  'Nome antigo mantido como atalho para is_authenticated_user(); não exige MFA.';

revoke all on function public.has_totp_aal2() from public, anon;
grant execute on function public.has_totp_aal2() to authenticated;
