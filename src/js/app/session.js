// Da sessão guardada à conta aberta: confere quem é, pede o que falta e mostra a tela certa em cada passo.
import { createCloudAccount } from '../data/cloud-account.js';
import { removeLegacyCopy } from '../data/legacy-copy.js';
import { isSame, mergeAccounts } from '../data/merge-accounts.js';
import { createPendingChanges } from '../data/pending-changes.js';
import {
  getSupabaseClient,
  hasStoredAuthSession,
  hasSupabaseConfig,
  usesTestDatabase,
} from '../data/supabase-client.js';
import { returnPath } from '../features/account/access.js';
import { pendingConsent } from '../services/account-consent.js';
import {
  isConnectionError,
  isOffline,
  isPasswordRecoveryCallback,
  isRejectedAccountSession,
} from '../services/account-errors.js';
import { readSession, startAccountLoad } from '../services/auth-session.js';
import { createAccountService } from '../services/account.js';
import { allowCycle, hasCurrentCycleDataConsent, revokeCycle } from '../services/cycle-consent.js';
import { sharedListsService } from '../services/shared-lists.js';
import { readCallback, signOut } from '../services/sign-in.js';
import { today } from '../utils/dates.js';
import { $ } from '../utils/dom.js';
import { isNativeApp } from '../utils/platform.js';
import { agendaReader } from './agenda.js';
import { openApp } from './app.js';
import { openConsent } from './consent.js';
import { readDeviceLook, useDeviceLook } from './device-look.js';
import { keepInvite } from './invite.js';
import { createLock } from './lock.js';
import { screenFromLocation } from './navigation.js';
import { createReminders } from './reminders.js';
import { stepHref } from './screens/steps.js';
import { goneScreen, loadingScreen, problemScreen } from './screens/messages.js';
import { appShell, drawMenu } from './shell.js';
import { openSignIn } from './sign-in.js';
import { showToast } from './toast.js';

const SLOW_AFTER = 10_000;
const ENDED = 'Sua sessão acabou. Entre de novo.';
const SIGN_IN_PATHS = ['/', '/app.html', '/entrar', '/criar-conta', '/esqueci-senha', '/nova-senha'];

function hasSavedSession() {
  try {
    return hasStoredAuthSession(window);
  } catch {
    return false;
  }
}

