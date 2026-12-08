import { hasSupabaseConfig } from '../data/supabase-client.js';
import { authCallbackErrorMessage, isPasswordRecoveryCallback, isRejectedAccountSession } from './account-errors.js';
import { showConfigurationError } from './account-form.js';
import { getAccountClient, signOutLocal } from './account-client.js';
import { requireCurrentLegalConsent } from './auth-gates.js';
import { updatePasswordFlow, runCredentialFlow } from './auth-flows.js';
import { readCurrentSession, reusablePrefetch } from './auth-session.js';

// Orquestrador curto: valida a sessao salva (se houver), roda o fluxo de
// recuperacao quando o link pede, e senao abre as telas de login/cadastro.
// As pecas vivem em auth-session.js (leitura/prefetch), auth-flows.js
// (login, cadastro, OAuth, recovery, update-password), auth-gates.js
// (perfil social, consentimento legal, exclusao apos recusa) e
// auth-page.js (renderizacao e navegacao das telas de acesso).
export async function requireAccount(
  root,
  initialMode = 'login',
  {
    allowPublicReturn = false,
    onPublicReturn,
    onAccountDeleted,
    onFormReady,
    initialNotice = '',
    initialNoticeTone = '',
    authStylesReady = Promise.resolve(),
  } = {},
) {
  const callbackErrorMessage = authCallbackErrorMessage(location);
  if (callbackErrorMessage) {
    const callbackUrl = new URL(location.href);
    callbackUrl.searchParams.delete('error');
    callbackUrl.searchParams.delete('error_code');
    callbackUrl.searchParams.delete('error_description');
    history.replaceState(null, '', `${callbackUrl.pathname}${callbackUrl.search}${callbackUrl.hash}`);
  }
  const passwordRecoveryRequested = isPasswordRecoveryCallback(location) || initialMode === 'update-password';
  if (!hasSupabaseConfig()) {
    const isDevelopment = import.meta.env?.DEV === true;
    showConfigurationError(
      root,
      isDevelopment
        ? 'O ambiente de desenvolvimento não encontrou as configurações necessárias para acessar a conta.'
        : 'O acesso à conta está temporariamente indisponível. Tente novamente mais tarde.',
      isDevelopment ? 'Configuração necessária' : 'Acesso indisponível',
      false,
      isDevelopment,
    );
    return null;
  }

  let client;
  try {
    client = await getAccountClient();
  } catch (error) {
    console.error('Aurora: o cliente de contas não pôde ser inicializado.', error);
    showConfigurationError(
      root,
      'Não foi possível carregar o serviço seguro de contas. Verifique a conexão e tente novamente.',
      'A conta ainda não está configurada',
      allowPublicReturn,
    );
    return null;
  }

  const ctx = {
    root,
    client,
    allowPublicReturn,
    onPublicReturn,
    onAccountDeleted,
    onFormReady,
    authStylesReady,
    requireAccountAgain: ({
      allowPublicReturn: nextAllow,
      onPublicReturn: nextReturn,
      onAccountDeleted: nextDeleted,
      initialNotice: notice,
      initialNoticeTone: tone,
    }) =>
      requireAccount(root, 'login', {
        allowPublicReturn: nextAllow,
        onPublicReturn: nextReturn,
        onAccountDeleted: nextDeleted,
        initialNotice: notice,
        initialNoticeTone: tone,
      }),
  };

  try {
    const currentSession = await readCurrentSession(client, { passwordRecoveryRequested });
    if (currentSession) {
      if (passwordRecoveryRequested) return updatePasswordFlow(ctx);
      const currentUser = await requireCurrentLegalConsent(ctx, currentSession.user);
      if (!currentUser) return null;
      const prefetchedAccountLoad = reusablePrefetch(currentSession, currentUser);
      return {
        client,
        user: currentUser,
        ...(prefetchedAccountLoad ? { prefetchedAccountLoad } : {}),
      };
    }
    return runCredentialFlow(ctx, {
      initialMode,
      callbackErrorMessage,
      initialNotice,
      initialNoticeTone,
      passwordRecoveryRequested,
    });
  } catch (error) {
    let sessionCleared = false;
    if (isRejectedAccountSession(error)) {
      try {
        const signOutError = await signOutLocal(client);
        if (signOutError) throw signOutError;
        sessionCleared = true;
      } catch (signOutError) {
        console.error('Aurora: não foi possível limpar uma sessão recusada pelo serviço de contas.', signOutError);
      }
    }
    const message = isRejectedAccountSession(error)
      ? sessionCleared
        ? 'Sua sessão expirou. Entre novamente para continuar.'
        : 'Não foi possível validar ou encerrar sua sessão. Confira a conexão e tente novamente; a sessão salva foi mantida.'
      : 'Não foi possível verificar sua sessão. Confira a conexão e tente novamente; a sessão salva foi mantida.';
    showConfigurationError(root, message, 'Não foi possível acessar a conta');
    return null;
  }
}
