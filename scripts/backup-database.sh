#!/usr/bin/env bash
# Copia o banco e cifra a cópia com um certificado público. Só quem tem a chave privada consegue abrir.
# Uso: scripts/backup-database.sh certificado.pem copia.dump.cms
# A conexão vem das variáveis PGHOST, PGPORT, PGUSER, PGPASSWORD e PGDATABASE.
set -euo pipefail
umask 077

certificate=${1:?Informe o certificado público}
output=${2:?Informe o arquivo de saída}

# A cópia aberta fica só na memória da máquina (/dev/shm) e some no fim, dê certo ou não.
work=$(mktemp -d "${BACKUP_TMPDIR:-/dev/shm}/aurora-backup.XXXXXX")
trap 'rm -rf "$work"' EXIT

# Sessões, códigos de entrada, segundo fator (o app não usa) e registros de acesso ficam de fora: são sensíveis e não fazem falta.
pg_dump --format=custom --no-password --lock-wait-timeout=60s \
  --schema=public --schema=auth \
  --exclude-table-data='auth.audit_log_entries' \
  --exclude-table-data='auth.flow_state' \
  --exclude-table-data='auth.mfa_*' \
  --exclude-table-data='auth.oauth_*' \
  --exclude-table-data='auth.one_time_tokens' \
  --exclude-table-data='auth.refresh_tokens' \
  --exclude-table-data='auth.saml_relay_states' \
  --exclude-table-data='auth.sessions' \
  --exclude-table-data='auth.webauthn_challenges' \
  --file="$work/banco.dump"

# Uma cópia sem contas ou sem as tabelas principais não vale: melhor falhar do que guardar.
pg_restore --list "$work/banco.dump" > "$work/lista"
for table in 'auth users' 'auth identities' 'public profiles' 'public user_settings' 'public tasks'; do
  grep -q " TABLE DATA $table " "$work/lista" || { echo "A cópia veio sem a tabela: $table" >&2; exit 1; }
done
pg_restore --data-only --schema=auth --table=users --file="$work/contas.sql" "$work/banco.dump"
awk '/^COPY /{on=1; next} /^\\\./{on=0} on{rows++} END{exit rows < 1}' "$work/contas.sql" ||
  { echo 'A cópia veio sem nenhuma conta.' >&2; exit 1; }

openssl cms -encrypt -binary -stream -aes-256-gcm -outform DER \
  -in "$work/banco.dump" -out "$output" \
  -recip "$certificate" -keyopt rsa_padding_mode:oaep

echo "Cópia cifrada pronta: $(wc -c < "$output" | tr -d ' ') bytes."
