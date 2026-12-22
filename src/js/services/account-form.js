import { landingHeader } from '../features/landing/view.js';
import { renderPublicHeader } from '../features/appearance/public-controls.js';
import { renderFooterContent, renderLegalDialog } from '../features/footer/view.js';
import { iconSvg } from '../utils/icons.js';
import { brandArcSvg } from '../utils/brand-mark.js';
import { clockLabel, greetingForHour, skyArtSvg, skyForHour, sunriseArtSvg } from '../utils/sky.js';
import { initializeLegalDialogEvents } from '../features/footer/legal-dialog.js';
import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
  LEGACY_PASSWORD_MIN_LENGTH,
  PASSWORD_REQUIREMENTS,
  validatePassword,
} from './password-policy.js';
import {
  bindPasswordRules,
  create,
  createField,
  createFormGroup,
  setAccountFieldError,
} from './account-form-fields.js';
import { MINIMUM_ACCOUNT_AGE } from './account-consent.js';
import { PROFILE_SEX_OPTIONS } from '../features/profile/model.js';
import { landing } from '../features/landing/links.js';
import { ACCOUNT_DELETE_WORD, isAccountDeleteWord } from '../constants/account-deletion.js';
import { isNativeApp, platformName } from '../utils/platform.js';

// Só no app do iPhone: a App Store pede uma opção como esta ao lado do Google.
function appleButton() {
  const button = create('button', 'btn account-oauth-button account-google-button');
  button.type = 'button';
  button.dataset.oauthProvider = 'apple';
  button.innerHTML =
    '<svg class="account-google-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg><span>Continuar com a Apple</span>';
  return button;
}

function passwordMissingReason(value) {
  if (!value) return 'Falta a senha.';
  if (value.length < PASSWORD_MIN_LENGTH) {
    const missing = PASSWORD_MIN_LENGTH - value.length;
    return `A senha precisa ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres. ${
      missing === 1 ? 'Falta 1 caractere.' : `Faltam ${missing} caracteres.`
    }`;
  }
  if (value.length > PASSWORD_MAX_LENGTH) return `A senha pode ter no máximo ${PASSWORD_MAX_LENGTH} caracteres.`;
  const { criteria } = validatePassword(value);
  const missing = PASSWORD_REQUIREMENTS.find(([key]) => !criteria[key]);
  return missing ? `Falta na senha: ${missing[1]}.` : '';
}

const SUCCESS_ART = `<svg class="account-success-svg" viewBox="0 0 120 96" role="presentation" focusable="false">
    <circle class="ok-halo" cx="60" cy="50" r="38"/>
    <circle class="ok-disc" cx="60" cy="50" r="28"/>
    <path class="ok-check" d="M46 51l10 10 19-21"/>
  </svg>`;

function accountIntroCopy(mode, hour) {
  const copies = {
    login: {
      heading: `${greetingForHour(hour)} <em>Que bom te ver.</em>`,
      description: 'Entre para continuar de onde parou. Suas tarefas, hábitos e contas estão te esperando.',
    },
    'signup-profile': {
      heading: 'Seu dia, <em>do seu jeito.</em>',
      description: 'Leva menos de um minuto, e o sol sobe junto. Grátis, sem cartão e sem anúncios.',
    },
    'signup-access': {
      heading: 'Falta pouco. <em>Só o acesso.</em>',
      description: 'Só mais estes detalhes e o seu dia começa no Aurora.',
    },
    recovery: {
      heading: 'Acontece. <em>A gente ajuda.</em>',
      description: 'Informe seu e-mail e enviaremos um link para você criar uma nova senha.',
    },
    'code-request': {
      heading: `${greetingForHour(hour)} <em>Sem senha hoje.</em>`,
      description: 'Receba um código no seu e-mail e entre direto na sua conta.',
    },
    'code-verify': {
      heading: 'Confira seu e-mail. <em>O código chega já.</em>',
      description: 'Digite os 6 números que enviamos. Se não aparecer, olhe também no spam.',
    },
    'update-password': {
      heading: 'Quase lá. <em>Uma senha nova.</em>',
      description: 'Crie uma nova senha e volte para a sua rotina.',
    },
  };
  return (
    copies[mode] || {
      heading: 'Mais clareza <em>para o que importa.</em>',
      description: 'Planeje seus dias, acompanhe hábitos e cuide das suas finanças em um só lugar.',
    }
  );
}

// Entrar e criar conta abrem com o sol nascendo, a qualquer hora do dia.
const SUNRISE_MODES = new Set(['login', 'code-request', 'code-verify', 'signup-profile', 'signup-access']);

