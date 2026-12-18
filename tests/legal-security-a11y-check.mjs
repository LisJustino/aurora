import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recordLegalConsentEvents } from '../src/js/services/account-consent.js';
import { decodeCloudflareEmail } from '../src/js/features/footer/legal-dialog.js';
import { exportAccountSnapshotJson, requestAccountDeletionWithDetails } from '../src/js/services/account-client.js';

const headers = readFileSync(new URL('../_headers', import.meta.url), 'utf8');
const privacyHtml = readFileSync(new URL('../privacy.html', import.meta.url), 'utf8');
const termsHtml = readFileSync(new URL('../terms.html', import.meta.url), 'utf8');
const migrationSql = readFileSync(
  new URL('../supabase/migrations/20261202190000_legal_consent_audit_and_cycle_purge.sql', import.meta.url),
  'utf8',
);
const deleteAccountFn = readFileSync(
  new URL('../supabase/functions/delete-account/index.js', import.meta.url),
  'utf8',
);
const submitSuggestionFn = readFileSync(
  new URL('../supabase/functions/submit-suggestion/index.js', import.meta.url),
  'utf8',
);
const dialogsSource = readFileSync(new URL('../src/js/app/dialogs.js', import.meta.url), 'utf8');
const storageNoticeSource = readFileSync(
  new URL('../src/js/features/footer/storage-notice.js', import.meta.url),
  'utf8',
);
const cycleViewSource = readFileSync(new URL('../src/js/features/cycle/view.js', import.meta.url), 'utf8');
const financeViewSource = readFileSync(new URL('../src/js/app/finance-view-accounts.js', import.meta.url), 'utf8');
const legalDialogSource = readFileSync(new URL('../src/js/features/footer/legal-dialog.js', import.meta.url), 'utf8');
const shellSource = readFileSync(new URL('../src/js/app/shell.js', import.meta.url), 'utf8');

