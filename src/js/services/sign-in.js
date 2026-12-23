// @ts-check
// Entrar na conta. Nada aqui lança erro: cada função devolve quem entrou ou o que dizer na tela.
import { setRememberSession } from '../data/supabase-client.js';
import { isNativeApp, platformName } from '../utils/platform.js';
import { NATIVE_AUTH_REDIRECT_URL } from '../utils/native-auth-callback.js';
import { createLegalConsentMetadata, getOAuthRedirectUrl, recordCurrentConsent } from './account-consent.js';
import {
  authCallbackErrorMessage,
  loginCodeRequestErrorMessage,
  loginCodeVerifyErrorMessage,
  loginErrorMessage,
  newPasswordErrorMessage,
  signUpProblem,
} from './account-errors.js';

/**
 * @typedef {object} SignInResult
 * @property {any} [user] quem entrou
 * @property {boolean} [sent] o código foi para o e-mail
 * @property {boolean} [unconfirmed] a conta existe, mas o e-mail nunca foi confirmado
 * @property {{ field: string, message: string }} [problem]
 */

const problem = (field, message) => ({ problem: { field, message } });

async function ask(request) {
  try {
    return await request();
  } catch (error) {
    return { data: null, error };
  }
}

/** @returns {Promise<SignInResult>} */
export async function signInWithPassword(client, { email, password, remember }) {
  setRememberSession(remember);
  const { data, error } = await ask(() => client.auth.signInWithPassword({ email, password }));
  if (error?.code === 'email_not_confirmed') return { unconfirmed: true };
  return error || !data?.user ? problem('password', loginErrorMessage(error)) : { user: data.user };
}

/** Manda o código de 6 números. Serve para entrar, para confirmar o e-mail e para trocar a senha.
 * @returns {Promise<SignInResult>} */
export async function requestCode(client, { email, remember }) {
  setRememberSession(remember);
  const { error } = await ask(() => client.auth.signInWithOtp({ email, options: { shouldCreateUser: false } }));
  return error ? problem('email', loginCodeRequestErrorMessage(error)) : { sent: true };
}

/** @returns {Promise<SignInResult>} */
export async function signInWithCode(client, { email, code, isNew = false }) {
  const type = isNew ? 'signup' : 'email';
  const { data, error } = await ask(() => client.auth.verifyOtp({ email, token: code, type }));
  if (error || !data?.user) return problem('code', loginCodeVerifyErrorMessage(error));
  if (isNew) await recordCurrentConsent(client);
  return { user: data.user };
}

/** Sem `user`, a conta foi criada e falta o código que confirma o e-mail. @returns {Promise<SignInResult>} */
export async function signUp(client, { email, password, remember }) {
  setRememberSession(remember);
  const { data, error } = await ask(() =>
    client.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: isNativeApp() ? NATIVE_AUTH_REDIRECT_URL : getOAuthRedirectUrl(window.location.origin),
        data: { age_confirmed: true, ...createLegalConsentMetadata() },
      },
    }),
  );
  // Para não contar a ninguém quem tem conta, o servidor devolve uma pessoa sem identidade quando o e-mail já existe.
  if (error || !data?.user?.identities?.length) return { problem: signUpProblem(error) };
  if (!data.session) return { sent: true };
  await recordCurrentConsent(client);
  return { user: data.user };
}

/** @returns {Promise<SignInResult>} */
export async function resendSignUpCode(client, { email }) {
  const { error } = await ask(() => client.auth.resend({ type: 'signup', email }));
  return error ? problem('email', loginCodeRequestErrorMessage(error)) : { sent: true };
}

/** @returns {Promise<SignInResult>} */
export async function saveNewPassword(client, password) {
  const { data, error } = await ask(() => client.auth.updateUser({ password }));
  return error || !data?.user ? problem('password', newPasswordErrorMessage(error)) : { user: data.user };
}

/** Encerra a sessão neste aparelho, ou em todos. Devolve o erro, ou nulo quando deu certo. */
export async function signOut(client, { everywhere = false } = {}) {
  const { error } = await ask(() => client.auth.signOut({ scope: everywhere ? 'global' : 'local' }));
  return error;
}

/** O botão da Apple só existe no app do iPhone, que usa a janela do próprio sistema. */
export const providers = () => (platformName() === 'ios' ? ['google', 'apple'] : ['google']);

/**
 * Entrar com Google ou Apple. No site a página sai para o Google e volta já com a sessão; nesse caso, e quando a
 * pessoa desiste, não há o que mostrar.
 * @returns {Promise<SignInResult>}
 */
export async function signInWithProvider(client, { provider, remember }) {
  setRememberSession(remember);
  const { error } = await ask(async () => {
    if (provider === 'apple') {
      const { signInWithApple } = await import('./apple-sign-in.js');
      if (await signInWithApple(client)) window.location.reload();
      return {};
    }
    if (isNativeApp()) {
      const { startNativeOAuth } = await import('./native-auth.js');
      await startNativeOAuth(client, provider);
      return {};
    }
    const options = {
      redirectTo: getOAuthRedirectUrl(window.location.origin),
      queryParams: { prompt: 'select_account' },
    };
    return client.auth.signInWithOAuth({ provider, options });
  });
  return error ? problem('', loginErrorMessage(error)) : {};
}

/** Volta do Google ou de um link do e-mail. Tira os avisos do endereço e devolve o que dizer. */
export function readCallback(location) {
  const url = new URL(location.href);
  const message = authCallbackErrorMessage(location);
  const hasCode = url.searchParams.has('code');
  for (const name of ['error', 'error_code', 'error_description']) url.searchParams.delete(name);
  if (message) window.history.replaceState(null, '', `${url.pathname}${url.search}`);
  return { isCallback: hasCode || Boolean(message), message };
}
