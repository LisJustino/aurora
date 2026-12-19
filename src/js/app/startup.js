import {
  accountModeFromLocation,
  accountPathForMode,
  isPublicLandingLocation,
  postSignOutPath,
  redirectToPublicLanding,
  routeFromLocation,
  routePathFor,
} from '../core/router.js';
import { getPendingReleaseNotes, shouldShowReleaseNotes } from '../features/release-notes.js';
import { habitPauseEnded, resumeAllPausedHabits, resumeHabitsPastUntil } from '../features/habits/model.js';
import { PROFILE_SEX } from '../features/profile/model.js';
import { today } from '../utils/dates.js';
import { applySignupTracking } from '../features/onboarding/signup-tracking.js';
import { renderFooterContent } from '../features/footer/view.js';
import { initializeLegalDialogEvents } from '../features/footer/legal-dialog.js';
import { submitSuggestion } from '../features/footer/suggestions.js';
import { handlePublicControl, initializePublicAppearance } from '../features/appearance/public-controls.js';
import { initializeCustomSelects } from '../features/selects/custom-select.js';
import { startPwaInstallPrompt } from '../services/pwa-install.js';
import { signOutLocal } from '../services/account-client.js';
import { isNativeApp } from '../utils/platform.js';
import { confirmInDialog, openProfileSetup, profileSetupComplete } from './dialogs.js';
import { genRecurring, reconcileRecurringTransactions } from './finance-extras.js';
import { tick } from './global-events.js';
import {
  prefetchGoogleCalendarRestore,
  resetGoogleCalendarState,
  restoreGoogleCalendarAccounts,
  watchGoogleCalendarResume,
} from './google-agenda.js';
import {
  initializeBirthdayFromMetadata,
  loadAccountData,
  Persist,
  purgeExpiredTrash,
  saveSlices,
  saveSlicesWithRollback,
  snapshotSlices,
} from './persistence.js';
import {
  onRoute,
  preloadEnabledRouteModules,
  preloadInitialRouteModule,
  registerPwaSupport,
  render,
} from './render.js';
import { loadSample, toast } from './samples-backup.js';
import { captureListInvite, openPendingListInvite } from './shared-lists.js';
import { ROUTES } from './settings.js';
import {
  accountSession,
  releaseNoticePending,
  S,
  setAccountSession,
  setReleaseNoticePending,
  syncState,
  ui,
} from './state.js';

// Arranque
function renderAccountLoading(root) {
  if (root.querySelector(':scope > .account-loading, :scope > .app-skeleton')) return;
  const page = document.createElement('main');
  page.className = 'account-loading';
  page.setAttribute('role', 'status');
  page.setAttribute('aria-busy', 'true');

  page.innerHTML = `<div class="account-loading-content">
      <span class="account-loading-brand" aria-hidden="true"><img alt="" width="40" height="40"><span
        class="wordmark">aurora</span></span>
      <div class="account-loading-status">
        <span class="account-loading-indicator" aria-hidden="true"></span>
        <span class="account-loading-message">Preparando seu espa&#231;o&#8230;</span>
      </div>
    </div>`;
  page.querySelector('.account-loading-brand img').src = new URL('../../../icons/favicon.svg', import.meta.url).href;
  root.replaceChildren(page);
}

const SLOW_LOAD_NOTICE_MS = 10000;
const SLOW_LOAD_MESSAGE = 'Está demorando mais que o normal. Confira a internet ou toque em Tentar de novo.';