function createAccountIntro(mode = '', now = new Date()) {
  const hour = now.getHours();
  const sunrise = SUNRISE_MODES.has(mode);
  const sky = sunrise ? 'dawn' : skyForHour(hour);
  const intro = create('aside', 'account-intro');
  intro.dataset.sky = sky;
  const protoCopy = [
    'login',
    'signup-profile',
    'signup-access',
    'code-request',
    'code-verify',
    'recovery',
    'update-password',
  ].includes(mode);
  if (protoCopy) {
    const back = create('a', 'au-back', '← Voltar para a página inicial');
    back.href = landing;
    back.dataset.publicAction = 'landing';
    // Os apps não têm página inicial.
    back.hidden = isNativeApp();
    const brand = create('p', 'account-intro-brand');
    brand.innerHTML = `${brandArcSvg()}<span>aurora</span>`;
    const heading = create('h2', 'account-intro-title');
    heading.innerHTML = 'Sua manhã começa com <em>clareza</em>, não com pressa.';
    const description = create(
      'p',
      'account-intro-description',
      'Planejamento, finanças, hábitos e ciclo no mesmo lugar calmo em marrom e rosa.',
    );
    const sunNote = create('div', 'account-intro-note');
    sunNote.innerHTML = `${iconSvg('sun', 26)}<span>Seus dados ficam protegidos e sincronizados entre celular e computador.</span>`;
    intro.append(back, brand, heading, description, sunNote);
    return intro;
  }
  const copy = accountIntroCopy(mode, hour);
  const clock = create('p', 'account-intro-clock', sunrise ? 'um dia novo começa aqui' : clockLabel(now));
  clock.setAttribute('aria-hidden', 'true');
  const heading = create('h2', 'account-intro-title');
  heading.innerHTML = copy.heading;
  const description = create('p', 'account-intro-description', copy.description);
  const art = create('div', 'account-intro-art');
  art.setAttribute('aria-hidden', 'true');
  if (sunrise) {
    art.classList.add('is-sunrise');
    art.innerHTML = sunriseArtSvg(`account-${mode}`);
  } else {
    art.innerHTML = skyArtSvg(sky, 'account');
  }
  intro.append(clock, heading, description, art);
  const sunNote = create('div', 'account-intro-note');
  sunNote.innerHTML = `${iconSvg('sun', 26)}<span>Seus dados ficam protegidos e sincronizados entre celular e computador.</span>`;
  intro.append(sunNote);
  return intro;
}

// Campo do código com seis casas: o campo de verdade fica por cima das casas, invisível,
// para o iPhone ainda oferecer o código que chegou no e-mail.
function createCodeField(form, submitRef) {
  const codeInput = createField(form, 'Código de 6 números', 'code', 'text', 'one-time-code', '', '');
  codeInput.inputMode = 'numeric';
  codeInput.pattern = '[0-9]{6}';
  codeInput.minLength = 6;
  codeInput.maxLength = 6;
  codeInput.classList.add('account-code-input');
  codeInput.setAttribute('autocapitalize', 'off');
  codeInput.spellcheck = false;
  const control = codeInput.parentElement;
  control.classList.add('account-code-control');
  const slots = create('span', 'account-code-slots');
  slots.setAttribute('aria-hidden', 'true');
  const cells = Array.from({ length: 6 }, () => create('span', 'account-code-slot'));
  slots.append(...cells);
  control.prepend(slots);
  const paint = () => {
    const digits = codeInput.value;
    const active = document.activeElement === codeInput ? Math.min(digits.length, 5) : -1;
    cells.forEach((cell, index) => {
      cell.textContent = digits[index] || '';
      cell.classList.toggle('is-filled', Boolean(digits[index]));
      cell.classList.toggle('is-active', index === active);
    });
  };
  codeInput.addEventListener('input', () => {
    const digits = codeInput.value.replace(/\D/g, '').slice(0, 6);
    if (digits !== codeInput.value) codeInput.value = digits;
    paint();
    // Com os 6 números, entra sozinho (inclusive quando o código é colado ou sugerido).
    if (digits.length === 6) {
      setTimeout(() => {
        const submit = submitRef.current;
        if (codeInput.value.length === 6 && submit && !submit.disabled && form.isConnected) form.requestSubmit(submit);
      }, 0);
    }
  });
  codeInput.addEventListener('focus', paint);
  codeInput.addEventListener('blur', paint);
  paint();
  return codeInput;
}

function createAccountPageLayout() {
  const layout = create('div', 'account-page');
  const page = create('main', 'account-gate');
  page.id = 'account-main';
  page.tabIndex = -1;
  const skip = create('a', 'skip', 'Pular para o conteúdo principal');
  skip.href = '#account-main';
  skip.addEventListener('click', (event) => {
    event.preventDefault();
    page.focus({ preventScroll: true });
    page.scrollIntoView({ block: 'start' });
  });
  const footer = document.createElement('footer');
  footer.className = 'app-footer site-footer account-gate-footer';
  footer.innerHTML = renderFooterContent({ accountError: true, includeFaq: false, includeLegalDialog: false });
  // O painel dos documentos fica fora do rodapé, que é escondido nas telas de conta.
  const legalDialog = document.createElement('template');
  legalDialog.innerHTML = renderLegalDialog().trim();
  layout.append(skip, page, footer, legalDialog.content);
  return { layout, page };
}

