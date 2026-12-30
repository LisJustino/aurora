#!/usr/bin/env bash
# Abre uma cópia cifrada e a coloca num projeto Supabase novo e vazio. Recusa um banco que já tenha tabelas.
# Uso: scripts/restore-database.sh copia.dump.cms chave-privada.pem
# Sem a chave, o arquivo já é a cópia aberta: só o teste (local-backup/testar-copia.sh) usa assim.
# A conexão vem das variáveis PGHOST, PGPORT, PGUSER, PGPASSWORD e PGDATABASE.
set -euo pipefail
umask 077

backup=${1:?Informe a cópia cifrada}
key=${2:-}

work=$(mktemp -d "${BACKUP_TMPDIR:-${TMPDIR:-/tmp}}/aurora-restore.XXXXXX")
trap 'rm -rf "$work"' EXIT

tables=$(psql --no-psqlrc --tuples-only --no-align --command="select count(*) from pg_tables where schemaname = 'public'" | tr -d '\r')
if [ "$tables" != 0 ]; then
  echo "Este banco já tem $tables tabelas. Restaure só num projeto novo." >&2
  exit 1
fi

if [ -n "$key" ]; then
  openssl cms -decrypt -binary -inform DER -in "$backup" -out "$work/banco.dump" -inkey "$key"
else
  cp "$backup" "$work/banco.dump"
fi

# Um projeto novo libera sozinho tabelas e funções para quem usa o app. Sem isto, o que era fechado voltaria aberto.
cat > "$work/1-antes.sql" <<'SQL'
alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges in schema public revoke all on functions from anon, authenticated, service_role;
SQL

# As contas entram primeiro, porque todo o resto aponta para elas. O gatilho que cria o perfil entra por último.
for table in users identities; do
  pg_restore --data-only --schema=auth --table="$table" --file="$work/2-$table.sql" "$work/banco.dump"
done
pg_restore --list "$work/banco.dump" | tr -d '\r' > "$work/lista"
grep -v ' DEFAULT ACL .* supabase_admin$' "$work/lista" > "$work/lista-public"
pg_restore --no-owner --schema=public --use-list="$work/lista-public" --file="$work/3-app.sql" "$work/banco.dump"
grep ' TRIGGER auth users ' "$work/lista" > "$work/lista-gatilhos" || true
pg_restore --use-list="$work/lista-gatilhos" --file="$work/4-gatilhos.sql" "$work/banco.dump"

# Tudo numa transação só: se algo falhar, nada fica pela metade.
psql --no-psqlrc --quiet --single-transaction --set=ON_ERROR_STOP=1 --output="$work/saida" \
  --file="$work/1-antes.sql" --file="$work/2-users.sql" --file="$work/2-identities.sql" \
  --file="$work/3-app.sql" --file="$work/4-gatilhos.sql"

echo 'Banco restaurado. Confira os passos seguintes no README.'