function showSlowLoadingNotice(root) {
  const waiting = root.querySelector(':scope > .account-loading, :scope > .app-skeleton');
  if (!waiting) return;
  const message = waiting.querySelector('.account-loading-message');
  let note = message || root.querySelector('.app-slow-note');
  if (message) message.textContent = SLOW_LOAD_MESSAGE;
  else if (!note) {
    note = document.createElement('div');
    note.className = 'app-slow-note';
    note.setAttribute('role', 'status');
    note.textContent = SLOW_LOAD_MESSAGE;
    root.append(note);
  }
  // Se a abertura travar, a pessoa não fica presa na espera: o botão abre o Aurora de novo do começo.
  if (root.querySelector('[data-slow-load-retry]')) return;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'btn primary';
  retry.dataset.slowLoadRetry = '';
  retry.textContent = 'Tentar de novo';
  retry.addEventListener('click', () => window.location.reload());
  (message?.closest('.account-loading-content') || note).append(retry);
}

// Espera da abertura: aos 10 segundos o aviso de demora aparece com o botão de tentar de novo.
// Some sozinho quando a tela de espera dá lugar ao app, ao formulário de entrada ou a um aviso de erro.
function watchSlowLoading(root) {
  return setTimeout(() => showSlowLoadingNotice(root), SLOW_LOAD_NOTICE_MS);
}

function showAccountDataLoadError(root, error, user) {
  void import('../../css/pages/account-auth.css').catch(() => {});
  root.replaceChildren();
  const layout = document.createElement('div');
  layout.className = 'account-page';
  const page = document.createElement('main');
  page.className = 'account-gate';
  const card = document.createElement('section');
  card.className = 'account-card';
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const heading = document.createElement('h1');
  heading.tabIndex = -1;
  heading.textContent = offline ? 'Você está sem internet' : 'Não deu para abrir seus dados';
  const detail = document.createElement('p');
  detail.className = 'account-description';
  detail.setAttribute('role', 'alert');
  // O motivo técnico já foi para o console; a tela só diz o que fazer.
  detail.textContent = offline
    ? 'O Aurora precisa de internet para abrir seus dados. Assim que a conexão voltar, ele tenta de novo sozinho.'
    : 'A conexão falhou no meio do caminho. Confira a internet e toque em Tentar novamente.';
  const actions = document.createElement('div');
  actions.className = 'row';
  const retry = document.createElement('button');
  retry.className = 'btn primary';
  retry.type = 'button';
  retry.textContent = 'Tentar novamente';
  let retried = false;
  const retryLoad = () => {
    if (retried) return;
    retried = true;
    window.removeEventListener('online', retryWhenOnline);
    document.removeEventListener('visibilitychange', retryWhenVisible);
    retry.disabled = true;
    retry.textContent = 'Carregando…';
    renderAccountLoading(root);
    void continueAuthenticatedAurora(root, user);
  };
  // Quando a internet volta (ou o app volta para a frente já com internet), tenta de novo sem esperar o toque.
  const retryWhenOnline = () => retryLoad();
  const retryWhenVisible = () => {
    if (document.visibilityState === 'visible' && navigator.onLine !== false) retryLoad();
  };
  window.addEventListener('online', retryWhenOnline);
  document.addEventListener('visibilitychange', retryWhenVisible);
  retry.addEventListener('click', retryLoad);
  const exit = document.createElement('button');
  exit.className = 'btn ghost';
  exit.type = 'button';
  exit.textContent = 'Sair';
  exit.addEventListener('click', async () => {
    exit.disabled = true;
    retried = true;
    window.removeEventListener('online', retryWhenOnline);
    document.removeEventListener('visibilitychange', retryWhenVisible);
    intentionalSignOut = true;
    try {
      const signOutError = await signOutLocal(accountSession.client);
      if (signOutError) throw signOutError;
      await Persist.wipe();
      resetGoogleCalendarState();
      setAccountSession(null);
      history.replaceState(null, '', postSignOutPath(location));
      location.reload();
    } catch (signOutError) {
      console.error('Aurora: não foi possível encerrar a sessão após falha ao carregar os dados.', signOutError);
      detail.textContent =
        'Não foi possível encerrar a sessão. Tente novamente antes de compartilhar este dispositivo.';
      exit.disabled = false;
    }
  });
  actions.append(retry, exit);
  card.append(heading, detail, actions);
  page.append(card);
  layout.append(page);
  root.append(layout);
  heading.focus({ preventScroll: true });
}