function appendLegalConsent(form, { updatedDocuments = false } = {}) {
  const accepted = create('input');
  accepted.type = 'checkbox';
  accepted.name = 'termsAccepted';
  accepted.required = true;
  const consent = create('label', 'account-terms-consent');
  const labelTermsLink = create('a', 'account-terms-doclink', 'Termos de Uso');
  labelTermsLink.href = '/terms.html';
  labelTermsLink.dataset.legalDocument = 'terms';
  const labelPrivacyLink = create('a', 'account-terms-doclink', 'Política de Privacidade');
  labelPrivacyLink.href = '/privacy.html';
  labelPrivacyLink.dataset.legalDocument = 'privacy';
  const labelSpan = create('span', 'account-terms-label');
  labelSpan.append(
    document.createTextNode('Li e aceito os '),
    labelTermsLink,
    document.createTextNode(' e a '),
    labelPrivacyLink,
    document.createTextNode('.'),
  );
  consent.append(accepted, labelSpan);

  // Os documentos abrem num painel por cima do formulário (ver legal-dialog.js),
  // sem sair da tela e sem perder o que já foi preenchido.
  const termsLink = create('a', '', 'Termos de Uso');
  termsLink.href = '/terms.html';
  termsLink.dataset.legalDocument = 'terms';
  const privacyLink = create('a', '', 'Política de Privacidade');
  privacyLink.href = '/privacy.html';
  privacyLink.dataset.legalDocument = 'privacy';
  const group = create('div', 'account-terms-group');
  if (updatedDocuments) {
    group.classList.add('account-terms-group-updated');
    const documents = create('div', 'account-legal-documents');
    termsLink.className = 'account-legal-document';
    termsLink.replaceChildren(
      create('span', 'account-legal-document-title', 'Termos de Uso'),
      create('span', 'account-legal-document-description', 'Regras para usar o Aurora'),
    );
    privacyLink.className = 'account-legal-document';
    privacyLink.replaceChildren(
      create('span', 'account-legal-document-title', 'Política de Privacidade'),
      create('span', 'account-legal-document-description', 'Como seus dados são tratados'),
    );
    documents.append(termsLink, privacyLink);
    group.append(documents, consent);
  } else {
    const links = create('p', 'account-terms-copy');
    links.append(
      document.createTextNode('Leia os '),
      termsLink,
      document.createTextNode(' e a '),
      privacyLink,
      document.createTextNode(' antes de aceitar.'),
    );
    group.append(consent, links);
  }
  const readState = { terms: false, privacy: false };
  accepted.disabled = true;
  const hint = create('span', 'account-terms-hint', 'Abra os dois documentos e leia até o fim para aceitar.');
  const refreshGate = () => {
    const done = readState.terms && readState.privacy;
    accepted.disabled = !done;
    hint.textContent = done
      ? 'Você leu os dois documentos. Obrigada!'
      : readState.terms || readState.privacy
        ? `Falta ler: ${!readState.terms ? 'Termos de Uso' : 'Política de Privacidade'}.`
        : 'Abra os dois documentos e leia até o fim para aceitar.';
  };
  consent.addEventListener('click', (event) => {
    if (!accepted.disabled) return;
    event.preventDefault();
    (!readState.terms ? termsLink : privacyLink).click();
  });
  let currentDoc = '';
  const dialogContent = () => document.querySelector('dialog[data-legal-modal] [data-legal-dialog-content]');
  const checkRead = () => {
    const content = dialogContent();
    if (content && currentDoc && content.scrollTop + content.clientHeight >= content.scrollHeight - 4) {
      readState[currentDoc] = true;
      refreshGate();
    }
  };
  const track = (key, link) => {
    link.addEventListener('click', () => {
      currentDoc = key;
      window.setTimeout(() => {
        const content = dialogContent();
        if (content && !content.dataset.gateBound) {
          content.dataset.gateBound = '1';
          content.addEventListener('scroll', checkRead, { passive: true });
        }
        checkRead();
      }, 80);
    });
  };
  track('terms', termsLink);
  track('privacy', privacyLink);
  for (const [labelLink, canonical] of [
    [labelTermsLink, termsLink],
    [labelPrivacyLink, privacyLink],
  ]) {
    labelLink.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      canonical.click();
    });
  }
  group.append(hint);
  refreshGate();
  form.append(group);
  return accepted;
}

