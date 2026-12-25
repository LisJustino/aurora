import {
  checkCode,
  checkEmail,
  checkNewPassword,
  checkPassword,
  missingConsent,
  passwordHint,
  readCode,
} from '../features/account/access.js';
import { isOffline, OFFLINE_MESSAGE } from '../services/account-errors.js';
import {
  providers,
  requestCode,
  saveNewPassword,
  signInWithCode,
  signInWithPassword,
  signInWithProvider,
  signUp,
  resendSignUpCode,
} from '../services/sign-in.js';
import { icon } from '../ui/icons.js';
import { $ } from '../utils/dom.js';
import { isHere, onHistory } from './navigation.js';
import { codeScreen, enterScreen, newPasswordScreen, signUpScreen } from './screens/sign-in.js';
import { openLegalLinks } from './sheets/legal.js';
import { openReadingSheet } from './sheets/reading.js';
import { hideToast, showToast } from './toast.js';

const TITLES = { enter: 'Entrar', 'sign-up': 'Criar conta', code: 'Código', 'new-password': 'Senha nova' };

/** O endereço diz qual é a tela. Recarregar ou voltar cai no mesmo lugar. */
function viewOf({ pathname, search }) {
  if (pathname === '/nova-senha') return 'new-password';
  if (new URLSearchParams(search).has('codigo')) return 'code';
  return isNew({ pathname }) ? 'sign-up' : 'enter';
}
/** O código que chega depois de criar a conta confirma o e-mail. */
const isNew = ({ pathname }) => pathname === '/criar-conta';
const changesPassword = ({ pathname }) => pathname === '/esqueci-senha';

/** Mostra o erro embaixo do formulário e leva o foco para o campo. */
export function showProblem(form, { field, message }) {
  $('#form-error', form).textContent = message;
  for (const input of form.elements) input.removeAttribute('aria-invalid');
  const input = field && form.elements[field];
  if (!input) return;
  input.setAttribute('aria-invalid', 'true');
  input.focus();
}

/** Enquanto espera a resposta, o botão diz o que está acontecendo e não aceita outro toque. */
export async function whileBusy(form, text, work) {
  const button = $('.btn-primary', form);
  const label = button.textContent;
  form.setAttribute('aria-busy', 'true');
  button.textContent = text;
  try {
    return await work();
  } finally {
    form.removeAttribute('aria-busy');
    button.textContent = label;
  }
}

/**
 * Entrar com senha, código, Google ou Apple, e criar uma senha nova.
 * @param {HTMLElement} root
 * @param {{ getClient: () => Promise<any>, onSignedIn: (user: any) => void, user?: any, message?: string,
 *   testing?: boolean }} options `user` é quem já entrou e só vai trocar a senha
 */