async function continueAuthenticatedAurora(root, user, googleCalendarRestore = null) {
  preloadInitialRouteModule();
  // Se a carga passa de 10 segundos, a tela de espera diz o que está acontecendo.
  const slowNotice = setTimeout(() => showSlowLoadingNotice(root), SLOW_LOAD_NOTICE_MS);
  try {
    await loadAccountData();
    initializeBirthdayFromMetadata(user);
  } catch (error) {
    clearTimeout(slowNotice);
    console.error('Aurora: a conta foi autenticada, mas os dados protegidos não puderam ser carregados.', error);
    showAccountDataLoadError(root, error, user);
    return;
  }
  clearTimeout(slowNotice);
  try {
    openLoadedAccount(root, user, googleCalendarRestore);
  } catch (error) {
    console.error('Aurora: os dados da conta abriram, mas a primeira tela não pôde ser desenhada.', error);
    showAccountStartupError(root, OPEN_FAILED_MESSAGE, { retry: true });
    return;
  }
  setInterval(tick, 1000);
  await registerPwaSupport();
  Persist.retryPending();
}

const OPEN_FAILED_MESSAGE =
  'Seus dados estão salvos, mas o Aurora não conseguiu abrir a tela agora. Toque em Tentar de novo.';

// Depois que os dados chegam: arrumações do dia e a primeira tela. Qualquer erro aqui vira um aviso com
// Tentar de novo, em vez de deixar a pessoa parada em "Preparando seu espaço…".
function openLoadedAccount(root, user, googleCalendarRestore) {
  purgeExpiredTrash();
  // Pausa com data de volta: no dia seguinte ao combinado, os hábitos voltam sozinhos.
  if (habitPauseEnded(S.settings.prefs.habitPause, today())) {
    resumeAllPausedHabits(S.habits, today());
    S.settings.prefs.habitPause = null;
    saveSlices('habits', 'settings');
  }
  // Hábito pausado sozinho com data de volta.
  if (resumeHabitsPastUntil(S.habits, today())) saveSlices('habits');
  if (ui.persistFailed.size)
    toast(
      'Alguns dados não abriram ou não foram salvos. Nada se perdeu; confira em Ajustes, em Privacidade e dados.',
      'error',
    );
  const recurringReconciled = reconcileRecurringTransactions();
  const recurringGenerated = genRecurring();
  if (recurringReconciled || recurringGenerated) saveSlices('finance');
  window.addEventListener('popstate', onRoute);
  window.addEventListener('hashchange', () => {
    const route = routeFromLocation(location, new Set(Object.keys(ROUTES)));
    if (location.hash && route.replacePath) onRoute();
  });
  const signupAreas = applyAccountSignupTracking();
  setReleaseNoticePending(true);
  onRoute();
  // A agenda entra logo depois do primeiro desenho, sem esperar o suporte offline terminar de instalar.
  void restoreGoogleCalendarAccounts(googleCalendarRestore);
  watchGoogleCalendarResume();
  preloadEnabledRouteModules();
  if (!profileSetupComplete()) openProfileSetup(signupAreas ? { recommendedAreas: signupAreas } : {});
  else {
    openPendingListInvite();
    void maybeOpenReleaseNotes();
  }
}

// Conta nova: liga as áreas escolhidas em "O que você quer acompanhar?" e salva nas
// configurações da conta, no Supabase (a resposta só existia na memória até aqui).
// Devolve as áreas para a personalização abrir direto na escolha da cor.
function applyAccountSignupTracking() {
  const sex = accountSession?.signupSex;
  if (sex) {
    delete accountSession.signupSex;
    if (PROFILE_SEX[sex] && S.settings.profile.sex !== sex) {
      const sexSnapshot = snapshotSlices(['settings']);
      S.settings.profile.sex = sex;
      saveSlicesWithRollback(['settings'], sexSnapshot, false, 'sua identidade de gênero');
    }
  }
  const tracking = accountSession?.signupTracking;
  if (!tracking) return null;
  delete accountSession.signupTracking;
  const snapshot = snapshotSlices(['settings']);
  const chosen = applySignupTracking(S.settings, tracking);
  if (!chosen) return null;
  if (!saveSlicesWithRollback(['settings'], snapshot, false, 'o que você escolheu acompanhar')) return null;
  return chosen;
}