export function createAccountForm(
  root,
  { title, description, mode, email, signupProfile, links = [], includePublicHeader = false, noticeTone = '' },
) {
  root.replaceChildren();
  document.title = `${title} | aurora`;
  initializeLegalDialogEvents();
  const { layout, page } = createAccountPageLayout();
  layout.dataset.sky = SUNRISE_MODES.has(mode) ? 'dawn' : skyForHour(new Date().getHours());
  page.dataset.accountMode = mode;
  const activeStage = { 'signup-profile': 1, 'signup-access': 2 }[mode];
  const profileMode = mode === 'signup-profile' || mode === 'oauth-profile';
  const singleSignup = mode === 'signup-profile' || mode === 'signup-access';
  if (activeStage) page.dataset.accountStage = String(activeStage);
  const submitRef = { current: null };
  if (includePublicHeader) {
    const header = document.createElement('template');
    header.innerHTML = landingHeader({ withNav: false });
    const publicHeader = header.content.firstElementChild;
    page.classList.add('is-public-account');
    if (publicHeader) {
      publicHeader.classList.add('account-site-header', 'account-public-header');
      layout.insertBefore(publicHeader, page);
    }
  }
  if (mode !== 'legal-consent') page.append(createAccountIntro(mode));
  const card = create('section', 'account-card');
  card.setAttribute('aria-labelledby', 'account-title');
  const brand = create('p', 'account-brand');
  brand.innerHTML = `${brandArcSvg()}<span>aurora</span>`;
  const heading = create('h1', 'type-editorial-title', title);
  heading.id = 'account-title';
  heading.tabIndex = -1;
  const detail = create('p', 'account-description', description);
  // No celular a saudação do céu vira uma linha pequena acima do título, como a data nas telas do app.
  const kicker =
    includePublicHeader && (SUNRISE_MODES.has(mode) || mode === 'recovery' || mode === 'update-password')
      ? create('p', 'account-kicker', accountIntroCopy(mode, new Date().getHours()).heading.replace(/<\/?em>/g, ''))
      : null;
  const legalEyebrow = mode === 'legal-consent' ? create('p', 'account-legal-eyebrow', 'Documentos atualizados') : null;
  const form = create('form', 'account-form');
  form.dataset.accountMode = mode;
  form.noValidate = false;
  if (legalEyebrow) card.append(brand, legalEyebrow, heading, detail);
  else card.append(brand, ...(kicker ? [kicker] : []), heading, detail);

  let ageStatus = null;
  if (profileMode || singleSignup) {
    const nameInput = createField(
      form,
      mode === 'signup-profile' ? 'Como quer ser chamada?' : 'Nome',
      'name',
      'text',
      'name',
      signupProfile?.name || '',
    );
    nameInput.maxLength = 50;
    if (mode === 'oauth-profile') {
      const preferredNameInput = createField(
        form,
        'Nome de preferência (opcional)',
        'preferredName',
        'text',
        'nickname',
        signupProfile?.preferredName || signupProfile?.name?.trim().split(/\s+/)[0] || '',
      );
      preferredNameInput.maxLength = 50;
      preferredNameInput.required = false;
      let preferredNameEdited = Boolean(signupProfile?.preferredName);
      preferredNameInput.addEventListener('input', () => {
        preferredNameEdited = true;
      });
      nameInput.addEventListener('input', () => {
        if (!preferredNameEdited) {
          preferredNameInput.value = nameInput.value.trim().split(/\s+/)[0].slice(0, 50);
        }
      });
    }
    const ageConfirmation = create('label', 'account-age-confirmation');
    const ageConfirmed = create('input');
    ageConfirmed.type = 'checkbox';
    ageConfirmed.name = 'ageConfirmed';
    ageConfirmed.required = true;
    ageConfirmed.checked = signupProfile?.ageConfirmed === true;
    ageConfirmation.append(
      ageConfirmed,
      create('span', '', `Confirmo que tenho pelo menos ${MINIMUM_ACCOUNT_AGE} anos.`),
    );
    form.append(ageConfirmation);
    ageStatus = create('p', 'account-age-status');
    ageStatus.id = 'account-age-status';
    ageStatus.setAttribute('role', 'status');
    ageStatus.setAttribute('aria-live', 'polite');
    ageStatus.hidden = true;
    form.append(ageStatus);
    const createSelectField = (labelText, name, options, helpText = '') => {
      const wrapper = create('div', 'account-field');
      const label = create('label', '', labelText);
      const select = create('select', 'field');
      select.name = name;
      select.id = `account-${name}`;
      label.htmlFor = select.id;
      options.forEach(([value, optionLabel]) => {
        const opt = create('option', '', optionLabel);
        opt.value = value;
        select.append(opt);
      });
      select.value = signupProfile?.[name] || '';
      const control = create('div', 'account-input-control');
      control.append(select);
      wrapper.append(label, control);
      if (helpText) wrapper.append(create('small', 'account-field-help', helpText));
      form.append(wrapper);
      return wrapper;
    };
    createSelectField('Identidade de gênero', 'sex', [
      ['', 'Selecione sua identidade de gênero'],
      ...PROFILE_SEX_OPTIONS,
    ]).querySelector('select').required = singleSignup;
    createSelectField(
      'Você menstrua?',
      'menstrua',
      [
        ['', 'Selecione'],
        ['sim', 'Sim'],
        ['nao', 'Não'],
        ['prefiro', 'Prefiro não dizer'],
      ],
      'É isto que decide se o Ciclo aparece para você — incluindo homens trans e pessoas não-binárias que menstruam.',
    ).querySelector('select').required = singleSignup;
  }
  if (mode === 'login' || singleSignup || mode === 'recovery' || mode === 'code-request') {
    createField(
      form,
      'E-mail',
      'email',
      'email',
      'email',
      email,
      mode === 'signup-access'
        ? 'Vamos enviar um código para confirmar este e-mail. Confira o endereço: um erro pode impedir a recuperação da senha.'
        : '',
    );
  }
  if (mode === 'code-verify') createCodeField(form, submitRef);
  if (singleSignup) {
    const securityGroup = createFormGroup('account-form-group account-password-group', 'acesso seguro');
    form.append(securityGroup);
    createField(form, 'Senha', 'password', 'password', 'new-password', '', '', securityGroup);
    form.elements.password.minLength = PASSWORD_MIN_LENGTH;
    form.elements.password.maxLength = PASSWORD_MAX_LENGTH;
    createField(form, 'Confirmar senha', 'confirmPassword', 'password', 'new-password', '', '', securityGroup);
    form.elements.confirmPassword.minLength = PASSWORD_MIN_LENGTH;
    form.elements.confirmPassword.maxLength = PASSWORD_MAX_LENGTH;
    bindPasswordRules(form.elements.password, form.elements.confirmPassword);
    appendLegalConsent(form);
  }
  if (mode === 'legal-consent' || mode === 'oauth-profile') {
    appendLegalConsent(form, { updatedDocuments: mode === 'legal-consent' });
  }
  if (mode === 'delete-account') {
    form.append(
      create(
        'p',
        'account-delete-warning',
        'A exclusão é permanente: sua conta e os dados associados serão apagados e não poderão ser recuperados. Os arquivos de backup que você baixou não são apagados pelo Aurora.',
      ),
    );
    const exportBeforeDelete = create('button', 'btn back sm', 'Baixar cópia dos meus dados (JSON)');
    exportBeforeDelete.type = 'button';
    exportBeforeDelete.dataset.accountExportBeforeDelete = '';
    form.append(exportBeforeDelete);
    const confirmation = createField(
      form,
      `Digite ${ACCOUNT_DELETE_WORD} para confirmar`,
      'deleteConfirmation',
      'text',
      'off',
      '',
      'Esta confirmação final é necessária para apagar a conta e os dados.',
    );
    confirmation.maxLength = 12;
    confirmation.autocapitalize = 'characters';
    confirmation.spellcheck = false;
  }
  if (mode === 'login' || mode === 'code-request') {
    if (mode === 'login') {
      createField(form, 'Senha', 'password', 'password', 'current-password', '', '');
      form.elements.password.minLength = LEGACY_PASSWORD_MIN_LENGTH;
    }
    const rememberSession = create('input');
    rememberSession.type = 'checkbox';
    rememberSession.name = 'rememberSession';
    rememberSession.checked = true;
    const rememberSessionLabel = create('label', 'account-remember-session');
    const rememberSessionCopy = create('span', '', 'Manter conectado neste dispositivo');
    rememberSessionLabel.append(rememberSession, rememberSessionCopy);
    form.append(rememberSessionLabel);
  }
  if (mode === 'update-password') {
    createField(form, 'Nova senha', 'password', 'password', 'new-password');
    form.elements.password.minLength = PASSWORD_MIN_LENGTH;
    form.elements.password.maxLength = PASSWORD_MAX_LENGTH;
    createField(form, 'Confirmar nova senha', 'confirmPassword', 'password', 'new-password');
    form.elements.confirmPassword.minLength = PASSWORD_MIN_LENGTH;
    form.elements.confirmPassword.maxLength = PASSWORD_MAX_LENGTH;
    bindPasswordRules(form.elements.password, form.elements.confirmPassword);
  }

  const message = create('p', 'account-message');
  message.setAttribute('role', 'alert');
  message.setAttribute('aria-live', 'assertive');
  if (noticeTone) {
    message.dataset.tone = noticeTone;
    message.setAttribute('role', 'status');
    message.setAttribute('aria-live', 'polite');
  }
  const actions = create('div', 'account-actions');
  const submit = create(
    'button',
    `btn primary${mode === 'delete-account' ? ' danger' : ''}`,
    mode === 'login' || mode === 'code-verify'
      ? 'Entrar no Aurora'
      : mode === 'code-request'
        ? 'Enviar código'
        : singleSignup
          ? 'Começar no Aurora'
          : mode === 'legal-consent' || mode === 'oauth-profile'
            ? 'Aceitar e continuar'
            : mode === 'delete-account'
              ? 'Apagar minha conta e meus dados'
              : mode === 'recovery'
                ? 'Enviar instruções'
                : mode === 'update-password'
                  ? 'Atualizar senha'
                  : 'Confirmar',
  );
  submit.type = 'submit';
  submitRef.current = submit;
  actions.append(submit);
  // Diz por que o botão está desativado, para a pessoa não ficar sem saber o que falta.
  const submitReason = create('p', 'account-submit-reason');
  submitReason.id = `account-${mode}-submit-reason`;
  submitReason.setAttribute('role', 'status');
  submitReason.setAttribute('aria-live', 'polite');
  submitReason.hidden = true;
  actions.append(submitReason);
  let formWasTouched = false;
  const showSubmitReason = (reason) => {
    const text = submit.disabled && formWasTouched ? reason || '' : '';
    submitReason.textContent = text;
    submitReason.hidden = !text;
    if (text) submit.setAttribute('aria-describedby', submitReason.id);
    else submit.removeAttribute('aria-describedby');
  };
  if (mode === 'legal-consent') {
    const refuse = create('button', 'btn ghost account-refuse-terms', 'Recusar e encerrar conta');
    refuse.type = 'button';
    refuse.dataset.accountRefuseTerms = '';
    actions.append(refuse);
  }
  form.append(message, actions);
  if (includePublicHeader && (mode === 'recovery' || mode === 'login')) {
    const hero = create('div', 'account-success-hero');
    hero.hidden = true;
    hero.setAttribute('aria-hidden', 'true');
    const syncHero = () => {
      const isSuccess = message.dataset.tone === 'success' && message.textContent.trim() !== '';
      hero.hidden = !isSuccess;
      if (!isSuccess) return;
      hero.innerHTML = `${SUCCESS_ART}<strong>${mode === 'recovery' ? 'Link enviado' : 'Senha atualizada'}</strong>`;
    };
    new MutationObserver(syncHero).observe(message, {
      attributes: true,
      attributeFilter: ['data-tone'],
      childList: true,
      characterData: true,
      subtree: true,
    });
    form.prepend(hero);
    syncHero();
  }
  if (mode === 'login' || mode === 'signup-profile') {
    const providers = create('fieldset', 'account-oauth');
    providers.append(create('legend', '', mode === 'login' ? 'ou' : 'ou, mais rápido'));
    const googleButton = create('button', 'btn account-oauth-button account-google-button');
    googleButton.type = 'button';
    googleButton.dataset.oauthProvider = 'google';
    const googleIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    googleIcon.classList.add('account-google-icon');
    googleIcon.setAttribute('viewBox', '0 0 24 24');
    googleIcon.setAttribute('aria-hidden', 'true');
    googleIcon.innerHTML =
      '<path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.75 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.43.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.78.43 3.46 1.18 4.94l3.66-2.84z"/><path fill="#EA4335" d="M12 5.37c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.03 14.97 1 12 1a11 11 0 0 0-9.82 6.06L5.84 9.9C6.71 7.3 9.14 5.37 12 5.37z"/>';
    const googleLabel = create('span', '', mode === 'login' ? 'Entrar com Google' : 'Criar conta com Google');
    googleButton.append(googleIcon, googleLabel);
    googleButton.setAttribute('aria-label', googleLabel.textContent);
    if (platformName() === 'ios') providers.append(appleButton());
    providers.append(googleButton);
    if (mode === 'login') {
      // Entrar com código fica junto do Google, como outro jeito de entrar, e não escondido no fim da tela.
      const codeButton = create('button', 'btn account-oauth-button account-code-button');
      codeButton.type = 'button';
      codeButton.dataset.accountMode = 'code-request';
      const codeIcon = document.createElement('span');
      codeIcon.className = 'account-code-icon';
      codeIcon.setAttribute('aria-hidden', 'true');
      codeIcon.innerHTML = iconSvg('inbox', 20);
      codeButton.append(codeIcon, create('span', '', 'Entrar com código por e-mail'));
      providers.append(codeButton);
    }
    if (mode === 'signup-profile') {
      providers.append(
        create(
          'p',
          'account-oauth-note',
          platformName() === 'ios'
            ? 'Sua conta Apple ou Google pode criar uma conta Aurora ou acessar uma já vinculada.'
            : 'Sua conta Google pode criar uma conta Aurora ou acessar uma já vinculada.',
        ),
      );
      providers.classList.add('account-oauth-signup');
      form.append(providers);
    } else {
      form.append(providers);
    }
  }
  if (singleSignup) {
    // Ordem do protótipo: nome, e-mail, gênero, menstrua, idade, senha e termos.
    const emailField = form.elements.email?.closest('.account-field');
    const sexField = form.elements.sex?.closest('.account-field');
    const ageField = form.querySelector('.account-age-confirmation');
    const ageStatusEl = document.getElementById('account-age-status');
    const passwordGroup = form.querySelector('.account-password-group');
    if (emailField && sexField) form.insertBefore(emailField, sexField);
    if (ageField && passwordGroup) form.insertBefore(ageField, passwordGroup);
    if (ageStatusEl && passwordGroup) form.insertBefore(ageStatusEl, passwordGroup);
  }
  if (mode === 'login' || mode === 'signup-profile') {
    card.classList.add('has-auth-seg');
    const seg = create('div', 'account-auth-seg');
    seg.setAttribute('role', 'tablist');
    seg.setAttribute('aria-label', 'Entrar ou criar conta');
    const segButton = (label, target, active) => {
      const btn = create('button', active ? 'is-active' : '', label);
      btn.type = 'button';
      btn.dataset.accountMode = target;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(active));
      return btn;
    };
    seg.append(
      segButton('Entrar', 'login', mode === 'login'),
      segButton('Criar conta', 'signup-profile', mode !== 'login'),
    );
    heading.before(seg);
  }
  card.append(form);

  if (singleSignup) {
    const emailInput = form.elements.email;
    const password = form.elements.password;
    const confirmPassword = form.elements.confirmPassword;
    let emailWasBlurred = false;
    emailInput.addEventListener('focus', () => {
      emailWasBlurred = false;
      setAccountFieldError(emailInput, '');
    });
    const updateSignupValidity = () => {
      const passwordValidation = validatePassword(password.value);
      const confirmationMatches = confirmPassword.value.length > 0 && confirmPassword.value === password.value;
      confirmPassword.setCustomValidity(
        confirmPassword.value && !confirmationMatches ? 'As senhas não coincidem.' : '',
      );
      const emailIsValid = emailInput.validity.valid;
      setAccountFieldError(
        emailInput,
        emailInput.value && !emailIsValid && emailWasBlurred ? 'Digite um e-mail válido.' : '',
      );
      setAccountFieldError(
        confirmPassword,
        confirmPassword.value && !confirmationMatches ? 'As senhas não coincidem.' : '',
      );
      const profileValid =
        form.elements.name.value.trim() &&
        form.elements.ageConfirmed.checked &&
        form.elements.sex.value &&
        form.elements.menstrua.value;
      submit.disabled = !(
        profileValid &&
        emailIsValid &&
        passwordValidation.valid &&
        confirmationMatches &&
        form.elements.termsAccepted.checked
      );
      showSubmitReason(
        !form.elements.name.value.trim()
          ? 'Falta o seu nome.'
          : !form.elements.ageConfirmed.checked
            ? `Confirme que você tem pelo menos ${MINIMUM_ACCOUNT_AGE} anos.`
            : !form.elements.sex.value
              ? 'Escolha sua identidade de gênero.'
              : !form.elements.menstrua.value
                ? 'Informe se você menstrua.'
                : !emailInput.value.trim()
                  ? 'Falta o e-mail.'
                  : !emailIsValid
                    ? 'O e-mail não parece válido. Confira o endereço.'
                    : passwordMissingReason(password.value) ||
                      (!confirmPassword.value
                        ? 'Falta confirmar a senha.'
                        : !confirmationMatches
                          ? 'As senhas não coincidem.'
                          : !form.elements.termsAccepted.checked
                            ? 'Falta aceitar os Termos de Uso e a Política de Privacidade.'
                            : ''),
      );
    };
    emailInput.addEventListener('blur', () => {
      emailWasBlurred = true;
      updateSignupValidity();
    });
    const touchSignup = () => {
      formWasTouched = true;
      // O aviso era da tentativa anterior: depois de mexer, vale o que o botão diz que falta.
      message.textContent = '';
      updateSignupValidity();
    };
    form.addEventListener('input', touchSignup);
    form.addEventListener('change', touchSignup);
    updateSignupValidity();
  } else if (mode === 'update-password') {
    const password = form.elements.password;
    const confirmPassword = form.elements.confirmPassword;
    const updatePasswordValidity = () => {
      const passwordsMatch = confirmPassword.value.length > 0 && confirmPassword.value === password.value;
      confirmPassword.setCustomValidity(confirmPassword.value && !passwordsMatch ? 'As senhas não coincidem.' : '');
      setAccountFieldError(confirmPassword, confirmPassword.value && !passwordsMatch ? 'As senhas não coincidem.' : '');
      submit.disabled = !validatePassword(password.value).valid || !passwordsMatch;
      showSubmitReason(
        passwordMissingReason(password.value) ||
          (!confirmPassword.value ? 'Falta confirmar a senha.' : !passwordsMatch ? 'As senhas não coincidem.' : ''),
      );
    };
    const touchPassword = () => {
      formWasTouched = true;
      updatePasswordValidity();
    };
    form.addEventListener('input', touchPassword);
    form.addEventListener('change', touchPassword);
    updatePasswordValidity();
  } else if (profileMode) {
    let ageConfirmationTouched = Boolean(form.elements.ageConfirmed.checked);
    const updateProfileValidity = () => {
      const ageConfirmed = form.elements.ageConfirmed.checked;
      ageStatus.hidden = ageConfirmed || !ageConfirmationTouched;
      ageStatus.textContent =
        ageConfirmed || !ageConfirmationTouched
          ? ''
          : `É necessário confirmar que você tem pelo menos ${MINIMUM_ACCOUNT_AGE} anos.`;
      ageStatus.dataset.state = ageConfirmed ? 'eligible' : ageConfirmationTouched ? 'invalid' : 'pristine';
      submit.disabled = !(
        form.elements.name.value.trim() &&
        ageConfirmed &&
        (mode !== 'oauth-profile' || form.elements.termsAccepted.checked)
      );
    };
    form.addEventListener('input', updateProfileValidity);
    form.addEventListener('change', (event) => {
      if (event.target === form.elements.ageConfirmed) ageConfirmationTouched = true;
      updateProfileValidity();
    });
    updateProfileValidity();
  } else if (mode === 'legal-consent') {
    const updateConsentValidity = () => {
      submit.disabled = !form.elements.termsAccepted.checked;
    };
    form.addEventListener('change', updateConsentValidity);
    updateConsentValidity();
  } else if (mode === 'delete-account') {
    const confirmation = form.elements.deleteConfirmation;
    const updateDeleteValidity = () => {
      submit.disabled = !isAccountDeleteWord(confirmation.value);
    };
    form.addEventListener('input', updateDeleteValidity);
    form.addEventListener('change', updateDeleteValidity);
    updateDeleteValidity();
  } else if (form.querySelector('input[required]')) {
    const updateFormValidity = () => {
      submit.disabled = Array.from(form.elements).some((field) => field.willValidate && !field.validity.valid);
    };
    form.addEventListener('input', updateFormValidity);
    form.addEventListener('change', updateFormValidity);
    updateFormValidity();
  }

  if (links.length) {
    const accountLinks = create('div', 'account-links');
    links.forEach(({ label, target, prompt }) => {
      if (target === 'code-request' && form.querySelector('.account-code-button')) return;
      const isAccountSwitch = target === 'login' || target === 'signup';
      const isLandingReturn = target === 'landing';
      const link = create(
        'button',
        `btn ${isAccountSwitch ? 'back account-link-switch' : isLandingReturn ? 'account-link-return' : 'ghost'} account-link`,
        label,
      );
      link.type = 'button';
      link.dataset.accountMode = target;
      if (prompt && isAccountSwitch) {
        const switchAction = create('div', 'account-switch');
        switchAction.append(create('p', 'account-switch-prompt', prompt), link);
        accountLinks.append(switchAction);
      } else {
        accountLinks.append(link);
      }
    });
    card.append(accountLinks);
    const forgot = accountLinks.querySelector('[data-account-mode="recovery"]');
    const remember = form.querySelector('.account-remember-session');
    if (mode === 'login' && includePublicHeader && forgot && remember) {
      const row = create('div', 'account-login-row');
      forgot.classList.add('account-forgot-link');
      remember.before(row);
      row.append(remember, forgot);
    }
  }
  page.append(card);
  root.append(layout);
  heading.focus({ preventScroll: true });
  return { form, message, submit };
}

