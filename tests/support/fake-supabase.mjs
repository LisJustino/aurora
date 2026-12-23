// Supabase de mentira para os testes: login, código, Google, senha nova e a conta de cada pessoa.
// Responde com os mesmos códigos de erro do servidor de verdade. Nada sai da máquina.
import { randomUUID } from 'node:crypto';
import { fakeDatabase } from './fake-database.mjs';
import { fakeSharedLists } from './fake-shared-lists.mjs';

export const SUPABASE_URL = 'https://cltymialatksylhzsitz.supabase.co';
const WRONG_CODE = [403, 'otp_expired', 'Token has expired or is invalid'];
const HOUR = 3600;

const base64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = (id) => `${base64({ alg: 'HS256', typ: 'JWT' })}.${base64({ sub: id, jti: randomUUID() })}.assinatura`;

/** @param {{ databaseFor?: (user: any) => any }} [options] `databaseFor` troca o banco de mentira por outro */
export function fakeSupabase({ databaseFor } = {}) {
  const users = [];
  const access = new Map();
  const refresh = new Map();
  const oauthCodes = new Map();
  const codes = new Map();
  const requests = [];
  const sharedLists = fakeSharedLists(users);

  const publicUser = (user) => ({
    id: user.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: user.email,
    app_metadata: { provider: user.provider, providers: [user.provider] },
    user_metadata: user.metadata,
    identities: [{ provider: user.provider }],
    created_at: '2026-12-01T12:00:00Z',
  });
  const reply = (status, body = null) => ({ status, body });
  const refuse = (status, code, message, extra = {}) =>
    reply(status, { code: status, error_code: code, msg: message, ...extra });
  const byEmail = (email) => users.find((user) => user.email === String(email).toLowerCase());

  function startSession(user) {
    const accessToken = token(user.id);
    const refreshToken = randomUUID();
    access.set(accessToken, user);
    refresh.set(refreshToken, user);
    return reply(200, {
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: 'bearer',
      expires_in: HOUR,
      expires_at: Math.floor(Date.now() / 1000) + HOUR,
      user: publicUser(user),
    });
  }

  const auth = {
    'POST token'({ body, query }) {
      const grant = query.get('grant_type');
      if (grant === 'refresh_token') {
        const user = refresh.get(body.refresh_token);
        return user ? startSession(user) : refuse(400, 'refresh_token_not_found', 'Invalid Refresh Token');
      }
      if (grant === 'pkce') {
        const user = oauthCodes.get(body.auth_code);
        oauthCodes.delete(body.auth_code);
        return user && body.code_verifier
          ? startSession(user)
          : refuse(404, 'flow_state_not_found', 'invalid flow state');
      }
      const user = byEmail(body.email);
      if (!user || user.password !== body.password)
        return refuse(400, 'invalid_credentials', 'Invalid login credentials');
      return user.confirmed ? startSession(user) : refuse(400, 'email_not_confirmed', 'Email not confirmed');
    },
    'POST otp'({ body }) {
      const user = byEmail(body.email) || (body.create_user && server.addUser({ email: body.email }));
      if (!user) return refuse(422, 'otp_disabled', 'Signups not allowed for otp');
      if (codes.has(user.email) && !server.codeAgain)
        return refuse(
          429,
          'over_email_send_rate_limit',
          'For security purposes, you can only request this after 60 seconds.',
        );
      codes.set(user.email, String(Math.floor(Math.random() * 1e6)).padStart(6, '0'));
      return reply(200, {});
    },
    'POST signup'({ body }) {
      const { email, password, data } = body;
      if (!data?.age_confirmed) return refuse(400, 'P0001', 'signup_profile_incomplete');
      const known = byEmail(email);
      if (known) return reply(200, { ...publicUser(known), identities: [] });
      const user = server.addUser({ email, password, name: '', confirmed: false, metadata: data });
      codes.set(user.email, '246810');
      return reply(200, publicUser(user));
    },
    'POST resend'({ body }) {
      codes.set(body.email, '135790');
      return reply(200, {});
    },
    'POST verify'({ body }) {
      const user = byEmail(body.email);
      if (!user || codes.get(user.email) !== body.token) return refuse(...WRONG_CODE);
      codes.delete(user.email);
      user.confirmed = true;
      return startSession(user);
    },
    'GET user': ({ user }) => reply(200, publicUser(user)),
    'PUT user'({ user, body }) {
      if (body.password !== undefined) {
        if (body.password === user.password)
          return refuse(422, 'same_password', 'New password should be different from the old password.');
        if (server.passwordNeedsMix && !/[A-Z].*\d|\d.*[A-Z]/.test(body.password))
          return refuse(422, 'weak_password', 'Password is weak', { weak_password: { reasons: ['characters'] } });
        user.password = body.password;
      }
      if (body.email && byEmail(body.email)) return refuse(422, 'email_exists', 'Email already registered');
      if (body.email) user.newEmail = body.email;
      Object.assign(user.metadata, body.data);
      return reply(200, publicUser(user));
    },
    'POST logout'({ user, query }) {
      user.leftFrom = query.get('scope');
      for (const [key, owner] of access) if (owner === user) access.delete(key);
      return reply(204);
    },
  };

  /** Funções do servidor. Cada uma só anota o que recebeu. */
  const functions = {
    'delete-account'({ user, body }) {
      user.leftWith = body.reason || '';
      users.splice(users.indexOf(user), 1);
      return reply(200, { deleted: true });
    },
    'submit-suggestion'({ body }) {
      server.suggestions.push(body.message);
      return reply(200, { ok: true });
    },
    'google-calendar': () => reply(200, { accounts: [] }),
  };

  const server = {
    suggestions: [],
    /** Pedidos recebidos, como `POST auth/v1/otp`. */
    requests,
    /** Fora do ar: nenhum pedido chega. */
    down: false,
    /** Erro que a próxima gravação devolve. */
    failSave: null,
    /** O servidor também exige mistura de letras e números na senha. */
    passwordNeedsMix: false,
    codeAgain: false,
    codeFor: (email) => codes.get(email),

    addUser({ email, password = '', name = 'Marina', provider = 'email', confirmed = true, metadata = {} }) {
      const user = {
        id: randomUUID(),
        email,
        password,
        provider,
        confirmed,
        metadata: { ...(name && { name, preferred_name: name }), ...metadata },
      };
      user.database = databaseFor ? databaseFor(user) : fakeDatabase({ userId: user.id, name });
      users.push(user);
      return user;
    },

    /** O que outra pessoa faz numa lista dividida, sem abrir outro navegador. */
    as(user, name, args = {}) {
      const { data, error } = sharedLists.call(name, args, user);
      if (error) throw new Error(error.message);
      return data;
    },

    /** Sessão pronta, como a que o navegador guarda. */
    sessionOf: (user) => startSession(user).body,

    /** Volta do Google: o endereço que o navegador abriria depois de a pessoa escolher a conta. */
    authorize(url, user) {
      const target = new URL(new URL(url).searchParams.get('redirect_to'));
      if (user) {
        const code = randomUUID();
        oauthCodes.set(code, user);
        target.searchParams.set('code', code);
      } else {
        target.searchParams.set('error', 'access_denied');
        target.searchParams.set('error_description', 'The user denied access');
      }
      return target.href;
    },

    /** Derruba as sessões, como se tivessem vencido. */
    endSessions() {
      access.clear();
      refresh.clear();
    },

    /** @returns {Promise<{ status: number, body: any }>} */
    async handle({ method, url, headers = {}, body = '' }) {
      const { pathname, searchParams } = new URL(url);
      const [, area, , ...path] = pathname.split('/');
      requests.push(`${method} ${pathname.slice(1)}`);
      const input = {
        query: searchParams,
        body: body ? JSON.parse(body) : {},
        user: access.get(String(headers.authorization || '').replace('Bearer ', '')),
      };
      if (area === 'auth') {
        const action = auth[`${method} ${path.join('/')}`];
        if (!action) return reply(404, { msg: 'sem rota' });
        const needsUser = path[0] === 'user' || path[0] === 'logout';
        return needsUser && !input.user ? refuse(403, 'session_not_found', 'Session does not exist') : action(input);
      }
      if (area === 'functions') return functions[path[0]]?.(input) || reply(404, { error: 'sem função' });
      if (area !== 'rest' || path[0] !== 'rpc') return reply(404, { message: 'sem rota' });
      if (!input.user) return reply(401, { code: 'PGRST301', message: 'JWT expired' });
      if (path[1] === 'apply_relational_changes' && server.failSave) {
        const error = server.failSave;
        server.failSave = null;
        return reply(500, error);
      }
      const { data, error } = sharedLists.has(path[1])
        ? sharedLists.call(path[1], input.body, input.user)
        : await input.user.database.rpc(path[1], input.body);
      return error ? reply(400, error) : reply(200, data);
    },

    /** O mesmo servidor como `fetch`, para usar o cliente do Supabase sem navegador. */
    async fetch(url, { method = 'GET', headers, body } = {}) {
      if (server.down) throw new TypeError('Failed to fetch');
      const answer = await server.handle({
        method,
        url: String(url),
        headers: Object.fromEntries(new Headers(headers)),
        body,
      });
      return new Response(answer.body === null ? null : JSON.stringify(answer.body), {
        status: answer.status,
        headers: { 'content-type': 'application/json' },
      });
    },
  };
  return server;
}
