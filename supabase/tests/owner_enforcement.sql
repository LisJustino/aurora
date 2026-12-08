-- Prova que o trigger enforce_authenticated_owner não quebra o cadastro de
-- usuário novo nem a gravação da Agenda pelo servidor, e que a proteção
-- contra escrita cruzada continua valendo.
--
-- Roda no banco local do CI depois das migrations, no mesmo padrão de
-- supabase/tests/rls_isolation.sql. Tudo dentro de uma transação, com
-- rollback no fim, para não deixar lixo no banco de teste.

begin;

-- 1. Cadastro de usuário novo: inserir em auth.users dispara
--    create_profile_for_new_user, que insere em public.profiles sem nenhuma
--    sessão JWT. Antes da correção, o trigger barrava essa escrita e o
--    cadastro falhava com "Uma sessão autenticada é obrigatória".
insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values (
  'a7c0d0e7-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', 'cadastro-novo@example.invalid', '',
  now(), '{"provider":"email","providers":["email"]}'::jsonb,
  '{"name":"Usuário Novo","preferred_name":"Novo","sex":"nb","age":25,"birthday_month":5,"birthday_day":20,"birthday_reference_date":"2001-05-20"}'::jsonb,
  now(), now()
);

do $$
begin
  if not exists (
    select 1 from public.profiles
    where user_id = 'a7c0d0e7-0000-4000-8000-000000000001'
  ) then
    raise exception 'O cadastro de usuário novo não criou o perfil';
  end if;
end;
$$;

-- 2. Escrita pelo servidor: a função google-calendar grava em
--    google_calendar_connections com a chave service_role, que não tem
--    auth.uid(). Antes da correção, o trigger barrava essa escrita.
reset role;
set local role service_role;

insert into public.google_calendar_connections (
  user_id, google_subject, email, refresh_token_encrypted, selected_calendar_ids
)
values (
  'a7c0d0e7-0000-4000-8000-000000000001',
  'google-subject-teste',
  'cadastro-novo@example.invalid',
  'token-criptografado-de-teste',
  '["calendario-principal"]'::jsonb
);

do $$
declare
  saved_user_id uuid;
begin
  select user_id into saved_user_id
  from public.google_calendar_connections
  where google_subject = 'google-subject-teste';

  if saved_user_id is distinct from 'a7c0d0e7-0000-4000-8000-000000000001' then
    raise exception 'A escrita do servidor não manteve o dono da conexão da Agenda';
  end if;
end;
$$;

-- 3. Proteção mantida: com sessão autenticada, o dono da linha é sempre o
--    usuário da sessão, mesmo que a escrita informe outro user_id.
reset role;
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"a7c0d0e7-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1","amr":[{"method":"password"}]}',
  true
);

do $$
declare
  inserted_id uuid;
  saved_user_id uuid;
begin
  insert into public.tasks (user_id, title)
  values ('b7c0d0e7-0000-4000-8000-000000000002', 'Tentativa de escrita cruzada')
  returning id into inserted_id;

  select user_id into saved_user_id
  from public.tasks
  where id = inserted_id;

  if saved_user_id is distinct from 'a7c0d0e7-0000-4000-8000-000000000001' then
    raise exception 'O trigger deixou gravar tarefa com dono de outro usuário';
  end if;
end;
$$;

-- 4. Anon continua bloqueado pelo RLS.
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;

do $$
begin
  begin
    insert into public.tasks (user_id, title)
    values ('a7c0d0e7-0000-4000-8000-000000000001', 'Tentativa anônima');
    raise exception 'Usuário anônimo conseguiu inserir tarefa';
  exception
    when insufficient_privilege then null;
  end;
end;
$$;

rollback;