export function showConfigurationError(
  root,
  message,
  title = 'A conta ainda não está configurada',
  includePublicHeader = false,
  configGuide = false,
) {
  root.replaceChildren();
  const { layout, page } = createAccountPageLayout();
  if (includePublicHeader) {
    const header = document.createElement('template');
    header.innerHTML = renderPublicHeader();
    page.append(header.content.firstElementChild);
  }
  page.append(createAccountIntro());
  const card = create('section', 'account-card');
  card.setAttribute('aria-labelledby', 'account-title');
  const brand = create('p', 'account-brand');
  brand.innerHTML = `${brandArcSvg()}<span>aurora</span>`;
  const heading = create('h1', 'type-editorial-title', title);
  heading.id = 'account-title';
  heading.tabIndex = -1;
  const detail = create('p', 'account-description', message);
  detail.setAttribute('role', 'alert');
  const security = create(
    'p',
    'account-security-note',
    'Por segurança, seus dados aparecem somente depois que você entra na conta.',
  );
  const showConfigGuide = configGuide && import.meta.env?.DEV === true;
  const retry = create('button', 'btn primary', showConfigGuide ? 'Recarregar após configurar' : 'Tentar novamente');
  retry.type = 'button';
  retry.addEventListener('click', () => location.reload());
  const actions = create('div', 'account-actions');
  actions.append(retry);
  if (showConfigGuide) {
    const guide = create('div', 'account-config-guide');
    const intro = create(
      'p',
      '',
      'No VS Code, na pasta raiz do Aurora, crie o arquivo .env.local. Você pode copiar o .env.example e preencher os dois valores do projeto de teste local:',
    );
    const example = create(
      'pre',
      'account-config-code',
      'VITE_SUPABASE_LOCAL_URL=https://SEU-PROJETO-DE-TESTE.supabase.co\nVITE_SUPABASE_LOCAL_ANON_KEY=SUA_CHAVE_PUBLICA_ANON_OU_PUBLISHABLE',
    );
    const source = create(
      'p',
      '',
      'Busque a Project URL e a chave publicável (anon) em Supabase → Project Settings → API / API Keys.',
    );
    const restart = create(
      'p',
      '',
      'Depois salve, pare o servidor Vite com Ctrl+C, execute npm run dev novamente e recarregue esta página.',
    );
    const warning = create(
      'p',
      'account-config-warning',
      'Use somente a chave pública anon/publishable. Nunca use service_role/secret e não envie esses valores pelo chat.',
    );
    const separation = create(
      'p',
      'account-config-warning',
      'Desenvolvimento e produção devem usar projetos Supabase diferentes. Contas e e-mails são independentes entre projetos.',
    );
    guide.append(intro, example, source, restart, warning, separation);
    card.append(brand, heading, detail, guide, security, actions);
  } else {
    card.append(brand, heading, detail, security, actions);
  }
  page.append(card);
  root.append(layout);
  heading.focus({ preventScroll: true });
}