// Segurança: CSP bloqueia plugins/object e Edge Functions endurecidas.
assert.match(headers, /object-src 'none'/);
assert.match(deleteAccountFn, /googleRevocationWarning/);
assert.match(submitSuggestionFn, /deriveRateLimitKey/);
assert.doesNotMatch(submitSuggestionFn, /SUGGESTION_RATE_LIMIT_SECRET['"]?\)\s*\|\|\s*serviceRoleKey/);

// LGPD: trilha imutável de consentimentos e eliminação direta de Ciclo no banco.
assert.match(migrationSql, /create table if not exists public\.legal_consent_events/i);
assert.match(migrationSql, /alter table public\.legal_consent_events force row level security/i);
assert.match(migrationSql, /create or replace function public\.record_legal_consent_event/i);
assert.match(migrationSql, /create or replace function public\.purge_cycle_data/i);
assert.match(migrationSql, /create or replace function public\.prune_expired_public_suggestions/i);
assert.match(migrationSql, /revoke all on function public\.prune_expired_public_suggestions\(\) from public, anon, authenticated/i);

// Documentos legais: consistência técnica, LGPD, Google Limited Use e acessibilidade.
assert.match(privacyHtml, /HTTPS\/TLS/);
assert.match(privacyHtml, /Limited Use/);
assert.match(privacyHtml, /Resolução CD\/ANPD nº 19\/2024/);
assert.match(privacyHtml, /Resolução CD\/ANPD nº 15\/2024/);
assert.match(privacyHtml, /Ajustes → Dados e recuperação/);
assert.doesNotMatch(privacyHtml, /Ajustes → Dados e backup/);
assert.match(privacyHtml, /até 12 meses/);
assert.match(termsHtml, /dispositivo médico/);
assert.match(termsHtml, /baixar uma cópia dos dados em JSON/);
assert.match(termsHtml, /Lei nº 13\.146\/2015/);
assert.match(termsHtml, /WCAG 2\.1/);
assert.match(privacyHtml, /contato@aurora-rotinas\.com\.br/);
assert.match(termsHtml, /contato@aurora-rotinas\.com\.br/);
assert.doesNotMatch(privacyHtml, /lisjustino@gmail\.com/);
assert.doesNotMatch(termsHtml, /lisjustino@gmail\.com/);
assert.doesNotMatch(termsHtml, /avisos Push de Hábitos/);

// Acessibilidade: links target="_blank" com indicação para leitores de tela e fallback de título em <dialog>.
for (const [name, html] of [
  ['privacy.html', privacyHtml],
  ['terms.html', termsHtml],
]) {
  const blankLinks = [...html.matchAll(/<a\b[^>]*target="_blank"[^>]*>([\s\S]*?)<\/a>/gi)];
  assert.ok(blankLinks.length > 0, `${name} deve conter links externos com target="_blank".`);
  for (const [, inner] of blankLinks) {
    assert.match(inner, /abre em nova aba/i, `Link target="_blank" sem aviso acessível em ${name}.`);
  }
}
assert.match(storageNoticeSource, /abre em nova aba/i);
assert.match(storageNoticeSource, /has-storage-notice/);
assert.match(cycleViewSource, /data-action="cycle-consent-revoke-delete"/);
assert.match(shellSource, /app-footer-compact/);
assert.match(shellSource, /data-legal-document="terms"/);
assert.match(shellSource, /data-legal-document="privacy"/);
assert.match(shellSource, /mailto:\$\{CONTACT_EMAIL\}/);
assert.match(dialogsSource, /el\.setAttribute\('aria-label', 'Diálogo do Aurora'\)/);
// Regressões críticas: cabeçalhos semanais do Ciclo respeitam weekStartDay(),
// Finanças com 0 contas usa acct-new (nunca acc-new morto) e modal legal não intercepta mailto:.
assert.match(cycleViewSource, /DIAS\[\(weekStartDay\(\) \+ i\) % 7\]/);
assert.match(financeViewSource, /data-action="acct-new"/);
assert.doesNotMatch(financeViewSource, /data-action="acc-new"/);
assert.match(legalDialogSource, /const trigger = dialog \? null : target\.closest\('\[data-legal-document\]'\)/);

// Serviços de cliente: detalhes da exclusão, auditoria de consentimento e exportação pré-exclusão.
const recordedCalls = [];
const recorded = await recordLegalConsentEvents(
  {
    rpc: async (name, params) => {
      recordedCalls.push({ name, params });
      return { error: null };
    },
  },
  [
    { documentType: 'terms', documentVersion: '2.1', action: 'accepted' },
    { documentType: 'privacy', documentVersion: '2.4', action: 'accepted' },
  ],
);
assert.equal(recorded, true);
assert.deepEqual(recordedCalls, [
  {
    name: 'record_legal_consent_event',
    params: { p_document_type: 'terms', p_document_version: '2.1', p_action: 'accepted' },
  },
  {
    name: 'record_legal_consent_event',
    params: { p_document_type: 'privacy', p_document_version: '2.4', p_action: 'accepted' },
  },
]);

assert.deepEqual(
  await requestAccountDeletionWithDetails({
    functions: { invoke: async () => ({ data: { deleted: true, googleRevocationWarning: true }, error: null }) },
  }),
  { deleted: true, googleRevocationWarning: true },
);

const snapshot = await exportAccountSnapshotJson(
  {
    rpc: async (name, params) => {
      assert.equal(name, 'load_relational_account');
      assert.deepEqual(params, { p_include_cycle: false });
      return { data: { tasks: [] }, error: null };
    },
  },
  { includeCycle: false },
);
assert.equal(snapshot.source, 'aurora');
assert.equal(snapshot.includeCycle, false);
assert.deepEqual(snapshot.account, { tasks: [] });

// E-mail de contato: o Cloudflare não deve reescrever (email_off) e, se reescrever, o painel decifra.
const cloudflareEncode = (email, key) =>
  key.toString(16).padStart(2, '0') +
  [...email].map((character) => (character.charCodeAt(0) ^ key).toString(16).padStart(2, '0')).join('');
assert.equal(decodeCloudflareEmail(cloudflareEncode('contato@aurora-rotinas.com.br', 0x5a)), 'contato@aurora-rotinas.com.br');
assert.equal(decodeCloudflareEmail('zz'), '');
assert.equal(decodeCloudflareEmail(cloudflareEncode('<b>@x.y', 3)), '');
assert.match(legalDialogSource, /restoreProtectedEmails\(source\)/);
for (const page of ['terms.html', 'privacy.html']) {
  const html = readFileSync(new URL(`../${page}`, import.meta.url), 'utf8');
  const links = html.match(/<a href="mailto:[^"]+">[^<]+<\/a>/g) || [];
  assert.ok(links.length > 0, `${page} deve ter o e-mail de contato`);
  for (const link of links) assert.ok(html.includes(`<!--email_off-->${link}<!--/email_off-->`), `${page}: e-mail fora de email_off`);
}

console.log('legal-security-a11y-check: all checks passed');
