import assert from 'node:assert/strict';
import { deleteAccountPermanently } from '../supabase/functions/delete-account/account-deletion.js';
import { parseAllowedOrigins } from '../supabase/functions/delete-account/allowed-origins.js';
import { readFileSync } from 'node:fs';
import {
  ACCOUNT_DELETION_REASONS as SERVER_REASONS,
  normalizeDeletionReason,
  readDeletionReason,
  recordDeletionReason,
} from '../supabase/functions/delete-account/deletion-reasons.js';
import {
  ACCOUNT_DELETE_WORD,
  ACCOUNT_DELETION_REASONS,
  accountDeletionReason,
  isAccountDeleteWord,
} from '../src/js/constants/account-deletion.js';

let deleteUserArguments;
await deleteAccountPermanently({
  auth: {
    admin: {
      deleteUser: async (...args) => {
        deleteUserArguments = args;
        return { error: null };
      },
    },
  },
}, 'user-id');
assert.deepEqual(deleteUserArguments, ['user-id', false]);

assert.deepEqual(
  parseAllowedOrigins('https://aurora.example, http://localhost:5173, https://*.example'),
  ['https://aurora.example'],
);

// Palavra final: APAGAR, aceitando minúsculas e espaços nas pontas (teclado do celular).
assert.equal(ACCOUNT_DELETE_WORD, 'APAGAR');
assert.equal(isAccountDeleteWord('APAGAR'), true);
assert.equal(isAccountDeleteWord(' Apagar '), true);
assert.equal(isAccountDeleteWord('EXCLUIR'), false);
assert.equal(isAccountDeleteWord('APAGA'), false);
assert.equal(isAccountDeleteWord(null), false);

// Motivos: a mesma lista no app, na função e na tabela.
const clientIds = ACCOUNT_DELETION_REASONS.map((reason) => reason.id);
assert.deepEqual(clientIds, [...SERVER_REASONS]);
const migration = readFileSync(
  new URL('../supabase/migrations/20261211160000_account_deletion_reasons.sql', import.meta.url),
  'utf8',
);
const sqlList = `(${clientIds.map((id) => `'${id}'`).join(', ')})`;
assert.equal(migration.split(sqlList).length - 1, 2, 'a tabela e a função aceitam exatamente os mesmos motivos');
assert.doesNotMatch(migration, /user_id|email|ip_address/, 'o motivo não guarda nada que identifique a pessoa');
assert.match(migration, /revoke all on table public\.account_deletion_reasons from public, anon, authenticated/);
assert.match(migration, /grant execute on function public\.record_account_deletion_reason\(text\) to service_role/);
assert.equal(accountDeletionReason('privacy'), 'privacy');
assert.equal(accountDeletionReason('qualquer coisa'), '');
assert.equal(normalizeDeletionReason(' other '), 'other');
assert.equal(normalizeDeletionReason('<script>'), '');

const request = (body) => new Request('https://aurora.example/functions/v1/delete-account', { method: 'POST', body });
assert.equal(await readDeletionReason(request(JSON.stringify({ reason: 'hard-to-use' }))), 'hard-to-use');
assert.equal(await readDeletionReason(request('')), '');
assert.equal(await readDeletionReason(request('{nao é json')), '');
assert.equal(await readDeletionReason(request(JSON.stringify({ reason: 'x'.repeat(2000) }))), '');

let rpcCall;
const rpcClient = {
  rpc: async (...args) => {
    rpcCall = args;
    return { data: true, error: null };
  },
};
assert.equal(await recordDeletionReason(rpcClient, 'privacy'), true);
assert.deepEqual(rpcCall, ['record_account_deletion_reason', { p_reason: 'privacy' }]);
rpcCall = null;
assert.equal(await recordDeletionReason(rpcClient, ''), false);
assert.equal(rpcCall, null, 'sem motivo, nada é gravado');

// A função só grava o motivo depois que a exclusão foi confirmada.
const functionSource = readFileSync(new URL('../supabase/functions/delete-account/index.js', import.meta.url), 'utf8');
assert.ok(
  functionSource.indexOf('deleteAccountPermanently(adminClient') < functionSource.indexOf('recordDeletionReason(adminClient'),
);

// O passo 2 abre a janela única de exportação, e o motivo some sozinho depois de 365 dias.
const dialogsSource = readFileSync(new URL('../src/js/app/finance-dialogs-accounts.js', import.meta.url), 'utf8');
assert.match(dialogsSource, /data-action="data-export-open"/);
assert.doesNotMatch(dialogsSource, /data-action="account-delete-export"/);
const cleanupSql = readFileSync(
  new URL('../supabase/migrations/20261211160000_account_deletion_reasons.sql', import.meta.url),
  'utf8',
);
assert.match(cleanupSql, /cron\.schedule\(\s*'purge-old-account-deletion-reasons'/);
assert.match(cleanupSql, /created_on < current_date - 365/);

console.log('delete-account-check: all checks passed');

