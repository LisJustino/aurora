import { setRememberSession } from '../data/supabase-client.js';
import { isNativeApp } from '../utils/platform.js';
import { NATIVE_AUTH_REDIRECT_URL } from '../utils/native-auth-callback.js';
import { validatePassword, PASSWORD_REQUIREMENTS_MESSAGE, PASSWORD_REJECTED_MESSAGE } from './password-policy.js';
import {
  genericAuthError,
  isExistingAccountSignup,
  loginErrorMessage,
  passwordRecoveryErrorMessage,
  signupErrorMessage,
} from './account-errors.js';
import { setSubmitPending } from './account-form-fields.js';
import { MINIMUM_ACCOUNT_AGE, createLegalConsentMetadata, getOAuthRedirectUrl } from './account-consent.js';
import { hasCurrentCycleDataConsent } from './cycle-consent.js';
import { signOutLocal } from './account-client.js';
import { showAuthPage } from './auth-page.js';
import { recordCurrentLegalConsentAudit, requireCurrentLegalConsent } from './auth-gates.js';
import { prefetchAccountLoad } from './auth-session.js';
export async function updatePasswordFlow(ctx) {
  const { client, allowPublicReturn, onPublicReturn, onAccountDeleted } = ctx;
  for (;;) {
    const result = await showAuthPage(ctx, 'update-password');
    if (result.nextMode) continue;
    if (!validatePassword(result.password).valid) {
      result.message.textContent = PASSWORD_REQUIREMENTS_MESSAGE;
      continue;
    }
    if (result.password !== result.confirmPassword) {
      result.message.textContent = 'As senhas não coincidem.';
      continue;
    }
    setSubmitPending(result.submit, true);
    const { error: updateError } = await client.auth.updateUser({ password: result.password });
    if (updateError) {
      setSubmitPending(result.submit, false);
      result.message.textContent =
        updateError.code === 'weak_password' ? PASSWORD_REJECTED_MESSAGE : genericAuthError();
      continue;
    }
    const callbackUrl = new URL(location.href);
    ['type', 'code', 'error', 'error_code', 'error_description'].forEach((key) => {
      callbackUrl.searchParams.delete(key);
    });
    history.replaceState(null, '', `${callbackUrl.pathname}${callbackUrl.search}`);
    const signOutError = await signOutLocal(client);
    if (signOutError) {
      throw new Error(
        'Sua senha foi atualizada, mas não foi possível encerrar a sessão. Atualize a página e entre com a nova senha.',
      );
    }
    return ctx.requireAccountAgain({
      allowPublicReturn,
      onPublicReturn,
      onAccountDeleted,
      initialNotice: 'Senha atualizada. Entre usando sua nova senha.',
      initialNoticeTone: 'success',
    });
  }
}

