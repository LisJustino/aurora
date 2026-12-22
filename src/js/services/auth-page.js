import { downloadFile } from '../utils/download.js';
import { accountPathForMode, accountModeFromLocation, isPublicLandingLocation } from '../core/router.js';
import { createAccountForm } from './account-form.js';
import { exportAccountSnapshotJson } from './account-client.js';
import { hasCurrentCycleDataConsent } from './cycle-consent.js';
import { isPasswordRecoveryCallback } from './account-errors.js';
import { isNativeApp } from '../utils/platform.js';

function navigateToAccountMode(mode, { replace = false } = {}) {
  const path = accountPathForMode(mode);
  if (!path) return;
  const url = new URL(location.href);
  const target = new URL(path, url.origin);
  url.pathname = target.pathname;
  url.searchParams.delete('etapa');
  target.searchParams.forEach((value, key) => url.searchParams.set(key, value));
  url.hash = '';
  const destination = `${url.pathname}${url.search}`;
  if (`${location.pathname}${location.search}` === destination) return;
  history[replace ? 'replaceState' : 'pushState'](null, '', destination);
}

export async function showAuthPage(
  ctx,
  mode,
  email = '',
  notice = '',
  signupProfile = null,
  noticeTone = '',
  authUser = null,
) {
  const { root, client, allowPublicReturn, onFormReady, authStylesReady } = ctx;
  await authStylesReady;
  const copy = {
    login: [
      'Que bom te ver',
      'Entre para continuar de onde parou.',
      [
        { prompt: 'Ainda não tem uma conta?', label: 'Criar conta', target: 'signup' },
        { label: 'Esqueci minha senha', target: 'recovery' },
        { label: 'Entrar com código por e-mail', target: 'code-request' },
      ],
    ],
    'code-request': [
      'Entrar com código',
      'Enviaremos um código de 6 números para o seu e-mail. Você entra sem digitar a senha.',
      [
        { prompt: 'Ainda não tem uma conta?', label: 'Criar conta', target: 'signup' },
        { label: 'Entrar com senha', target: 'login' },
      ],
    ],
    'code-verify': [
      'Digite o código',
      'São 6 números. Use o código mais recente que chegou no seu e-mail.',
      [
        { label: 'Reenviar código', target: 'code-resend' },
        { label: 'Usar outro e-mail', target: 'code-request' },
      ],
    ],
    'signup-profile': [
      'Criar conta',
      'Leva menos de um minuto.',
      [{ prompt: 'Já tem uma conta?', label: 'Entrar', target: 'login' }],
    ],
    'signup-access': [
      'Crie seu acesso',
      'Leva menos de um minuto.',
      [{ prompt: 'Já tem uma conta?', label: 'Entrar', target: 'login' }],
    ],
    'oauth-profile': [
      'Complete seu perfil',
      'Para criar sua conta, informe seus dados e aceite os documentos.',
      [{ label: 'Cancelar e sair', target: 'oauth-profile-cancel' }],
    ],
    recovery: [
      'Recuperar acesso',
      'Enviaremos instruções para redefinir sua senha ao e-mail informado.',
      [{ label: 'Voltar para entrar', target: 'login' }],
    ],
    'update-password': [
      'Atualizar senha',
      'Escolha uma senha forte e exclusiva para sua conta. A redefinição não altera a senha do cofre antigo; para importar dados cifrados, use a senha original do cofre.',
      [{ label: 'Solicitar outro link', target: 'recovery' }],
    ],
    'legal-consent': [
      'Termos atualizados',
      'Para continuar usando o Aurora, leia e aceite a versão atualizada dos documentos. Se preferir recusar, você poderá revisar as etapas para confirmar a exclusão permanente da conta.',
      [],
    ],
    'delete-account': [
      'Confirmar exclusão da conta',
      'Você recusou os documentos. A conta e todos os dados associados serão excluídos permanentemente. Digite APAGAR abaixo para confirmar; essa ação não pode ser desfeita.',
      [{ label: 'Voltar e aceitar os termos', target: 'legal-consent' }],
    ],
  }[mode];
  if (accountPathForMode(mode)) {
    navigateToAccountMode(mode, {
      replace: mode === 'update-password' && isPasswordRecoveryCallback(location),
    });
  }
  const publicAuthMode = [
    'login',
    'code-request',
    'code-verify',
    'signup-profile',
    'signup-access',
    'recovery',
    'update-password',
  ].includes(mode);
  const links = [...copy[2]];
  if (allowPublicReturn && publicAuthMode) {
    links.push({ label: 'Voltar ao início', target: 'landing' });
  }
  onFormReady?.();
  const { form, message, submit } = createAccountForm(root, {
    title: copy[0],
    description: copy[1],
    mode,
    email,
    signupProfile,
    links,
    // Os apps não voltam para a página de apresentação, mas usam o mesmo visual do site.
    includePublicHeader: publicAuthMode && (allowPublicReturn || isNativeApp()),
    noticeTone,
  });
  message.textContent = notice;
  const readSignupProfile = () => {
    if (mode !== 'signup-profile' && mode !== 'oauth-profile') return null;
    return {
      name: form.elements.name.value.trim(),
      preferredName: form.elements.preferredName?.value.trim() || form.elements.name.value.trim().split(/\s+/)[0],
      ageConfirmed: form.elements.ageConfirmed.checked,
      sex: form.elements.sex?.value || '',
      menstrua: form.elements.menstrua?.value || '',
      ...(mode === 'signup-profile'
        ? { tracking: Array.from(form.querySelectorAll('input[name="tracking"]:checked'), (input) => input.value) }
        : {}),
    };
  };
  const result = await new Promise((resolve) => {
    const finish = (value) => {
      window.removeEventListener('popstate', onPopState);
      resolve(value);
    };
    const onPopState = () => {
      const nextMode = accountModeFromLocation(location);
      if (nextMode) {
        finish({
          nextMode,
          email: form.elements.email?.value.trim() || email,
          signupProfile: readSignupProfile(),
        });
      } else if (allowPublicReturn && isPublicLandingLocation(location)) {
        finish({ nextMode: 'landing' });
      }
    };
    window.addEventListener('popstate', onPopState);
    form.addEventListener(
      'submit',
      (event) => {
        event.preventDefault();
        const profile = readSignupProfile();
        finish({
          email: form.elements.email?.value.trim() || email,
          password: form.elements.password?.value || '',
          code: form.elements.code?.value.replace(/\D/g, '') || '',
          confirmPassword: form.elements.confirmPassword?.value || '',
          rememberSession: form.elements.rememberSession?.checked === true,
          signupProfile: profile,
          termsAccepted: form.elements.termsAccepted?.checked === true,
          deleteConfirmation: mode === 'delete-account' ? form.elements.deleteConfirmation.value : '',
          submit,
          message,
        });
      },
      { once: true },
    );
    root.querySelector('[data-account-refuse-terms]')?.addEventListener(
      'click',
      () => {
        finish({ nextMode: 'delete-account' });
      },
      { once: true },
    );
    root.querySelector('[data-account-export-before-delete]')?.addEventListener('click', async (event) => {
      const button = event.currentTarget;
      if (!(button instanceof HTMLButtonElement) || button.disabled) return;
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      message.dataset.tone = '';
      message.setAttribute('role', 'status');
      message.setAttribute('aria-live', 'polite');
      message.textContent = 'Preparando cópia dos seus dados…';
      try {
        const snapshot = await exportAccountSnapshotJson(client, {
          includeCycle: hasCurrentCycleDataConsent(authUser),
        });
        const stamp = new Date().toISOString().slice(0, 10);
        const saved = await downloadFile(
          `aurora-dados-conta-${stamp}.json`,
          JSON.stringify(snapshot, null, 2),
          'application/json;charset=utf-8',
        );
        if (!saved) {
          message.textContent = 'A cópia ainda não foi salva.';
          return;
        }
        message.dataset.tone = 'success';
        message.textContent = 'Cópia dos seus dados baixada em JSON. Guarde o arquivo em local seguro.';
      } catch (exportError) {
        console.error('Aurora: não foi possível exportar os dados antes da exclusão.', exportError);
        message.dataset.tone = '';
        message.setAttribute('role', 'alert');
        message.setAttribute('aria-live', 'assertive');
        message.textContent =
          exportError instanceof Error
            ? exportError.message
            : 'Não foi possível baixar a cópia dos seus dados agora. Confira sua conexão e tente novamente.';
      } finally {
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    });
    root.querySelectorAll('button[data-account-mode], a[data-account-mode]').forEach((control) => {
      control.addEventListener(
        'click',
        () => {
          const nextMode = control.dataset.accountMode;
          if (accountPathForMode(nextMode)) navigateToAccountMode(nextMode);
          finish({
            nextMode,
            email: form.elements.email?.value.trim() || email,
            signupProfile: readSignupProfile(),
          });
        },
        { once: true },
      );
    });
    form.querySelectorAll('button[data-oauth-provider]').forEach((control) => {
      control.addEventListener(
        'click',
        () =>
          finish({
            oauthProvider: control.dataset.oauthProvider,
            rememberSession: form.elements.rememberSession?.checked === true,
            submit,
            message,
            providerButtons: Array.from(form.querySelectorAll('button[data-oauth-provider]')),
          }),
        { once: true },
      );
    });
  });
  return result;
}