export async function maybeOpenReleaseNotes() {
  if (!releaseNoticePending || !accountSession?.user?.id || ui.dlg || !profileSetupComplete()) return;
  setReleaseNoticePending(false);
  if (!shouldShowReleaseNotes(S.settings)) return;
  // Junta o que saiu desde a última visita; a janela mostra este conjunto.
  ui.releaseNotes = getPendingReleaseNotes(S.settings);
  // Novidades aparecem num aviso no Início, com "Ver" e fechar. Só contam como vistas quando a pessoa
  // abre ou fecha o aviso: abrir o app não basta, porque a atualização automática recarrega a página
  // logo depois de abrir e o aviso pode estar atrás de outros avisos do Início.
  ui.releaseStrip = true;
  render();
}

const RETURN_TO_KEY = 'aurora:return-to';
const SESSION_EXPIRED_KEY = 'aurora:session-expired';
const RETURN_TO_PATTERN = /^\/(?:inicio|planejar|listas|financas|habitos|ciclo|config)(?:\?[\w=&%.-]*)?$/;
let intentionalSignOut = false;

function readStorage(key) {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeStorage(key, value) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    /* storage indisponível */
  }
}

function rememberRequestedRoute() {
  if (accountModeFromLocation(location) || isPublicLandingLocation(location)) return;
  const path = routePathFor(`${routeFromLocation(location, new Set(Object.keys(ROUTES))).route}${location.search}`);
  if (RETURN_TO_PATTERN.test(path)) writeStorage(RETURN_TO_KEY, path);
}

function watchSessionExpiry(client) {
  client.auth.onAuthStateChange(async (event) => {
    if (event !== 'SIGNED_OUT' || intentionalSignOut || !accountSession) return;
    const returnTo = `${location.pathname}${location.search}`;
    setAccountSession(null);
    if (RETURN_TO_PATTERN.test(returnTo)) writeStorage(RETURN_TO_KEY, returnTo);
    writeStorage(SESSION_EXPIRED_KEY, '1');
    await Persist.wipe();
    resetGoogleCalendarState();
    history.replaceState(null, '', accountPathForMode('login'));
    location.reload();
  });
}

export async function startAuthenticatedAurora(
  root,
  initialMode = 'login',
  allowPublicReturn = false,
  authCallback = false,
  preauthenticatedAccount = null,
) {
  renderAccountLoading(root);
  watchSlowLoading(root);
  preloadInitialRouteModule();
  const storeWarmup = import('../data/relational-account-store.js').catch(() => {});
  let returnedToPublic = false;
  rememberRequestedRoute();
  const sessionExpired = readStorage(SESSION_EXPIRED_KEY) === '1';
  writeStorage(SESSION_EXPIRED_KEY, null);
  let resolvedAccount = preauthenticatedAccount;
  if (!resolvedAccount) {
    const authStylesReady = import('../../css/pages/account-auth.css').catch(() => {});
    const [{ requireAccount }] = await Promise.all([import('../services/account-auth.js'), authStylesReady]);
    resolvedAccount = await requireAccount(root, initialMode, {
      allowPublicReturn,
      initialNotice: sessionExpired ? 'Sua sessão expirou. Entre novamente para continuar.' : '',
      onPublicReturn: () => {
        returnedToPublic = true;
      },
      onAccountDeleted: () => {
        redirectToPublicLanding(location);
      },
      authStylesReady,
    });
  }
  setAccountSession(resolvedAccount);
  if (!accountSession) {
    if (returnedToPublic) {
      initializePublicAppearance();
      await showPublicLanding(root);
      window.dispatchEvent(new Event('aurora:public-return'));
    }
    return;
  }
  // A Agenda Google começa a carregar junto com os dados da conta, para o Hoje não esperar tudo em fila.
  const googleCalendarRestore = prefetchGoogleCalendarRestore();
  const returnTo = readStorage(RETURN_TO_KEY);
  writeStorage(RETURN_TO_KEY, null);
  if (accountModeFromLocation(location) || authCallback) {
    const url = new URL(location.href);
    if (returnTo && RETURN_TO_PATTERN.test(returnTo)) {
      history.replaceState(null, '', returnTo);
    } else {
      url.pathname = '/inicio';
      url.searchParams.delete('etapa');
      url.hash = '';
      history.replaceState(null, '', `${url.pathname}${url.search}`);
    }
  }
  await storeWarmup;
  await Persist.attach(accountSession);
  watchSessionExpiry(accountSession.client);
  await continueAuthenticatedAurora(root, accountSession.user, googleCalendarRestore);
}

