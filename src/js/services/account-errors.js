// @ts-check
// O que dizer quando o acesso falha: curto, sem código de erro e com o próximo passo.

export const OFFLINE_MESSAGE = 'Sem internet. Tente de novo quando voltar.';
const TOO_MANY_TRIES = 'Muitas tentativas seguidas. Espere alguns minutos.';
const ENDED_SESSION = [
  'session_not_found',
  'session_expired',
  'refresh_token_not_found',
  'refresh_token_already_used',
  'user_not_found',
  'bad_jwt',
];

const codeOf = (error) => String(error?.code || '').toLowerCase();

export const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** O pedido nem chegou ao servidor. Servidor fora do ar vem com o número do erro (502 a 504). */
export const isConnectionError = (error) =>
  isOffline() || (error?.name === 'AuthRetryableFetchError' && !error.status) || error instanceof TypeError;

/** A sessão guardada não vale mais: só resta entrar de novo. */
export const isRejectedAccountSession = (error) =>
  [401, 403].includes(error?.status) ||
  error?.name === 'AuthSessionMissingError' ||
  ENDED_SESSION.includes(codeOf(error));

/** O servidor não diz se errou o e-mail ou a senha, de propósito. */
export function loginErrorMessage(error) {
  if (isConnectionError(error)) return OFFLINE_MESSAGE;
  if (error?.status === 429) return TOO_MANY_TRIES;
  if (codeOf(error) === 'invalid_credentials')
    return 'E-mail ou senha não conferem. Tente de novo ou entre com código.';
  return 'Não deu para entrar agora. Tente de novo em instantes.';
}

export function loginCodeRequestErrorMessage(error) {
  const code = codeOf(error);
  if (isConnectionError(error)) return OFFLINE_MESSAGE;
  if (error?.status === 429 || code.startsWith('over_'))
    return 'Acabamos de mandar um código. Espere um minuto para pedir outro.';
  if (['otp_disabled', 'signup_disabled', 'user_not_found'].includes(code))
    return 'Não achamos uma conta com esse e-mail.';
  if (['email_address_invalid', 'validation_failed'].includes(code)) return 'Confira o e-mail. Ex.: nome@exemplo.com';
  return 'Não deu para mandar o código agora. Tente de novo em instantes.';
}

export function loginCodeVerifyErrorMessage(error) {
  if (isConnectionError(error)) return OFFLINE_MESSAGE;
  if (error?.status === 429) return TOO_MANY_TRIES;
  return 'Esse código não vale mais ou está errado. Confira os números ou peça outro.';
}

/** Sem erro, o e-mail já tem conta. @returns {{ field: string, message: string }} */
export function signUpProblem(error) {
  const code = codeOf(error);
  if (!error || ['email_exists', 'user_already_exists'].includes(code))
    return { field: 'email', message: 'Esse e-mail já tem conta. Toque em Entrar.' };
  if (code === 'weak_password') return { field: 'password', message: newPasswordErrorMessage(error) };
  if (isConnectionError(error)) return { field: '', message: OFFLINE_MESSAGE };
  if (error.status === 429 || code.startsWith('over_')) return { field: '', message: TOO_MANY_TRIES };
  if (['email_address_invalid', 'validation_failed'].includes(code))
    return { field: 'email', message: 'Confira o e-mail. Ex.: nome@exemplo.com' };
  return { field: '', message: 'Não deu para criar a conta agora. Tente de novo em instantes.' };
}

export function newPasswordErrorMessage(error) {
  const code = codeOf(error);
  if (isConnectionError(error)) return OFFLINE_MESSAGE;
  if (code === 'same_password') return 'Essa já é a sua senha. Escolha outra.';
  if (code === 'weak_password') {
    const reasons = error.reasons || [];
    if (reasons.includes('pwned')) return 'Essa senha já vazou em outro site. Escolha outra.';
    if (reasons.includes('characters')) return 'Misture letra maiúscula, minúscula, número e símbolo.';
    return 'Essa senha é fraca. Escolha uma mais longa.';
  }
  if (isRejectedAccountSession(error)) return 'O tempo para trocar a senha acabou. Volte e peça outro código.';
  return 'Não deu para salvar a senha agora. Tente de novo em instantes.';
}

/** Volta do Google, da Apple ou de um link do e-mail com erro no endereço. Vazio quando não houve erro. */
export function authCallbackErrorMessage(locationLike) {
  const params = new URLSearchParams(locationLike?.search || '');
  if (!params.get('error') && !params.get('error_code')) return '';
  if (params.get('error_code') === 'otp_expired')
    return 'Esse link não vale mais. Entre com código para receber outro.';
  return 'Não deu para concluir a entrada. Tente de novo.';
}

/** Link de trocar a senha mandado pelo app antigo ou pelo painel do Supabase. */
export function isPasswordRecoveryCallback(locationLike) {
  const typeOf = (text) => new URLSearchParams(text).get('type');
  return [locationLike?.search, locationLike?.hash?.replace(/^#/, '')].some(
    (text) => typeOf(text || '') === 'recovery',
  );
}