/** @param {HTMLElement} root */
export function startSession(root) {
  keepInvite();
  let next = returnPath(`${window.location.pathname}${window.location.search}`);
  /** @type {ReturnType<typeof openApp> | null} */
  let app = null;
  /** @type {any} */
  let client = null;
  let userId = '';
  /** Nome escolhido junto com o aceite, para guardar no perfil quando a conta abrir. */
  let name = '';
  /** @type {ReturnType<typeof createReminders> | null} */
  let reminders = null;
  let leaving = false;
  /** @type {ReturnType<typeof createLock> | null} trava deste aparelho, uma por conta aberta */
  let lock = null;
  /** Quem acabou de digitar a senha não precisa desbloquear em seguida. */
  let justSignedIn = false;
  /** @type {{ userId: string, base: any, mine: any } | null} mudanças que uma sessão vencida deixou por gravar */
  let unsaved = null;

  async function getClient() {
    const current = await getSupabaseClient();
    if (client === current) return client;
    client = current;
    // O Supabase não aceita outro pedido enquanto dá este aviso, por isso a troca de tela espera.
    client.auth.onAuthStateChange((event, session) => {
      const isOther = event === 'SIGNED_OUT' || (session && session.user.id !== userId);
      if (app && isOther && !leaving) setTimeout(endSession);
    });
    return client;
  }

  /** A sessão venceu, saiu por outra aba ou virou de outra pessoa. O que faltava gravar espera na memória. */
  function endSession() {
    if (!app) return;
    const rest = app.close();
    app = null;
    closeLock();
    unsaved = rest && { ...rest, userId };
    next = returnPath(`${window.location.pathname}${window.location.search}`);
    showSignIn({
      message: rest ? 'Sua sessão acabou. Entre de novo para salvar o que faltou.' : ENDED,
    });
  }

  /** Outra aba pode ter trocado de conta. Sem esta conferência, os dados de uma pessoa iriam para a outra. */
  async function checkOwner(owner) {
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    if (data.session?.user.id === owner) return;
    setTimeout(endSession);
    throw new Error('A sessão agora é de outra conta.');
  }

  /** A casca do app sem conta, com uma mensagem no lugar da tela. */
  function showInShell(content, actions) {
    root.innerHTML = appShell({ content, idle: true }).s;
    drawMenu({ items: [], settings: { areas: {}, profile: {} }, current: screenFromLocation(window.location).id });
    document.title = 'aurora';
    const page = $('#page');
    page.addEventListener('click', (event) => actions[event.target.closest('[data-action]')?.dataset.action]?.());
    return page;
  }

  function showLoading() {
    if ($('#page[aria-busy=true]')) return;
    const draw = (slow) =>
      showInShell(loadingScreen({ today: today(), slow }), { retry: () => window.location.reload() });
    const page = draw(false);
    setTimeout(() => page.isConnected && draw(true), SLOW_AFTER);
  }

  function showProblem(error) {
    console.error('aurora: a conta não pôde ser aberta.', error);
    const offline = isConnectionError(error);
    const page = showInShell(problemScreen({ offline }), { retry: start, leave });
    page.removeAttribute('aria-busy');
    if (offline) window.addEventListener('online', () => page.isConnected && start(), { once: true });
  }

  /** @param {{ message?: string, user?: any }} [options] `user` é quem já entrou e só vai trocar a senha */
  function showSignIn({ message = '', user } = {}) {
    useDeviceLook();
    if (!SIGN_IN_PATHS.includes(window.location.pathname) || ['/', '/app.html'].includes(window.location.pathname))
      window.history.replaceState(null, '', '/entrar');
    openSignIn(root, {
      getClient,
      user,
      testing: usesTestDatabase(),
      message: hasSupabaseConfig() ? message : 'O acesso à conta está fora do ar. Tente mais tarde.',
      onSignedIn(account) {
        justSignedIn = true;
        enter(account);
      },
    });
  }

  function closeLock() {
    lock?.close();
    lock = null;
  }

  /** A trava aparece junto com a conta, antes de a tela ser pintada. */
  function lockAccount(user) {
    if (lock || isNativeApp() || !window.PublicKeyCredential) return;
    lock = createLock({
      userId: user.id,
      label: user.email,
      hasPending: () => Boolean(createPendingChanges(user.id).read()),
      onLeave: leave,
    });
    if (!justSignedIn) lock.show();
    justSignedIn = false;
  }

  /** @param {{ everywhere?: boolean }} [options] */
  async function leave({ everywhere = false } = {}) {
    if (leaving) return;
    if (isOffline()) return showToast('Sem internet. Não deu para sair da conta.');
    leaving = true;
    await reminders
      ?.stop({ everywhere })
      .catch((error) => console.warn('aurora: os lembretes continuam neste aparelho.', error));
    const error = await getClient().then(
      (current) => signOut(current, { everywhere }),
      (reason) => reason,
    );
    leaving = false;
    if (error) {
      console.error('aurora: a sessão não pôde ser encerrada.', error);
      showToast(
        isConnectionError(error)
          ? 'Sem internet. Não deu para sair da conta.'
          : 'Não deu para sair agora. Tente de novo.',
      );
      return;
    }
    app?.close();
    app = null;
    lock?.forget();
    closeLock();
    reminders = null;
    unsaved = null;
    createPendingChanges(userId).clear();
    next = '/inicio';
    window.history.replaceState(null, '', '/entrar');
    showSignIn();
    showToast(everywhere ? 'Você saiu de todos os aparelhos' : 'Você saiu da conta');
  }

  /** A conta não existe mais no servidor. Aqui só resta esquecer a sessão. */
  async function showGone() {
    leaving = true;
    app?.close();
    app = null;
    lock?.forget();
    closeLock();
    await reminders?.stop().catch(() => {});
    await signOut(client);
    reminders = null;
    unsaved = null;
    createPendingChanges(userId).clear();
    window.history.replaceState(null, '', '/entrar');
    useDeviceLook();
    root.innerHTML = goneScreen().s;
    document.title = 'Conta apagada | aurora';
    window.scrollTo(0, 0);
    $('h1', root).focus({ preventScroll: true });
    leaving = false;
  }

  /** O que a pessoa faz com a conta, e o que muda na tela depois. */
  function accountService(user) {
    const service = createAccountService(client, user);
    return {
      ...service,
      async clear() {
        await service.clear();
        createPendingChanges(user.id).clear();
        next = '/inicio';
        window.history.replaceState(null, '', next);
        await reopen(user);
      },
      async deleteAccount(reason) {
        await service.deleteAccount(reason);
        await showGone();
      },
    };
  }

  /** A autorização do Ciclo mudou, e com ela o que é lido do banco. */
  function reopen(user) {
    app?.close();
    app = null;
    return enter(user);
  }

  /** Quem entrou ainda pode dever o aceite dos termos. Só depois disso os dados são lidos. */
  async function enter(user, early = null) {
    const pending = pendingConsent(user);
    if (pending) {
      const onAccepted = (accepted, chosenName) => {
        name = chosenName;
        enter(accepted);
      };
      return openConsent(root, { client, pending, onAccepted, onLeave: leave });
    }
    showLoading();
    const cloud = createCloudAccount({
      client,
      userId: user.id,
      includeCycle: hasCurrentCycleDataConsent(user),
      checkOwner: () => checkOwner(user.id),
    });
    let account;
    const withName = (draft) => {
      Object.assign(draft.settings.profile, { name, preferredName: name });
      return draft;
    };
    try {
      account = await cloud.open(early || startAccountLoad(client, user));
    } catch (error) {
      return showProblem(error);
    }
    if (SIGN_IN_PATHS.includes(window.location.pathname)) window.history.replaceState(null, '', next);
    // Quem acabou de dizer o nome no aceite não diz de novo.
    if (!account.settings.onboardingComplete) window.history.replaceState(null, '', stepHref('comeco', name ? 2 : 1));
    userId = user.id;
    const pendingChanges = createPendingChanges(user.id);
    const kept = unsaved?.userId === user.id ? unsaved : pendingChanges.read();
    reminders = createReminders({ client, user });
    reminders.start();
    lockAccount(user);
    app = openApp(root, {
      lock,
      account,
      save: cloud.save,
      refresh: cloud.refresh,
      readEvents: agendaReader(client),
      detail: user.email,
      reminders,
      cycle: {
        isAllowed: hasCurrentCycleDataConsent(user),
        allow: async () => reopen(await allowCycle(client, user)),
        revoke: async (options) => reopen(await revokeCycle(client, user, options)),
      },
      sharedLists: sharedListsService(client),
      service: accountService(user),
      onSaved: reminders.update,
      onLeave: leave,
      pending: pendingChanges,
    });
    if (kept) {
      const { base, mine } = kept;
      app.change((draft) => {
        const merged = mergeAccounts({ ...draft, ...base }, { ...draft, ...mine }, structuredClone(draft));
        if (isSame(merged, draft)) pendingChanges.clear();
        else Object.assign(draft, merged);
      });
    }
    if (name) app.change(withName);
    if (!account.settings.onboardingComplete) bringDeviceLook();
    unsaved = null;
    name = '';
    removeLegacyCopy();
  }

  /** O que foi escolhido na tela de entrada passa para a conta nova. */
  function bringDeviceLook() {
    const look = readDeviceLook();
    if (!Object.keys(look).length) return;
    app?.change(({ settings }) => {
      settings.look = { ...settings.look, ...look };
    });
  }

  async function start() {
    const { isCallback, message } = readCallback(window.location);
    if (!isCallback && !hasSavedSession()) {
      return showSignIn({ message });
    }
    showLoading();
    try {
      const session = await readSession(await getClient());
      const changesPassword = window.location.pathname === '/nova-senha' || isPasswordRecoveryCallback(window.location);
      if (session && changesPassword) return showNewPassword(session.user);
      if (session) return enter(session.user, session.early);
    } catch (error) {
      if (!isRejectedAccountSession(error)) return showProblem(error);
      await signOut(client);
      return showSignIn({ message: ENDED });
    }
    return showSignIn({ message: message || (isCallback ? 'Não deu para concluir a entrada. Tente de novo.' : '') });
  }

  function showNewPassword(user) {
    window.history.replaceState(null, '', '/nova-senha');
    showSignIn({ user });
  }

  start();
}