async function showPublicLanding(root) {
  const { renderLanding } = await import('../features/landing/view.js');
  renderLanding(root);
}

export function showAccountStartupError(root, message, { retry = false } = {}) {
  void import('../../css/pages/account-auth.css').catch(() => {});
  root.replaceChildren();
  const layout = document.createElement('div');
  layout.className = 'account-page';
  const page = document.createElement('main');
  page.className = 'account-gate';
  const card = document.createElement('section');
  card.className = 'account-card';
  const heading = document.createElement('h1');
  heading.textContent = retry ? 'Não deu para abrir o Aurora' : 'Não foi possível iniciar a conta';
  const detail = document.createElement('p');
  detail.className = 'account-description';
  detail.setAttribute('role', 'alert');
  detail.textContent = message;
  const home = document.createElement('a');
  home.className = 'btn ghost';
  home.href = '/';
  home.textContent = 'Voltar à página inicial';
  if (retry) {
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'btn primary';
    again.textContent = 'Tentar de novo';
    again.addEventListener('click', () => window.location.reload());
    const actions = document.createElement('div');
    actions.className = 'row';
    actions.append(again, home);
    card.append(heading, detail, actions);
  } else card.append(heading, detail, home);
  page.append(card);
  const footer = document.createElement('footer');
  footer.className = 'app-footer site-footer account-gate-footer';
  footer.innerHTML = renderFooterContent({ accountError: true });
  layout.append(page, footer);
  root.append(layout);
}

