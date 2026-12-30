#!/usr/bin/env bash
# Abre uma cópia e a restaura num Postgres temporário, neste computador, para provar que ela serve. Não usa a internet
# nem o banco de verdade, mostra só quantidades e apaga tudo no fim.
# Uso: testar-copia.sh copia.dump.cms chave-privada.pem pasta-temporaria
# Precisa dos programas do Postgres 17 no PATH.
set -euo pipefail
umask 077

copy=${1:?Informe a cópia}
key=${2:?Informe a chave privada}
folder=${3:?Informe a pasta temporária}
here=$(cd "$(dirname "$0")" && pwd)
restore="$here/restore-database.sh"
[ -f "$restore" ] || restore="$here/../restore-database.sh"
for tool in initdb pg_ctl postgres psql pg_restore openssl; do
  command -v "$tool" > /dev/null || { echo "Falta o programa: $tool" >&2; exit 1; }
done

work=$(mktemp -d "$folder/teste.XXXXXX")
finish() {
  status=$?
  trap - EXIT
  [ ! -f "$work/banco/postmaster.pid" ] || pg_ctl stop -D "$work/banco" -m immediate -w > /dev/null 2>&1 || true
  rm -rf "$work" || { sleep 2; rm -rf "$work"; } || echo "Apague esta pasta à mão: $work" >&2
  exit "$status"
}
trap finish EXIT
trap 'exit 1' INT TERM

echo '1 de 4. Abrir a cópia. Digite a senha da chave (ela não aparece na tela).'
openssl cms -decrypt -binary -inform DER -in "$copy" -out "$work/aberta.dump" -inkey "$key" ||
  { echo 'A cópia não abriu. Confira se a chave é a certa e se a senha está correta.' >&2; exit 1; }

echo '2 de 4. Ligar um banco vazio e temporário.'
for name in $(compgen -e PG || true); do unset "$name"; done
export PGHOST=127.0.0.1 PGUSER=postgres PGDATABASE=postgres PGSSLMODE=disable PGCLIENTENCODING=UTF8
PGPASSWORD=$(openssl rand -hex 24)
export PGPASSWORD
printf '%s\n' "$PGPASSWORD" > "$work/senha"
initdb -D "$work/banco" -U postgres -A scram-sha-256 --pwfile="$work/senha" --encoding=UTF8 --locale=C \
  > "$work/inicio.txt" 2>&1 || { cat "$work/inicio.txt" >&2; exit 1; }
rm "$work/senha"
started=''
for _ in 1 2 3 4 5; do
  export PGPORT=$((49152 + RANDOM % 16000))
  if pg_ctl start -D "$work/banco" -w -t 60 -l "$work/servidor.txt" \
    -o "-p $PGPORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=" > /dev/null 2>&1; then started=1; break; fi
done
[ -n "$started" ] || { echo 'O banco temporário não ligou.' >&2; tail -5 "$work/servidor.txt" >&2; exit 1; }

run() { psql --no-psqlrc --quiet --tuples-only --no-align --set=ON_ERROR_STOP=1 "$@" | tr -d '\r'; }

# O que um projeto Supabase novo já teria: os papéis e as tabelas de contas, vazias.
pg_restore --schema-only --file="$work/tudo.sql" "$work/aberta.dump"
{
  printf '%s\n' anon authenticated service_role supabase_admin supabase_auth_admin
  tr -d '\r' < "$work/tudo.sql" | sed -nE \
    -e 's/^GRANT .* TO "?([A-Za-z0-9_]+)"?( WITH GRANT OPTION)?;$/\1/p' \
    -e 's/^ALTER DEFAULT PRIVILEGES FOR ROLE "?([A-Za-z0-9_]+)"? .*/\1/p' \
    -e 's/^ALTER .* OWNER TO "?([A-Za-z0-9_]+)"?;$/\1/p'
} | sort -u | grep -vxE 'PUBLIC|postgres|pg_.*' | sed 's/.*/create role "&" nologin;/' > "$work/papeis.sql"
run --file="$work/papeis.sql"
run --command='create schema auth'
pg_restore --list "$work/aberta.dump" | tr -d '\r' > "$work/lista"
grep -vE ' (TRIGGER|POLICY|ROW SECURITY|DEFAULT ACL|ACL|COMMENT|EVENT TRIGGER) ' "$work/lista" > "$work/lista-contas"
pg_restore --schema-only --no-owner --no-privileges --schema=auth --use-list="$work/lista-contas" \
  --file="$work/contas.sql" "$work/aberta.dump"
run --single-transaction --file="$work/contas.sql" > /dev/null

echo '3 de 4. Restaurar.'
BACKUP_TMPDIR="$work" bash "$restore" "$work/aberta.dump" > /dev/null

echo '4 de 4. Comparar o que está na cópia com o que voltou.'
pg_restore --data-only --file=- "$work/aberta.dump" | tr -d '\r' | awk '
  !on && /^COPY / { split($0, part, " "); name = part[2]; gsub(/"/, "", name); rows = 0; on = 1; next }
  on && /^\\\.$/ { if (name ~ /^public\./ || name == "auth.users" || name == "auth.identities") print name, rows; on = 0; next }
  on { rows++ }' | sort > "$work/na-copia"
run --command="select format('%s.%s %s', schemaname, tablename,
    (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from %I.%I', schemaname, tablename), false, true, '')))[1])
  from pg_tables where schemaname = 'public' or (schemaname = 'auth' and tablename in ('users', 'identities'))" |
  sort > "$work/no-banco"
diff "$work/na-copia" "$work/no-banco" > "$work/diferenca" ||
  { echo 'O que voltou é diferente do que está na cópia:' >&2; cat "$work/diferenca" >&2; exit 1; }
open=$(run --command="select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity
  and (has_table_privilege('anon', oid, 'select') or has_table_privilege('authenticated', oid, 'select'))")
[ "$open" = 0 ] || { echo "Voltaram $open tabelas abertas para qualquer pessoa." >&2; exit 1; }

echo
awk '$1 == "auth.users" { users = $2 } /^public\./ { tables++; rows += $2 }
  END { printf "TUDO CERTO. A cópia abriu e voltou inteira: %d contas, %d tabelas e %d registros.\n", users, tables, rows }' "$work/no-banco"
