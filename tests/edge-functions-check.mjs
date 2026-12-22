// Roda as funções do servidor de verdade, com o Deno e o banco simulados. Pega o que os testes das partes
// não pegam: uma importação esquecida só aparece quando o pedido chega.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const SUPABASE_STUB = 'data:text/javascript,export const createClient = (...args) => globalThis.__createClient(...args);';
registerHooks({
  resolve: (specifier, context, next) =>
    specifier.startsWith('npm:@supabase/supabase-js')
      ? { url: SUPABASE_STUB, format: 'module', shortCircuit: true }
      : next(specifier, context),
});

const SITE = 'https://aurora.example';
const ANDROID = 'https://localhost';
const IPHONE = 'capacitor://localhost';
const env = {
  ALLOWED_ORIGINS: SITE,
  SUPABASE_URL: 'https://banco.example',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  GOOGLE_CLIENT_ID: 'id',
  GOOGLE_CLIENT_SECRET: 'segredo',
  GOOGLE_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64url'),
};
const calls = [];
// Consulta simulada: aceita qualquer encadeamento e devolve uma lista vazia.
const query = () => {
  const chain = new Proxy(() => {}, {
    get: (_, key) =>
      key === 'then' ? (resolve) => resolve({ data: [], error: null }) : () => chain,
  });
  return chain;
};
globalThis.__createClient = () => ({
  auth: {
    getUser: async (token) =>
      token === 'valido' ? { data: { user: { id: 'conta-1' } }, error: null } : { data: {}, error: new Error('token') },
    admin: {
      deleteUser: async (id) => {
        calls.push(['deleteUser', id]);
        return { error: null };
      },
    },
  },
  from: query,
  rpc: async (name, args) => {
    calls.push([name, args]);
    return { data: name === 'submit_public_suggestion' ? { accepted: true } : true, error: null };
  },
});

async function load(name) {
  let handler;
  globalThis.Deno = { env: { get: (key) => env[key] }, serve: (callback) => (handler = callback) };
  await import(`../supabase/functions/${name}/index.js`);
  return (method, origin, { token, body } = {}) =>
    handler(
      new Request(`https://banco.example/functions/v1/${name}`, {
        method,
        headers: {
          ...(origin ? { Origin: origin } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'x-real-ip': '192.0.2.1',
        },
        body: body && JSON.stringify(body),
      }),
    );
}

const send = {};
for (const name of ['delete-account', 'google-calendar', 'submit-suggestion']) {
  send[name] = await load(name);
  for (const origin of [SITE, ANDROID, IPHONE]) {
    const response = await send[name]('OPTIONS', origin);
    assert.equal(response.status, 204, `${name} aceita ${origin}`);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
  }
  const refused = await send[name]('OPTIONS', 'https://outro.example');
  assert.equal(refused.status, 403, `${name} recusa outros endereços`);
  assert.equal(refused.headers.get('Access-Control-Allow-Origin'), null);
}

// Excluir a conta: só com sessão válida, só a própria conta, e o motivo é guardado.
assert.equal((await send['delete-account']('POST', ANDROID)).status, 401);
assert.equal((await send['delete-account']('POST', ANDROID, { token: 'falso' })).status, 401);
assert.deepEqual(calls, []);
const deleted = await send['delete-account']('POST', ANDROID, { token: 'valido', body: { reason: 'other' } });
assert.equal(deleted.status, 200);
assert.deepEqual(await deleted.json(), { deleted: true, googleRevocationWarning: false });
assert.deepEqual(calls.splice(0), [
  ['deleteUser', 'conta-1'],
  ['record_account_deletion_reason', { p_reason: 'other' }],
]);

// Agenda Google e sugestões respondem ao app.
const listed = await send['google-calendar']('POST', IPHONE, { token: 'valido', body: { action: 'list' } });
assert.equal(listed.status, 200);
assert.deepEqual(await listed.json(), { accounts: [] });
const suggested = await send['submit-suggestion']('POST', ANDROID, { body: { message: 'Uma sugestão de teste.' } });
assert.equal(suggested.status, 200);
assert.equal(calls[0][0], 'submit_public_suggestion');
