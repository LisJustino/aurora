-- Compartilhar listas por convite (Etapa 4).
--
-- Desenho: as regras de acesso de task_lists e tasks NÃO mudam. O carregamento
-- da conta (load_relational_account) lê tudo o que o RLS deixa ver e o app
-- regrava o estado inteiro de cada pessoa; se membros pudessem ler as linhas
-- da dona por RLS, a lista dela entraria no estado do membro e seria regravada
-- como dele. Por isso todo acesso de membro passa por funções security definer
-- que conferem a participação na lista. As linhas continuam sendo da dona
-- (user_id da dona); o membro só lê e muda os itens da lista compartilhada.
--
-- Convite: a dona gera um código de uso único (vale 7 dias). Só o hash do
-- código fica no banco. Quem abre o link e aceita vira membro com o papel do
-- convite ('edit' marca, inclui e tira itens; 'view' só vê).
begin;

create table public.list_members (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.task_lists (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  member_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'edit' check (role in ('edit', 'view')),
  created_at timestamptz not null default now(),
  unique (list_id, member_id),
  check (owner_id <> member_id)
);
create index list_members_member_idx on public.list_members (member_id);
create index list_members_owner_idx on public.list_members (owner_id);

create table public.list_invites (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.task_lists (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  code_hash text not null unique check (char_length(code_hash) = 64),
  role text not null default 'edit' check (role in ('edit', 'view')),
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz,
  used_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index list_invites_list_idx on public.list_invites (list_id);

-- Leitura direta só das próprias participações (como dona ou membro).
-- Escrita só pelas funções abaixo.
alter table public.list_members enable row level security;
create policy list_members_select_own on public.list_members
  for select to authenticated
  using ((owner_id = (select auth.uid()) or member_id = (select auth.uid())) and public.is_authenticated_user());
grant select on public.list_members to authenticated;
revoke insert, update, delete on public.list_members from authenticated;
revoke all on public.list_members from public, anon;

alter table public.list_invites enable row level security;
create policy list_invites_select_owner on public.list_invites
  for select to authenticated
  using (owner_id = (select auth.uid()) and public.is_authenticated_user());
grant select on public.list_invites to authenticated;
revoke insert, update, delete on public.list_invites from authenticated;
revoke all on public.list_invites from public, anon;

-- O trigger enforce_authenticated_owner troca o user_id de toda linha nova pelo
-- usuário da sessão. Um item incluído por um membro precisa continuar sendo da
-- dona da lista; só as funções desta migração ligam esta marca, e só dentro da
-- própria transação. O RLS de tasks continua barrando qualquer escrita direta
-- com user_id de outra pessoa.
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

    if tg_table_name = 'tasks' and current_setting('aurora.shared_list_write', true) = 'on' then
      return new;
    end if;

    new.user_id := (select auth.uid());
    return new;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_authenticated_owner() from public, anon;
grant execute on function public.enforce_authenticated_owner() to authenticated;

-- Confere a sessão e devolve o usuário.
create or replace function public.shared_list_caller()
returns uuid
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
begin
  if caller is null or not public.is_authenticated_user() then
    raise exception using errcode = '28000', message = 'Uma sessão autenticada é necessária.';
  end if;
  return caller;
end;
$$;
revoke all on function public.shared_list_caller() from public, anon;
grant execute on function public.shared_list_caller() to authenticated;

-- A dona gera um convite. Devolve o código (só desta vez; o banco guarda o hash).
create or replace function public.create_list_invite(p_list_id uuid, p_role text default 'edit')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := public.shared_list_caller();
  invite_code text;
begin
  if p_role not in ('edit', 'view') then
    raise exception using errcode = '22023', message = 'Papel de convite inválido.';
  end if;
  if not exists (
    select 1 from public.task_lists
    where id = p_list_id and user_id = caller and deleted_at is null
  ) then
    raise exception using errcode = 'P0002', message = 'Lista não encontrada. Espere ela ser salva na nuvem.';
  end if;
  if (select count(*) from public.list_invites
      where list_id = p_list_id and used_at is null and expires_at > now()) >= 20 then
    raise exception using errcode = 'P0001', message = 'Esta lista já tem convites demais em aberto.';
  end if;
  if (select count(*) from public.list_members where list_id = p_list_id) >= 20 then
    raise exception using errcode = 'P0001', message = 'Esta lista já tem o máximo de 20 pessoas.';
  end if;

  invite_code := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.list_invites (list_id, owner_id, code_hash, role)
  values (p_list_id, caller, encode(sha256(convert_to(invite_code, 'UTF8')), 'hex'), p_role);
  return invite_code;
end;
$$;

-- Quem recebeu o link aceita o convite e vira membro.
create or replace function public.accept_list_invite(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := public.shared_list_caller();
  invite public.list_invites%rowtype;
  list_name text;
begin
  if p_code is null or p_code !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'Convite inválido.';
  end if;
  select * into invite from public.list_invites
  where code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex')
  for update;
  if not found or invite.used_at is not null or invite.expires_at <= now() then
    raise exception using errcode = 'P0002', message = 'Este convite já foi usado ou expirou. Peça um novo.';
  end if;
  if invite.owner_id = caller then
    raise exception using errcode = 'P0001', message = 'Esta lista já é sua.';
  end if;
  select name into list_name from public.task_lists where id = invite.list_id and deleted_at is null;
  if list_name is null then
    raise exception using errcode = 'P0002', message = 'Esta lista não existe mais.';
  end if;
  if (select count(*) from public.list_members where list_id = invite.list_id) >= 20 then
    raise exception using errcode = 'P0001', message = 'Esta lista já tem o máximo de 20 pessoas.';
  end if;

  insert into public.list_members (list_id, owner_id, member_id, role)
  values (invite.list_id, invite.owner_id, caller, invite.role)
  on conflict (list_id, member_id) do update set role = excluded.role;
  update public.list_invites set used_at = now(), used_by = caller where id = invite.id;
  return jsonb_build_object('list_id', invite.list_id, 'name', list_name, 'role', invite.role);
end;
$$;

-- Papel do usuário na lista: 'owner', 'edit', 'view' ou nulo (sem acesso).
create or replace function public.shared_list_role(p_list_id uuid, p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (select 1 from public.task_lists where id = p_list_id and user_id = p_user and deleted_at is null)
      then 'owner'
    else (
      select m.role from public.list_members m
      join public.task_lists l on l.id = m.list_id and l.deleted_at is null
      where m.list_id = p_list_id and m.member_id = p_user
    )
  end;
$$;
revoke all on function public.shared_list_role(uuid, uuid) from public, anon, authenticated;

-- Tudo o que o app precisa das listas compartilhadas:
--   member_of: listas de outras pessoas em que você está, com os itens;
--   owned: suas listas que têm pessoas, com quem está nelas.
create or replace function public.load_shared_lists()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller uuid := public.shared_list_caller();
begin
  return jsonb_build_object(
    'member_of', coalesce((
      select jsonb_agg(jsonb_build_object(
        'list_id', l.id,
        'name', l.name,
        'color', l.color,
        'role', m.role,
        'owner_name', coalesce(nullif(p.preferred_name, ''), nullif(p.display_name, ''), 'Alguém'),
        'items', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', t.id, 'title', t.title, 'done', t.is_completed
          ) order by t.is_completed, t.sort_order, t.created_at)
          from (
            select * from public.tasks
            where list_id = l.id and user_id = l.user_id and deleted_at is null
            order by is_completed, sort_order, created_at
            limit 500
          ) t
        ), '[]'::jsonb)
      ) order by l.name)
      from public.list_members m
      join public.task_lists l on l.id = m.list_id and l.deleted_at is null
      left join public.profiles p on p.user_id = l.user_id
      where m.member_id = caller
    ), '[]'::jsonb),
    'owned', coalesce((
      select jsonb_agg(jsonb_build_object(
        'list_id', l.id,
        'name', l.name,
        'members', (
          select jsonb_agg(jsonb_build_object(
            'member_id', m.member_id,
            'role', m.role,
            'name', coalesce(nullif(p.preferred_name, ''), nullif(p.display_name, ''), 'Pessoa convidada')
          ) order by m.created_at)
          from public.list_members m
          left join public.profiles p on p.user_id = m.member_id
          where m.list_id = l.id
        )
      ))
      from public.task_lists l
      where l.user_id = caller and l.deleted_at is null
        and exists (select 1 from public.list_members m where m.list_id = l.id)
    ), '[]'::jsonb)
  );
end;
$$;

-- Itens da lista compartilhada (membro com papel 'edit').
create or replace function public.shared_list_add_item(p_list_id uuid, p_title text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := public.shared_list_caller();
  owner uuid;
  clean_title text := btrim(coalesce(p_title, ''));
  new_id uuid;
begin
  if coalesce(public.shared_list_role(p_list_id, caller), '') <> 'edit' then
    raise exception using errcode = '42501', message = 'Você não pode mudar esta lista.';
  end if;
  if char_length(clean_title) not between 1 and 500 then
    raise exception using errcode = '22023', message = 'Escreva o item (até 500 letras).';
  end if;
  if (select count(*) from public.tasks where list_id = p_list_id and deleted_at is null) >= 500 then
    raise exception using errcode = 'P0001', message = 'Esta lista chegou a 500 itens.';
  end if;
  select user_id into owner from public.task_lists where id = p_list_id;
  perform set_config('aurora.shared_list_write', 'on', true);
  insert into public.tasks (user_id, title, list_id, sort_order, task_created_at)
  values (
    owner, clean_title, p_list_id,
    coalesce((select max(sort_order) + 1 from public.tasks where list_id = p_list_id), 0),
    now()
  )
  returning id into new_id;
  perform set_config('aurora.shared_list_write', 'off', true);
  return new_id;
end;
$$;

create or replace function public.shared_list_set_item(p_task_id uuid, p_done boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := public.shared_list_caller();
  item_list uuid;
begin
  select list_id into item_list from public.tasks where id = p_task_id and deleted_at is null;
  if item_list is null or coalesce(public.shared_list_role(item_list, caller), '') <> 'edit' then
    raise exception using errcode = '42501', message = 'Você não pode mudar este item.';
  end if;
  update public.tasks
  set is_completed = coalesce(p_done, false),
      completed_at = case when coalesce(p_done, false) then now() else null end
  where id = p_task_id;
end;
$$;

create or replace function public.shared_list_remove_item(p_task_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := public.shared_list_caller();
  item_list uuid;
begin
  select list_id into item_list from public.tasks where id = p_task_id and deleted_at is null;
  if item_list is null or coalesce(public.shared_list_role(item_list, caller), '') <> 'edit' then
    raise exception using errcode = '42501', message = 'Você não pode mudar este item.';
  end if;
  update public.tasks set deleted_at = now() where id = p_task_id;
end;
$$;

-- Sair da lista (membro) ou tirar alguém dela (dona).
create or replace function public.leave_shared_list(p_list_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := public.shared_list_caller();
begin
  delete from public.list_members where list_id = p_list_id and member_id = caller;
end;
$$;

create or replace function public.remove_list_member(p_list_id uuid, p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := public.shared_list_caller();
begin
  delete from public.list_members
  where list_id = p_list_id and member_id = p_member_id and owner_id = caller;
  if not found then
    raise exception using errcode = 'P0002', message = 'Pessoa não encontrada nesta lista.';
  end if;
end;
$$;

-- Só pessoas com sessão chamam as funções públicas.
do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.create_list_invite(uuid, text)',
    'public.accept_list_invite(text)',
    'public.load_shared_lists()',
    'public.shared_list_add_item(uuid, text)',
    'public.shared_list_set_item(uuid, boolean)',
    'public.shared_list_remove_item(uuid)',
    'public.leave_shared_list(uuid)',
    'public.remove_list_member(uuid, uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end;
$$;

commit;
