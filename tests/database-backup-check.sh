#!/usr/bin/env bash
# Copia um banco de mentira, cifra, abre, restaura e compara. Precisa de um Postgres 17 descartável (variáveis PG*).
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d "${BACKUP_TMPDIR:-${TMPDIR:-/tmp}}/aurora-check.XXXXXX")
trap 'rm -rf "$work"' EXIT
fail() { echo "FALHOU: $1" >&2; exit 1; }
run() { psql --no-psqlrc --quiet --tuples-only --no-align --set=ON_ERROR_STOP=1 "$@" | tr -d '\r'; }

run --dbname=postgres <<'SQL'
drop database if exists aurora_origem;
drop database if exists aurora_destino;
drop role if exists aurora_backup_teste;
create database aurora_origem;
create database aurora_destino;
create role aurora_backup_teste login bypassrls password 'teste';
grant pg_read_all_data to aurora_backup_teste;
do $$ declare name text; begin
  foreach name in array array['anon', 'authenticated', 'service_role'] loop
    if not exists (select 1 from pg_roles where rolname = name) then execute format('create role %I nologin', name); end if;
  end loop;
end $$;
SQL

for database in aurora_origem aurora_destino; do
  run --dbname="$database" <<'SQL'
create schema auth;
create table auth.users (id uuid primary key, email text, phone text, confirmed text generated always as (coalesce(email, phone)) stored);
create table auth.identities (id uuid primary key, user_id uuid not null references auth.users on delete cascade);
create table auth.sessions (id uuid primary key, user_id uuid, secret text);
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
SQL
done

run --dbname=aurora_origem <<'SQL'
create table public.profiles (user_id uuid primary key references auth.users on delete cascade, name text);
create table public.user_settings (user_id uuid primary key references auth.users on delete cascade, preferences jsonb);
create table public.tasks (id bigint generated always as identity primary key, user_id uuid not null references auth.users, title text);
create table public.reminders (user_id uuid, body text);
alter table public.tasks enable row level security;
create policy tasks_none on public.tasks for select to authenticated using (false);
revoke all on public.reminders from anon, authenticated;
create function public.create_profile() returns trigger language plpgsql security definer set search_path = '' as
  $$ begin insert into public.profiles values (new.id, 'automático'); return new; end $$;
revoke all on function public.create_profile() from public, anon, authenticated;
create trigger on_user after insert on auth.users for each row execute function public.create_profile();
insert into auth.users (id, email) values ('11111111-1111-4111-8111-111111111111', 'ana@exemplo.test'), ('22222222-2222-4222-8222-222222222222', 'bia@exemplo.test');
insert into auth.identities select id, id from auth.users;
insert into auth.sessions select id, id, 'SEGREDO-DE-SESSAO' from auth.users;
update public.profiles set name = E'Ação "x"\n\\ 😀';
insert into public.user_settings select id, '{"cats": ["pão"]}' from auth.users;
insert into public.tasks (user_id, title) select id, 'Tarefa ' || n from auth.users, generate_series(1, 500) n;
insert into public.reminders select id, 'aviso' from auth.users;
SQL

printf '[req]\ndistinguished_name=dn\nprompt=no\n[dn]\nCN=teste\n' > "$work/req.cnf"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -config "$work/req.cnf" \
  -keyout "$work/chave.pem" -out "$work/certificado.pem" 2>/dev/null

copy="$work/copia.dump.cms"
PGDATABASE=aurora_origem PGUSER=aurora_backup_teste PGPASSWORD=teste scripts/backup-database.sh "$work/certificado.pem" "$copy"
if grep -aqE 'PGDMP|exemplo\.test' "$copy"; then fail 'há conteúdo legível na cópia cifrada'; fi

openssl cms -decrypt -binary -inform DER -in "$copy" -out "$work/aberta.dump" -inkey "$work/chave.pem"
pg_restore --file="$work/aberta.sql" "$work/aberta.dump"
if grep -q 'SEGREDO-DE-SESSAO' "$work/aberta.sql"; then fail 'as sessões entraram na cópia'; fi

# Um byte trocado no meio precisa ser recusado, sem escrever nada no banco.
cp "$copy" "$work/estragada.cms"
middle=$(($(wc -c < "$copy") / 2))
byte=$(od -An -tu1 -j "$middle" -N 1 "$copy" | tr -d ' ')
printf "\\$(printf '%03o' $((byte ^ 255)))" | dd of="$work/estragada.cms" bs=1 seek="$middle" conv=notrunc 2>/dev/null
if PGDATABASE=aurora_destino scripts/restore-database.sh "$work/estragada.cms" "$work/chave.pem" 2>/dev/null; then fail 'aceitou uma cópia estragada'; fi

PGDATABASE=aurora_destino scripts/restore-database.sh "$copy" "$work/chave.pem"

summary="select 'contas', md5(string_agg(u::text, '|' order by id)) from auth.users u
union all select 'identidades', md5(string_agg(i::text, '|' order by id)) from auth.identities i
union all select 'perfis', md5(string_agg(p::text, '|' order by user_id)) from public.profiles p
union all select 'ajustes', md5(string_agg(s::text, '|' order by user_id)) from public.user_settings s
union all select 'tarefas', md5(string_agg(t::text, '|' order by id)) from public.tasks t
union all select 'avisos', md5(string_agg(r::text, '|' order by user_id)) from public.reminders r
union all select 'rls', string_agg(relname || relrowsecurity, ',' order by relname) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'
union all select 'regras', string_agg(policyname || cmd || qual, ',' order by policyname) from pg_policies
union all select 'gatilhos', string_agg(tgname, ',' order by tgname) from pg_trigger where not tgisinternal
union all select 'permissões', string_agg(r || t || p || has_table_privilege(r, 'public.' || t, p), ',' order by r, t, p)
  from unnest(array['anon', 'authenticated', 'service_role']) r, unnest(array['tasks', 'reminders']) t, unnest(array['select', 'insert', 'delete']) p
union all select 'função', string_agg(r || has_function_privilege(r, 'public.create_profile()', 'execute'), ',' order by r) from unnest(array['anon', 'authenticated', 'service_role']) r"
run --dbname=aurora_origem <<< "$summary" > "$work/origem"
run --dbname=aurora_destino <<< "$summary" > "$work/destino"
[ "$(wc -l < "$work/origem")" -eq 11 ] || fail 'a comparação veio incompleta'
diff "$work/origem" "$work/destino" || fail 'o banco restaurado ficou diferente'

if PGDATABASE=aurora_destino scripts/restore-database.sh "$copy" "$work/chave.pem" 2>/dev/null; then fail 'restaurou por cima de um banco com dados'; fi

run --dbname=aurora_origem --command='truncate auth.users cascade'
if PGDATABASE=aurora_origem scripts/backup-database.sh "$work/certificado.pem" "$work/vazia.cms" 2>/dev/null; then fail 'aceitou uma cópia sem contas'; fi
[ ! -e "$work/vazia.cms" ] || fail 'guardou uma cópia sem contas'
echo 'Cópia do banco: cifrar, abrir, restaurar e recusar, tudo certo.'