export async function runCredentialFlow(
  ctx,
  { initialMode, callbackErrorMessage, initialNotice, initialNoticeTone, passwordRecoveryRequested },
) {
  const { client, allowPublicReturn, onPublicReturn } = ctx;
  let mode =
    initialMode === 'signup'
      ? 'signup-profile'
      : ['signup-profile', 'signup-access', 'recovery', 'update-password'].includes(initialMode)
        ? initialMode
        : 'login';
  let email = '';
  let message = callbackErrorMessage || initialNotice;
  if (!callbackErrorMessage && mode === 'update-password' && !passwordRecoveryRequested) {
    message = 'Para definir uma nova senha, solicite um link de recuperação pelo seu e-mail.';
  }
  let messageTone = callbackErrorMessage ? '' : initialNoticeTone;
  let profileDraft = null;
  for (;;) {
    let authenticatedUser = null;
    const result = await showAuthPage(ctx, mode, email, message, profileDraft, messageTone);
    if (result.nextMode) {
      if (result.nextMode === 'landing' && allowPublicReturn) {
        onPublicReturn?.();
        return null;
      }
      email = result.email || email;
      profileDraft = result.signupProfile || profileDraft;
      mode = result.nextMode === 'signup' ? 'signup-profile' : result.nextMode;
      message = '';
      messageTone = '';
      continue;
    }
    email = result.email || email;
    if (result.oauthProvider) {
      if (result.oauthProvider !== 'google') {
        throw new Error('Provedor de acesso não permitido.');
      }
      setRememberSession(result.rememberSession);
      setSubmitPending(result.submit, true);
      result.providerButtons.forEach((button) => {
        button.disabled = true;
      });
      let oauthError;
      try {
        if (isNativeApp()) {
          const { startNativeOAuth } = await import('./native-auth.js');
          await startNativeOAuth(client, result.oauthProvider);
        } else {
          const oauthResult = await client.auth.signInWithOAuth({
            provider: result.oauthProvider,
            options: {
              redirectTo: getOAuthRedirectUrl(location.origin),
              queryParams: { prompt: 'select_account' },
            },
          });
          oauthError = oauthResult.error;
        }
      } catch (error) {
        oauthError = error;
      }
      if (oauthError) {
        console.error(`Aurora: não foi possível iniciar o acesso por ${result.oauthProvider}.`, oauthError);
        setSubmitPending(result.submit, false);
        result.providerButtons.forEach((button) => {
          button.disabled = false;
        });
        message = 'Não foi possível iniciar o acesso agora. Confira sua conexão e tente novamente em instantes.';
        continue;
      }
      return null;
    }
    if (mode === 'recovery') {
      setSubmitPending(result.submit, true);
      const { error: recoveryError } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: isNativeApp() ? NATIVE_AUTH_REDIRECT_URL : `${location.origin}${location.pathname}`,
      });
      message = recoveryError
        ? passwordRecoveryErrorMessage(recoveryError)
        : 'Se houver uma conta vinculada a esse e-mail, você receberá instruções para redefinir a senha. Confira também o spam e aguarde alguns minutos.';
      messageTone = recoveryError ? '' : 'success';
      result.message.textContent = message;
      result.message.dataset.tone = messageTone;
      result.message.setAttribute('role', recoveryError ? 'alert' : 'status');
      result.message.setAttribute('aria-live', recoveryError ? 'assertive' : 'polite');
      setSubmitPending(result.submit, false);
      continue;
    }
    if (mode === 'update-password') {
      message = 'Este link não está mais ativo. Solicite novas instruções para redefinir sua senha.';
      mode = 'recovery';
      continue;
    }
    if (mode === 'signup-profile') {
      if (!result.signupProfile || !result.signupProfile.name || !result.signupProfile.ageConfirmed) {
        message = `Preencha seus dados e confirme que você tem pelo menos ${MINIMUM_ACCOUNT_AGE} anos para criar uma conta.`;
        continue;
      }
      profileDraft = result.signupProfile;
      mode = 'signup-access';
      message = '';
      continue;
    }
    if (mode === 'signup-access') {
      if (!profileDraft || !profileDraft.ageConfirmed) {
        mode = 'signup-profile';
        message = 'Confirme seus dados e a idade mínima para continuar o cadastro.';
        continue;
      }
      if (!result.termsAccepted) {
        message = 'Leia e aceite os Termos de Uso e a Política de Privacidade para criar uma conta.';
        continue;
      }
      if (!validatePassword(result.password).valid) {
        message = PASSWORD_REQUIREMENTS_MESSAGE;
        continue;
      }
      setSubmitPending(result.submit, true);
      const { data, error: signupError } = await client.auth.signUp({
        email,
        password: result.password,
        options: {
          emailRedirectTo: `${location.origin}${location.pathname}`,
          data: {
            name: profileDraft.name.slice(0, 50),
            preferred_name: profileDraft.preferredName.slice(0, 50),
            age_confirmed: true,
            ...createLegalConsentMetadata(),
          },
        },
      });
      if (signupError) {
        setSubmitPending(result.submit, false);
        message = signupErrorMessage(signupError, data);
        continue;
      }
      if (!data.session || !data.user) {
        if (isExistingAccountSignup(null, data)) {
          setSubmitPending(result.submit, false);
          message = signupErrorMessage(null, data);
          continue;
        }
        const signOutError = await signOutLocal(client);
        if (signOutError) throw new Error(genericAuthError());
        setSubmitPending(result.submit, false);
        if (import.meta.env?.DEV) {
          console.info(
            'Aurora (dev): signup sem sessão indica confirmação de e-mail ativa no Supabase; a tentativa pode ter criado uma conta pendente.',
          );
        }
        message =
          'Não foi possível concluir o cadastro agora. Tente novamente em instantes; se o problema continuar, entre em contato com o suporte.';
        continue;
      }
      authenticatedUser = data.user;
      await recordCurrentLegalConsentAudit(client);
    } else {
      setSubmitPending(result.submit, true);
      if (mode === 'login') setRememberSession(result.rememberSession);
      const { data, error: loginError } = await client.auth.signInWithPassword({
        email,
        password: result.password,
      });
      if (loginError || !data.user) {
        setSubmitPending(result.submit, false);
        if (loginError?.code === 'email_not_confirmed') {
          if (import.meta.env?.DEV) {
            console.info(
              'Aurora (dev): conta com e-mail não confirmado (criada enquanto a confirmação estava ativa no Supabase).',
            );
          }
          message =
            'Esta conta ainda não foi confirmada. Confira seu e-mail para concluir a confirmação e tente entrar novamente.';
          messageTone = '';
          continue;
        }
        message = loginErrorMessage(loginError);
        messageTone = '';
        continue;
      }
      authenticatedUser = data.user;
    }

    const {
      data: { user },
      error: userError,
    } = authenticatedUser ? { data: { user: authenticatedUser }, error: null } : await client.auth.getUser();
    if (userError || !user) {
      message = genericAuthError();
      continue;
    }
    const currentUser = await requireCurrentLegalConsent(ctx, user);
    if (!currentUser) return null;
    const prefetchedAccountLoad = prefetchAccountLoad(client, hasCurrentCycleDataConsent(currentUser));
    return {
      client,
      user: currentUser,
      ...(prefetchedAccountLoad ? { prefetchedAccountLoad } : {}),
    };
  }
}