export async function startAurora() {
  const root = document.getElementById('app');
  // Link de convite de lista (?convite=...): guarda o código antes do login e limpa o endereço.
  captureListInvite();
  startPwaInstallPrompt();
  const routeMeta = document.querySelector('meta[name="aurora-route"]')?.content === 'landing';
  const authCallback = document.documentElement.dataset.auroraAuthCallback === 'true';
  const isPublicLanding = routeMeta && isPublicLandingLocation(location) && !authCallback;
  const localPreview = Boolean(import.meta.env.DEV && new URLSearchParams(location.search).has('preview'));
  if (localPreview) {
    ui.preview = true;
    const name = 'Pessoa';
    S.settings.profile.name = name;
    S.settings.profile.preferredName = name;
    S.settings.onboardingComplete = true;
    S.settings.introSeen = true;
    loadSample();
    if (localPreview && typeof window.__auroraPreviewSeed === 'function') window.__auroraPreviewSeed(S);
    if (location.pathname === '/' && (!location.hash || location.hash === '#landing')) {
      history.replaceState(null, '', `/inicio${location.search}`);
    }
    window.addEventListener('popstate', onRoute);
    onRoute();
    setInterval(tick, 1000);
    return;
  }
  if (isPublicLanding) void registerPwaSupport();
  if (routeMeta && location.hash === '#landing') {
    history.replaceState(null, '', `${location.pathname}${location.search}`);
  }
  if (!isPublicLanding) {
    const url = new URL(location.href);
    const requestedMode = url.searchParams.get('aurora-account-mode');
    if (requestedMode) {
      url.searchParams.delete('aurora-account-mode');
      history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    }
    const routeMode = accountModeFromLocation(location);
    await startAuthenticatedAurora(
      root,
      routeMode || (requestedMode === 'signup' ? 'signup' : 'login'),
      routeMeta,
      authCallback,
    );
    return;
  }
  initializePublicAppearance();
  await showPublicLanding(root);
  const sessionRestore = (async () => {
    try {
      const [{ hasValidSession }, { hasSupabaseConfig }] = await Promise.all([
        import('../services/auth-session.js'),
        import('../data/supabase-client.js'),
      ]);
      if (!hasSupabaseConfig()) return false;
      if (!(await hasValidSession())) return false;
      try {
        await startAuthenticatedAurora(root);
        return true;
      } catch (error) {
        console.error('Aurora: a sessão existente não pôde ser restaurada.', error);
        showAccountStartupError(
          root,
          'Não foi possível restaurar sua sessão. Atualize a página e tente entrar novamente.',
        );
        return true;
      }
    } catch (error) {
      console.error('Aurora: não foi possível verificar a sessão salva.', error);
      return false;
    }
  })();
  root.addEventListener('click', async (event) => {
    if (handlePublicControl(event, root)) return;
    const trigger = event.target instanceof Element ? event.target.closest('[data-public-action]') : null;
    const action = trigger?.dataset.publicAction;
    if (trigger instanceof HTMLAnchorElement) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (trigger.getAttribute('aria-disabled') === 'true') return;
    }
    if (action === 'landing') {
      await showPublicLanding(root);
      return;
    }
    if (action === 'skip') {
      event.preventDefault();
      const main = root.querySelector('main[tabindex="-1"]');
      main?.focus({ preventScroll: true });
      main?.scrollIntoView({ block: 'start' });
      return;
    }
    if (action !== 'login' && action !== 'signup') return;
    root.querySelectorAll('[data-public-action]').forEach((button) => {
      if (button instanceof HTMLButtonElement) button.disabled = true;
      else if (button.dataset.publicAction !== 'skip' && button.dataset.publicAction !== 'landing')
        button.setAttribute('aria-disabled', 'true');
    });
    if (await sessionRestore) return;
    startAuthenticatedAurora(root, action, true).catch((error) => {
      console.error('Aurora: a inicialização segura falhou.', error);
      const detail =
        error instanceof Error && error.message ? error.message : 'Falha desconhecida ao carregar os módulos de conta.';
      showAccountStartupError(
        root,
        `${detail} Inicie o projeto com \`npm run dev\`, atualize a página e tente novamente.`,
      );
    });
  });
}
function updateSuggestionCount(form) {
  const textarea = form?.elements?.message;
  const counter = form?.querySelector('[data-suggestion-count]');
  if (textarea instanceof HTMLTextAreaElement && counter) {
    counter.textContent = `${textarea.value.length} / 2000`;
  }
}
export function setIntentionalSignOut(value) {
  intentionalSignOut = value;
  return value;
}

