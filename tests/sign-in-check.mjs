// Entrar na conta com o cliente de verdade do Supabase em cima de um servidor de mentira.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { createAuthSessionStorage, hasStoredAuthSession } from '../src/js/data/supabase-client.js';
import {
  createLegalConsentMetadata,
  pendingConsent,
  PRIVACY_POLICY_VERSION,
  TERMS_DOCUMENT_VERSION,
} from '../src/js/services/account-consent.js';
import { isRejectedAccountSession } from '../src/js/services/account-errors.js';
import { readSession } from '../src/js/services/auth-session.js';
import { requestCode, saveNewPassword, signInWithCode, signInWithPassword } from '../src/js/services/sign-in.js';
import { fakeSupabase, SUPABASE_URL } from './support/fake-supabase.mjs';

const email = 'marina@exemplo.com';
const password = 'cafe com leite';

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
    size: () => values.size,
  };
}

/** Um navegador: o que fica para sempre, o que some ao fechar e o cliente do Supabase. */
function browser(server, kept = memoryStorage()) {
  const places = { localStorage: kept, sessionStorage: memoryStorage() };
  const client = createClient(SUPABASE_URL, 'chave-publica-de-teste', {
    auth: { storage: createAuthSessionStorage(places), flowType: 'pkce', autoRefreshToken: false },
    global: { fetch: server.fetch },
  });
  return { ...places, client };
}

function setUp(user = {}) {
  const server = fakeSupabase();
  const added = server.addUser({ email, password, metadata: createLegalConsentMetadata(), ...user });
  return { server, user: added, ...browser(server) };
}

test('e-mail e senha certos entram', async () => {
  const { client, user } = setUp();
  const result = await signInWithPassword(client, { email, password, remember: true });
  assert.equal(result.user.id, user.id);
});

test('senha errada, e-mail sem conta, servidor fora e sem internet têm frases diferentes', async () => {
  const { client, server } = setUp();
  const messageOf = async (input) =>
    (await signInWithPassword(client, { email, password, remember: true, ...input })).problem.message;
  const wrong = 'E-mail ou senha não conferem. Tente de novo ou entre com código.';
  assert.equal(await messageOf({ password: 'errada' }), wrong);
  assert.equal(await messageOf({ email: 'ninguem@exemplo.com' }), wrong);
  const { handle } = server;
  server.handle = async () => ({ status: 503, body: {} });
  assert.equal(await messageOf({}), 'Não deu para entrar agora. Tente de novo em instantes.');
  server.handle = handle;
  server.down = true;
  assert.equal(await messageOf({}), 'Sem internet. Tente de novo quando voltar.');
});

test('manter conectado guarda a sessão no aparelho; sem ele, ela some ao fechar', async () => {
  const kept = setUp();
  await signInWithPassword(kept.client, { email, password, remember: true });
  assert.deepEqual([kept.localStorage.size(), kept.sessionStorage.size()], [1, 0]);
  const reopened = browser(kept.server, kept.localStorage);
  assert.equal(hasStoredAuthSession(reopened, SUPABASE_URL), true);
  assert.equal((await readSession(reopened.client)).user.email, email);

  const visit = setUp();
  await signInWithPassword(visit.client, { email, password, remember: false });
  assert.deepEqual([visit.localStorage.size(), visit.sessionStorage.size()], [0, 1]);
  assert.equal(await readSession(browser(visit.server, visit.localStorage).client), null);
});

test('código do e-mail entra, e errado avisa', async () => {
  const { client, server, user } = setUp();
  assert.deepEqual(await requestCode(client, { email, remember: true }), { sent: true });
  const wrong = await signInWithCode(client, { email, code: '000000x' });
  assert.equal(wrong.problem.message, 'Esse código não vale mais ou está errado. Confira os números ou peça outro.');
  const right = await signInWithCode(client, { email, code: server.codeFor(email) });
  assert.equal(right.user.id, user.id);
});

test('pedir código sem ter conta, ou duas vezes seguidas, diz o que houve', async () => {
  const { client } = setUp();
  const ask = async (address) => (await requestCode(client, { email: address, remember: true })).problem?.message;
  assert.equal(await ask('ninguem@exemplo.com'), 'Não achamos uma conta com esse e-mail.');
  assert.equal(await ask(email), undefined);
  assert.equal(await ask(email), 'Acabamos de mandar um código. Espere um minuto para pedir outro.');
});