export function openSignIn(root, { getClient, onSignedIn, user = null, message = '', testing = false }) {
  const controller = new AbortController();
  const { signal } = controller;
  const answers = { email: user?.email || '', remember: true };
  openLegalLinks(root, signal);

  const form = () => $('form', root);
  const isBusy = () => form().hasAttribute('aria-busy');

  /** Guarda o e-mail e a escolha de manter conectado, que valem para as outras telas de entrada. */
  function keepAnswers() {
    const { email, remember } = form().elements;
    if (email) answers.email = email.value.trim();
    if (remember) answers.remember = remember.checked;
  }

  function draw(view = viewOf(window.location)) {
    const screens = {
      enter: () => enterScreen({ ...answers, providers: providers(), testing }),
      'sign-up': () => signUpScreen({ ...answers, providers: providers(), testing }),
      code: () =>
        codeScreen({
          email: answers.email,
          changesPassword: changesPassword(window.location),
          isNew: isNew(window.location),
        }),
      'new-password': () => newPasswordScreen(answers),
    };
    root.innerHTML = screens[view]().s;
    document.title = `${TITLES[view]} | aurora`;
    window.scrollTo(0, 0);
  }

  function go(path, { replace = false, focus = 'h1' } = {}) {
    window.history[replace ? 'replaceState' : 'pushState'](null, '', path);
    draw();
    $(focus, root)?.focus({ preventScroll: true });
  }

  function finish(account) {
    controller.abort();
    hideToast();
    onSignedIn(account);
  }

  /** Lê o que foi preenchido, confere e só então fala com o servidor. */
  async function send({ check, text, request, onDone }) {
    if (isBusy()) return;
    keepAnswers();
    const current = form();
    const problem = isOffline() ? { field: '', message: OFFLINE_MESSAGE } : check?.();
    if (problem) return showProblem(current, problem);
    showProblem(current, { field: '', message: '' });
    const result = await whileBusy(current, text, async () => request(await getClient())).catch((error) => {
      console.error('aurora: a entrada falhou.', error);
      return { problem: { field: '', message: 'Não deu para falar com o servidor. Tente de novo em instantes.' } };
    });
    // A pessoa pode ter voltado enquanto esperava.
    if (signal.aborted || form() !== current) return;
    if (result.problem) return showProblem(current, result.problem);
    onDone(result);
  }

  function askCode(path, emptyMessage) {
    return send({
      check: () => (answers.email ? checkEmail(answers.email) : checkEmail('', emptyMessage)),
      text: 'Mandando o código…',
      request: (client) => requestCode(client, answers),
      onDone: () => go(path, { focus: '#code' }),
    });
  }

  const submits = {
    enter: ({ password }) =>
      send({
        check: () => checkPassword({ email: answers.email, password }),
        text: 'Entrando…',
        request: (client) => signInWithPassword(client, { ...answers, password }),
        onDone(result) {
          if (!result.unconfirmed) return finish(result.user);
          return askCode('/entrar?codigo');
        },
      }),
    'sign-up': ({ password, age, terms }) =>
      send({
        check: () => checkEmail(answers.email) || checkNewPassword(password) || missingConsent({ age, terms }),
        text: 'Criando a conta…',
        request: (client) => signUp(client, { ...answers, password }),
        onDone: (result) => (result.user ? finish(result.user) : go('/criar-conta?codigo', { focus: '#code' })),
      }),
    code: ({ code }) =>
      send({
        check: () => checkEmail(answers.email) || checkCode(code),
        text: 'Conferindo…',
        request: (client) => signInWithCode(client, { email: answers.email, code, isNew: isNew(window.location) }),
        onDone(result) {
          if (!changesPassword(window.location)) return finish(result.user);
          return go('/nova-senha', { replace: true, focus: '#password' });
        },
      }),
    'new-password': ({ password }) =>
      send({
        check: () => checkNewPassword(password),
        text: 'Salvando…',
        request: (client) => saveNewPassword(client, password),
        onDone: (result) => finish(result.user),
      }),
  };

  const actions = {
    'new-password': () => askCode('/esqueci-senha?codigo', 'Escreva o seu e-mail para trocar a senha.'),
    'enter-with-code': () => askCode('/entrar?codigo', 'Escreva o seu e-mail para receber o código.'),
    resend: () =>
      send({
        check: () => checkEmail(answers.email),
        text: 'Mandando o código…',
        request: (client) => (isNew(window.location) ? resendSignUpCode : requestCode)(client, answers),
        onDone: () => showToast('Código enviado de novo'),
      }),
    provider: ({ provider }) =>
      send({
        text: 'Abrindo…',
        request: (client) => signInWithProvider(client, { provider, remember: answers.remember }),
        onDone: () => {},
      }),
    reading: openReadingSheet,
    'show-password'(_data, button) {
      const input = $('#password', root);
      const shows = input.type === 'password';
      input.type = shows ? 'text' : 'password';
      button.innerHTML = icon(shows ? 'eye-slash' : 'eye').s;
      button.ariaLabel = shows ? 'Esconder a senha' : 'Mostrar a senha';
    },
  };

  root.addEventListener(
    'input',
    ({ target }) => {
      if (target.name === 'code') target.value = readCode(target.value);
      const hint = $('#password-hint', root);
      if (target.name === 'password' && hint) hint.textContent = passwordHint(target.value);
    },
    { signal },
  );
  root.addEventListener(
    'submit',
    (event) => {
      event.preventDefault();
      submits[viewOf(window.location)]?.(Object.fromEntries(new FormData(event.target)));
    },
    { signal },
  );
  root.addEventListener(
    'click',
    (event) => {
      const link = event.target.closest('a[data-link]');
      if (link && isHere(link) && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
        event.preventDefault();
        keepAnswers();
        return go(link.getAttribute('href'));
      }
      const button = event.target.closest('[data-action]');
      if (button) actions[button.dataset.action]?.(button.dataset, button);
    },
    { signal },
  );
  onHistory(() => draw(), signal);

  // Só troca a senha quem acabou de provar que o e-mail é seu.
  if (viewOf(window.location) === 'new-password' && !user) window.history.replaceState(null, '', '/esqueci-senha');
  draw();
  $('h1', root).focus({ preventScroll: true });
  const asksEmail = viewOf(window.location) === 'enter' && changesPassword(window.location);
  if (message) showProblem(form(), { field: '', message });
  else if (asksEmail)
    showProblem(form(), { field: 'email', message: 'Escreva o seu e-mail e toque em “Esqueci a senha”.' });
}