export function registerStartup() {
  document.addEventListener('click', async (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-account-signout]') : null;
    if (!button || !accountSession) return;
    event.preventDefault();
    if (button.closest('.profile-menu-control')) button.closest('.profile-menu-control').open = false;
    if (ui.legacyImport.busy) {
      toast('A importação está em andamento. Aguarde a confirmação antes de sair.', 'warning');
      return;
    }
    const everywhere = button.dataset.accountSignout === 'all';
    if (
      everywhere &&
      !(await confirmInDialog(
        'Isso encerra a sua conta em todos os aparelhos, inclusive neste. Para voltar, entre de novo com o código no e-mail. Quer sair de todos?',
      ))
    )
      return;
    button.disabled = true;
    const synchronized = await Persist.flush();
    if (
      !synchronized &&
      !(await confirmInDialog(
        'Ainda há alterações que não foram confirmadas pela nuvem. Elas podem ser descartadas ao sair. Deseja sair mesmo assim?',
      ))
    ) {
      button.disabled = false;
      return;
    }
    intentionalSignOut = true;
    try {
      const error = await signOutLocal(accountSession.client, everywhere ? 'global' : 'local');
      if (error) throw error;
    } catch (error) {
      intentionalSignOut = false;
      button.disabled = false;
      console.error('Aurora: não foi possível encerrar a sessão.', error);
      toast('Não foi possível encerrar a sessão. Tente novamente antes de compartilhar este dispositivo.', 'info');
      return;
    }
    await Persist.wipe();
    resetGoogleCalendarState();
    history.replaceState(null, '', postSignOutPath(location));
    location.reload();
  });
  window.addEventListener('offline', () => render());
  window.addEventListener('online', () => {
    if (Persist.pendingSnapshot && Persist.store) void Persist.flush();
    render();
  });
  window.addEventListener('beforeunload', (event) => {
    if (!ui.legacyImport.busy && !syncState.pending.size && !syncState.failed.size) return;
    event.preventDefault();
    event.returnValue = '';
  });
  document.addEventListener(
    'submit',
    (event) => {
      if (!ui.legacyImport.busy) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );
  document.addEventListener('input', (event) => {
    if (!(event.target instanceof HTMLTextAreaElement) || event.target.name !== 'message') return;
    if (event.target.closest('[data-footer-suggestion]')) {
      updateSuggestionCount(event.target.closest('[data-footer-suggestion]'));
    }
  });
  document.addEventListener('reset', (event) => {
    if (!(event.target instanceof HTMLFormElement) || !event.target.matches('[data-footer-suggestion]')) return;
    queueMicrotask(() => updateSuggestionCount(event.target));
  });
  document.addEventListener('submit', async (event) => {
    if (!(event.target instanceof HTMLFormElement) || !event.target.matches('[data-footer-suggestion]')) return;
    event.preventDefault();
    const form = event.target;
    const submit = form.querySelector('button[type="submit"]');
    const errorMessage = form.querySelector('[data-suggestion-error]');
    const status = form.querySelector('[data-suggestion-status]');
    try {
      if (!(submit instanceof HTMLButtonElement)) throw new Error('O botão de envio da sugestão não está disponível.');
      if (!accountSession?.client) throw new Error('Entre na sua conta para enviar uma sugestão.');
      submit.disabled = true;
      submit.setAttribute('aria-busy', 'true');
      if (errorMessage) errorMessage.hidden = true;
      if (status) status.textContent = 'Enviando…';
      await submitSuggestion(accountSession.client, form.elements.message.value);
      form.reset();
      if (status) status.textContent = 'Sugestão enviada. Obrigada por ajudar o Aurora a melhorar.';
    } catch (error) {
      console.error('Aurora: não foi possível enviar a sugestão.', error);
      if (errorMessage) {
        errorMessage.textContent =
          error instanceof TypeError
            ? error.message
            : 'Não foi possível enviar agora. Confira sua conexão e tente novamente.';
        errorMessage.hidden = false;
      }
      if (status) status.textContent = '';
    } finally {
      if (submit instanceof HTMLButtonElement) {
        submit.disabled = false;
        submit.removeAttribute('aria-busy');
      }
    }
  });
  initializeCustomSelects(document);
  initializeLegalDialogEvents();
  if (isNativeApp()) {
    void import('../services/native-auth.js')
      .then(({ initializeNativeAuthBridge }) => initializeNativeAuthBridge())
      .catch((error) => console.error('O Aurora não conseguiu carregar a autenticação nativa.', error));
  }
}