test('conta que nunca confirmou o e-mail pede o código e depois entra', async () => {
  const { client, server } = setUp({ confirmed: false });
  assert.deepEqual(await signInWithPassword(client, { email, password, remember: true }), { unconfirmed: true });
  await requestCode(client, { email, remember: true });
  await signInWithCode(client, { email, code: server.codeFor(email) });
  assert.equal((await signInWithPassword(client, { email, password, remember: true })).user.email, email);
});

test('senha nova depois do código', async () => {
  const { client, server } = setUp();
  await requestCode(client, { email, remember: true });
  await signInWithCode(client, { email, code: server.codeFor(email) });
  const messageOf = async (value) => (await saveNewPassword(client, value)).problem?.message;
  assert.equal(await messageOf(password), 'Essa já é a sua senha. Escolha outra.');
  server.passwordNeedsMix = true;
  assert.equal(await messageOf('outra frase curta'), 'Misture letra maiúscula, minúscula, número e símbolo.');
  assert.equal(await messageOf('Outra frase 2027!'), undefined);
  await client.auth.signOut({ scope: 'local' });
  assert.match(await messageOf('mais uma frase curta'), /acabou/);
  assert.ok((await signInWithPassword(client, { email, password: 'Outra frase 2027!', remember: true })).user);
});

test('a conta é lida enquanto o servidor confere a sessão, e só com os termos aceitos', async () => {
  const { client, server } = setUp();
  await signInWithPassword(client, { email, password, remember: true });
  server.requests.length = 0;
  const { early } = await readSession(client);
  assert.deepEqual(server.requests.sort(), ['GET auth/v1/user', 'POST rest/v1/rpc/load_relational_account']);
  assert.equal(early.includeCycle, false);
  assert.ok(Array.isArray((await early.promise).data.tasks));

  const old = setUp({ metadata: { ...createLegalConsentMetadata(), privacy_policy_version: '1.0' } });
  await signInWithPassword(old.client, { email, password, remember: true });
  old.server.requests.length = 0;
  assert.equal((await readSession(old.client)).early, null);
  assert.deepEqual(old.server.requests, ['GET auth/v1/user']);
});

test('o Ciclo só é lido com a autorização atual, e não vale a leitura feita antes de ela ser retirada', async () => {
  const consent = { cycle_data_consent_version: '2.2', cycle_data_consent_at: '2026-12-01T12:00:00Z' };
  const visit = async (metadata) => {
    const scene = setUp({ metadata: { ...createLegalConsentMetadata(), ...metadata } });
    await signInWithPassword(scene.client, { email, password, remember: true });
    return { ...scene, early: (await readSession(scene.client)).early };
  };
  assert.equal((await visit({ ...consent, cycle_data_consent_version: '2.1' })).early.includeCycle, false);
  const { client, user, early } = await visit(consent);
  assert.equal(early.includeCycle, true);
  user.metadata.cycle_data_consent_revoked_at = '2026-12-20T12:00:00Z';
  assert.equal((await readSession(client)).early, null);
});

test('sessão que o servidor não aceita mais é diferente de falta de internet', async () => {
  const { client, server } = setUp();
  await signInWithPassword(client, { email, password, remember: true });
  server.down = true;
  await assert.rejects(readSession(client), (error) => !isRejectedAccountSession(error));
  server.down = false;
  server.endSessions();
  await assert.rejects(readSession(client), isRejectedAccountSession);
  const ended = [{ status: 401 }, { status: 403 }, { status: 400, code: 'refresh_token_not_found' }];
  assert.deepEqual(ended.map(isRejectedAccountSession), [true, true, true]);
  assert.deepEqual([{ status: 500 }, { status: 429 }, new TypeError()].map(isRejectedAccountSession), [
    false,
    false,
    false,
  ]);
});

test('quem falta aceitar os termos, e quem veio do Google sem perfil', () => {
  const account = (metadata, provider = 'email') => ({ user_metadata: metadata, app_metadata: { provider } });
  const current = createLegalConsentMetadata();
  assert.deepEqual(
    [current.terms_version, current.privacy_policy_version],
    [TERMS_DOCUMENT_VERSION, PRIVACY_POLICY_VERSION],
  );
  assert.equal(pendingConsent(account({ name: 'Marina', ...current })), null);
  assert.deepEqual(pendingConsent(account({ name: 'Marina', ...current, terms_version: '1.0' })), {
    isUpdate: true,
    needsProfile: false,
    name: 'Marina',
  });
  assert.deepEqual(pendingConsent(account({ full_name: 'Marina Dias' }, 'google')), {
    isUpdate: false,
    needsProfile: true,
    name: 'Marina Dias',
  });
  const complete = { name: 'Marina', preferred_name: 'Marina', age_confirmed: true, ...current };
  assert.equal(pendingConsent(account(complete, 'google')), null);
});
