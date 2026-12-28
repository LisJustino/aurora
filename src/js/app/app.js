import Offcanvas from 'bootstrap/js/dist/offcanvas';
import { catchUp } from '../features/account/catch-up.js';
import { photoOf } from '../features/account/photo.js';
import { daySummary, itemByKey, todayItems } from '../features/day/items.js';
import { plural } from '../features/day/labels.js';
import { dayPart } from '../features/day/mood-of-day.js';
import { isAreaAvailable, isAreaOn } from '../features/cycle/access.js';
import { meiAccounts } from '../features/finance/mei.js';
import { whenPicked } from '../ui/native-picker.js';
import { statusBar } from '../ui/status-bar.js';
import { addDays, today as currentDay } from '../utils/dates.js';
import { $ } from '../utils/dom.js';
import { patch } from '../utils/patch.js';
import { createAccountState } from './account-state.js';
import { createAgenda } from './agenda.js';
import { createCapture } from './capture.js';
import { dayActions } from './day-actions.js';
import { offerInvite } from './invite.js';
import { createListSharing } from './list-sharing.js';
import { applyLook } from './look.js';
import { hrefOf, isHere, onHistory, screenFromLocation } from './navigation.js';
import { pullToRefresh } from './pull-refresh.js';
import { createMoney } from './money.js';
import { leaveQuestion, savedMessage, saveNotice } from './save-status.js';
import { calendarScreen } from './screens/calendar.js';
import { closeWeekScreen } from './screens/close-week.js';
import { closeYearScreen } from './screens/close-year.js';
import { listsScreen } from './screens/lists.js';
import { accountsScreen } from './screens/accounts.js';
import { entriesScreen } from './screens/entries.js';
import { invoiceScreen } from './screens/invoice.js';
import { meiScreen } from './screens/mei.js';
import { plansScreen } from './screens/plans.js';
import { statementScreen } from './screens/statement.js';
import { monthScreen } from './screens/month.js';
import { cycleScreen } from './screens/cycle.js';
import { cycleHistoryScreen } from './screens/cycle-history.js';
import { habitsScreen } from './screens/habits.js';
import { diaryScreen } from './screens/diary.js';
import { searchScreen } from './screens/search.js';
import { todayScreen } from './screens/today.js';
import { yearScreen } from './screens/year.js';
import { categoriesScreen } from './screens/categories.js';
import { dataScreen } from './screens/data.js';
import { firstStepsScreen } from './screens/first-steps.js';
import { googleAgendaScreen } from './screens/google-agenda.js';
import { helpScreen } from './screens/help.js';
import { leaveScreen } from './screens/leave.js';
import { newsScreen } from './screens/news.js';
import { partsScreen } from './screens/parts.js';
import { preferencesScreen } from './screens/preferences.js';
import { profileScreen } from './screens/profile.js';
import { readingScreen } from './screens/reading.js';
import { remindersScreen } from './screens/reminders.js';
import { settingsScreen } from './screens/settings.js';
import { trashScreen } from './screens/trash.js';
import { openAreaHelp } from './area-help.js';
import { askInSheet, openSheet } from './sheet.js';
import { openAppointmentSheet } from './sheets/appointment.js';
import { openItemSheet } from './sheets/item.js';
import { appShell, drawAccount, drawMenu } from './shell.js';
import { slide } from './slide.js';
import { hideToast, keepToasts, showToast } from './toast.js';
import { hasNewVersion } from './version.js';
import { wide } from './wide.js';
import { onReminderTap } from './worker.js';

// Depois desse tempo fora da tela, a conta pode ter mudado em outro aparelho, e o app pode ter versão nova.
const STALE_AFTER = 5 * 60_000;
const HOUR_CHECK = 5 * 60_000;
// Leitura mais lenta que isso conta como falha, para o aviso não ficar preso na tela.
const SLOW_READ = 15_000;
// Hoje mostra o dia e a véspera do que vem amanhã.
const AGENDA_DAYS = 2;
const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));
const systemCalm = window.matchMedia('(prefers-reduced-motion: reduce)');

const SCREENS = {
  hoje: todayScreen,
  calendario: calendarScreen,
  listas: listsScreen,
  ano: yearScreen,
  mes: monthScreen,
  contas: accountsScreen,
  planos: plansScreen,
  mei: meiScreen,
  lancamentos: entriesScreen,
  fatura: invoiceScreen,
  extrato: statementScreen,
  habitos: habitsScreen,
  diario: diaryScreen,
  ciclo: cycleScreen,
  'ciclo-historico': cycleHistoryScreen,
  buscar: searchScreen,
  semana: closeWeekScreen,
  virada: closeYearScreen,
  comeco: firstStepsScreen,
  ajustes: settingsScreen,
  perfil: profileScreen,
  apagar: leaveScreen,
  acessibilidade: readingScreen,
  partes: partsScreen,
  preferencias: preferencesScreen,
  lembretes: remindersScreen,
  agenda: googleAgendaScreen,
  categorias: categoriesScreen,
  dados: dataScreen,
  lixeira: trashScreen,
  novidades: newsScreen,
  ajuda: helpScreen,
};

/**
 * @typedef {object} CycleAccess
 * @property {boolean} isAllowed
 * @property {() => Promise<void>} allow a conta abre de novo, já com o Ciclo
 * @property {(options: { erase: boolean }) => Promise<void>} revoke
 *
 * @typedef {object} OpenAccount
 * @property {any} account
 * @property {any[]} [events] compromissos da agenda
 * @property {import('./agenda.js').ReadEvents | null} [readEvents] busca os compromissos depois que a conta abre
 * @property {((next: any, previous: any) => Promise<any>) | null} [save] grava na nuvem; sem ela, é exemplo
 * @property {((accept: (latest: any) => boolean) => Promise<void>) | null} [refresh] lê a conta de novo
 * @property {(account: any) => void} [onSaved] a conta abriu ou tudo chegou à nuvem
 * @property {ReturnType<typeof import('../data/pending-changes.js').createPendingChanges> | null} [pending]
 * @property {import('./reminders.js').Reminders | null} [reminders] avisos deste aparelho
 * @property {import('./list-sharing.js').Service | null} [sharedLists] listas divididas por convite
 * @property {ReturnType<typeof import('./lock.js').createLock> | null} [lock] trava do aparelho
 * @property {CycleAccess | null} [cycle] a autorização para guardar dados de saúde. Sem ela, é exemplo
 * @property {import('../services/account.js').AccountService} service o que a pessoa faz com a própria conta
 * @property {string} [detail] linha embaixo do nome, no menu da conta
 * @property {(options?: { everywhere?: boolean }) => void} onLeave a pessoa quer sair da conta
 */

/**
 * O que as telas e as folhas podem pedir ao app.
 * @typedef {object} App
 * @property {any} account a conta como está agora
 * @property {any[]} events
 * @property {string} today
 * @property {boolean} hasCycle a área está ligada e autorizada
 * @property {CycleAccess} cycle
 * @property {import('../features/day/describe.js').DayItem[]} items o que é de hoje
 * @property {Set<string>} resolved ids do que foi resolvido nesta visita
 * @property {AbortSignal} signal
 * @property {ReturnType<typeof createAgenda>} agenda
 * @property {import('../services/account.js').AccountService} service
 * @property {(options?: { everywhere?: boolean }) => Promise<boolean>} leave sai da conta, avisando se algo não foi salvo
 * @property {import('./reminders.js').Reminders | null} reminders
 * @property {ReturnType<typeof import('./lock.js').createLock> | null} lock
 * @property {import('./list-sharing.js').ListSharing} sharing
 * @property {() => { today: string, now: Date }} context
 * @property {(key: string) => import('../features/day/describe.js').DayItem | undefined} itemOf
 * @property {(mutate: (draft: any) => void) => () => void} change muda a conta e devolve o desfazer
 * @property {(options?: { fresh?: boolean }) => void} draw redesenha a tela e a folha aberta
 * @property {(options?: { fresh?: boolean }) => void} drawSmoothly o mesmo, com cada item andando até o lugar novo
 * @property {(message: string, undo?: () => void) => void} say aviso curto embaixo
 * @property {(message: string, button: string, onButton: () => void) => void} offer aviso curto com outro botão
 * @property {(message: string, undo: () => void) => void} announce como `say`, contando quanto falta no dia
 * @property {(content: import('./sheet.js').SheetContent) => import('./sheet.js').Sheet} openSheet
 * @property {(key: string) => void} openItem
 * @property {(name: string, data: any) => void} act uma das ações do dia, como `toggle` e `later`
 * @property {(href: string) => void} openPath
 * @property {(id: string, target?: string) => void} openScreen `target` é o que abrir nela: uma lista, um ano
 * @property {() => void} focusCapture
 * @property {() => void} clearCapture o que estava na barra já foi guardado por outro caminho
 * @property {() => Promise<void>} save espera tudo chegar à nuvem, ou falha
 * @property {() => Promise<void>} refresh lê a conta de novo
 * @property {ReturnType<typeof createMoney>} money o que as telas de Finanças abrem
 * @property {() => boolean} isCalm menos movimento
 *
 * @typedef {object} Screen
 * @property {(options: { fresh?: boolean }) => any} draw
 * @property {Record<string, (data: DOMStringMap, target: HTMLElement) => void>} [actions] toques, por `data-action`
 * @property {Record<string, (input: HTMLInputElement) => void>} [inputs] campos enquanto a pessoa escreve, pelo `name`
 * @property {Record<string, (input: HTMLInputElement) => void>} [changes] campos que mudaram, pelo `name`
 * @property {() => void} [submit]
 * @property {() => import('./capture.js').Capture | null} [capture] o que a barra de baixo faz nesta tela
 * @property {() => { accountId?: string }} [dock] a barra de lançar aparece, e o lançamento começa com o que ela devolve
 * @property {boolean} [isWhole] ocupa a página inteira, sem menu
 * @property {() => void} [onOpen] a pessoa pediu esta tela, sem ser pelo voltar
 * @property {() => void} [onShow] a tela apareceu
 * @property {(target: string) => string | void} [show] escolhe o que ela mostra. Pode devolver o endereço
 */

/**
 * Abre o app com uma conta já carregada.
 * @param {HTMLElement} root
 * @param {OpenAccount} source
 */
export function openApp(root, source) {
  const { account, save = null, refresh = null, detail = '', pending = null, onSaved, onLeave } = source;
  const controller = new AbortController();
  const { signal } = controller;
  const view = { screen: '', name: '', photo: '', look: null };
  /** @type {import('./sheet.js').Sheet | null} */
  let sheet = null;
  const state = createAccountState(account, { save, onStatus: drawStatus, onMerge: () => draw() });
  const agenda = createAgenda({
    read: source.readEvents || null,
    initial: source.events,
    onChange: () => draw(),
  });
  const sharing = createListSharing({
    service: source.sharedLists || null,
    onChange: () => draw(),
    onProblem: (message) => showToast(message),
  });
  const context = () => ({ today: currentDay(), now: new Date() });

  /** @type {App} */
  const app = {
    get account() {
      return state.get();
    },
    get events() {
      return agenda.get();
    },
    get today() {
      return currentDay();
    },
    cycle: source.cycle || { isAllowed: true, allow: async () => {}, revoke: async () => {} },
    get hasCycle() {
      const { areas, profile } = state.get().settings;
      return app.cycle.isAllowed && isAreaOn(areas, 'cycle', profile);
    },
    get items() {
      const { resolved, hasCycle } = app;
      return todayItems(state.get(), { ...context(), events: agenda.get(), resolved, hasCycle });
    },
    resolved: new Set(),
    signal,
    agenda,
    service: source.service,
    leave: leaveAccount,
    reminders: source.reminders || null,
    lock: source.lock || null,
    sharing,
    context,
    itemOf: (key) =>
      app.items.find((item) => item.key === key) ||
      itemByKey(state.get(), key, { today: currentDay(), events: agenda.get(), hasCycle: app.hasCycle }),
    change: state.change,
    draw,
    drawSmoothly: (options) => (app.isCalm() || sheet ? draw(options) : slide(() => draw(options))),
    say: (message, undo) => showToast(message, { onButton: undo && (() => undoWith(undo)) }),
    offer: (message, button, onButton) => showToast(message, { button, onButton }),
    announce(message, undo) {
      const { left } = daySummary(app.items);
      showToast(message, {
        onButton: () => undoWith(undo),
        spoken: left ? `${left === 1 ? 'Falta' : 'Faltam'} ${plural(left, 'coisa', 'coisas')} hoje` : 'Dia resolvido',
      });
    },
    openSheet(content) {
      hideToast();
      const opened = openSheet({
        ...content,
        onLink: openPath,
        onClose() {
          if (sheet === opened) sheet = null;
          content.onClose?.();
        },
      });
      sheet = opened;
      return opened;
    },
    openItem(key) {
      const item = app.itemOf(key);
      if (item?.kind === 'review') openPath(hrefOf(item.id));
      else if (item?.kind === 'appointment') openAppointmentSheet(app, item.id);
      else if (item) openItemSheet(app, key);
    },
    act: (name, data) => actions[name](data),
    openPath,
    openScreen(id, target) {
      openPath((target && screens[id].show?.(target)) || hrefOf(id));
    },
    focusCapture: () => capture.focus(),
    clearCapture: () => capture.clear(),
    async save() {
      await state.retry();
      if (state.status().waiting) throw new Error('Ainda falta salvar.');
    },
    refresh: readAgain,
    /** @type {ReturnType<typeof createMoney>} */
    money: null,
    isCalm: () => systemCalm.matches || document.documentElement.dataset.motion === 'reduce',
  };

  app.money = createMoney(app);

  function undoWith(undo) {
    undo();
    app.drawSmoothly();
  }

  root.innerHTML = appShell().s;
  const capture = createCapture(signal);
  /** @type {Record<string, Screen>} */
  const screens = Object.fromEntries(Object.entries(SCREENS).map(([id, create]) => [id, create(app)]));

  function draw({ fresh = false } = {}) {
    if (signal.aborted) return;
    const { settings } = state.get();
    const asked = screenFromLocation(window.location);
    if (!isAreaAvailable(asked.area, settings.profile, settings.areas))
      window.history.replaceState(null, '', hrefOf('hoje'));
    const { id, title } = screenFromLocation(window.location);
    const name = settings.profile.preferredName || settings.profile.name || 'Você';
    const photo = photoOf(settings);
    if (name !== view.name || photo !== view.photo) drawAccount({ name, detail, photo });
    Object.assign(view, { name, photo });
    if (settings.look !== view.look) applyLook(settings.look || {});
    view.look = settings.look;
    keepToasts(settings.prefs.slowNotices === true);
    document.documentElement.toggleAttribute('data-hide-money', settings.prefs.financeValuesHidden === true);
    drawMenu({ items: app.items, settings, current: id, isMei: meiAccounts(state.get().finance).length > 0 });
    const screen = screens[id];
    if (id !== view.screen) screen?.onShow?.();
    drawPage(screen.draw({ fresh }), Boolean(screen.isWhole), id !== view.screen);
    view.screen = id;
    capture.use(id, screen?.capture?.());
    $('#dock').hidden = !screen?.dock;
    if (screen?.dock) $('#bottom-fade').hidden = false;
    document.title = `${title} | aurora`;
    sheet?.redraw();
  }

  const focusOn = (element) => element.focus({ preventScroll: true });
  const pageArea = () => $(screens[view.screen]?.isWhole ? '#whole' : '#page');

  /** Quem estava com o foco no que saiu da tela volta para o título. */
  function drawPage(html, isWhole, isNew) {
    const area = $(isWhole ? '#whole' : '#page');
    const hadFocus = area.contains(document.activeElement);
    $('.app').hidden = isWhole;
    $('#whole').hidden = !isWhole;
    if (isNew) {
      $(isWhole ? '#page' : '#whole').replaceChildren();
      area.innerHTML = html.s;
    } else patch(area, html);
    if (hadFocus && !area.contains(document.activeElement)) $('h1', area)?.focus({ preventScroll: true });
  }

  let shown = null;
  let owed = 0;
  let reported = null;

  /** Sem internet ou com erro, a barra fica no topo até tudo chegar à nuvem. */
  function drawStatus() {
    if (!save || signal.aborted) return;
    const online = navigator.onLine !== false;
    const { waiting, saving, failure } = state.status();
    let isKept = false;
    if (waiting) isKept = Boolean(pending?.keep({ base: state.saved(), mine: state.get() }));
    else pending?.settle();
    const notice = saveNotice({ online, waiting, saving, failure, isKept });
    if (notice?.text !== shown?.text) $('#save-status').innerHTML = notice ? statusBar(notice).s : '';
    // A barra de erro some também quando a mudança foi desfeita. Aí não há o que avisar.
    if (shown && !notice && !shown.retry) showToast(savedMessage(owed));
    owed = saving ? Math.max(owed, waiting) : waiting;
    shown = notice;
    if (saving || waiting || reported === state.saved()) return;
    reported = state.saved();
    onSaved?.(reported);
  }

  const actions = {
    ...dayActions(app),
    retry: () => state.retry(),
    skip: () => $('h1', pageArea())?.focus(),
    'sign-out': leave,
    launch: ({ type }) => app.money.launch({ type, ...screens[view.screen]?.dock?.() }),
    entry: ({ id }) => app.money.openEntry(id),
    about: ({ area }) => openAreaHelp(app, area),
  };

  async function leave(_data, button) {
    // O menu da conta já fechou. No celular, o menu lateral fecha junto.
    const opener = button.closest('#menu.show')
      ? $('.menu-button')
      : button.closest('.account-menu').previousElementSibling;
    Offcanvas.getInstance('#menu')?.hide();
    if (!(await leaveAccount())) opener.focus();
  }

  /** @returns {Promise<boolean>} falso quando a pessoa preferiu ficar para salvar */
  async function leaveAccount(options) {
    if (state.status().saving) await state.retry();
    const { waiting } = state.status();
    if (waiting && (await askInSheet(leaveQuestion(waiting))) !== 'leave') return false;
    onLeave(options);
    return true;
  }

  /** Conta fixa do mês que chegou e hábito que volta da pausa entram sozinhos. */
  function bringUpToDate() {
    if (!save) return;
    const next = structuredClone(state.get());
    if (!catchUp(next, context())) return;
    state.change((draft) => Object.assign(draft, next));
    draw();
  }

  const loadToday = (options) => agenda.load(currentDay(), addDays(currentDay(), AGENDA_DAYS), options);

  /** @returns {Promise<boolean>} se a conta foi lida */
  async function readAccount() {
    if (!refresh) return true;
    const since = state.get();
    try {
      await refresh((latest) => state.replace(latest, since));
      return true;
    } catch (error) {
      console.warn('aurora: a conta não pôde ser lida de novo. O que está na tela continua valendo.', error);
      return false;
    }
  }

  async function readAgain() {
    if (refresh) loadToday({ again: true });
    await readAccount();
  }

  async function openNewVersion() {
    const isNew = await hasNewVersion();
    const isFree = !state.status().waiting && !capture.hasText() && !$('.offcanvas.show');
    if (isNew && isFree && !signal.aborted) window.location.reload();
  }

  /** A pessoa puxou a tela. As agendas e as listas divididas chegam depois, sem segurar o aviso. */
  async function refreshAll() {
    if (navigator.onLine === false) return showToast('Sem internet para atualizar');
    agenda.reload();
    sharing.load({ again: true });
    await state.retry();
    const isRead = await Promise.race([readAccount(), wait(SLOW_READ)]);
    if (signal.aborted) return;
    if (!isRead) return showToast('Não deu para atualizar. Tente de novo.');
    draw();
    if (save) await openNewVersion();
  }

  /** De volta depois de um tempo. A página só recarrega se nada estiver começado nem por salvar. */
  async function comeBack() {
    if (!save) return;
    readAgain();
    if (view.screen === 'listas') sharing.load();
    await openNewVersion();
  }

  function openPath(href) {
    const url = new URL(href, window.location.origin);
    Offcanvas.getInstance('#menu')?.hide();
    sheet?.close();
    if (!isHere(url)) return window.location.assign(url);
    window.history.pushState(null, '', url);
    screens[screenFromLocation(url).id]?.onOpen?.();
    draw();
    window.scrollTo(0, 0);
    ($('[autofocus]', pageArea()) || $('h1', pageArea()))?.focus({ preventScroll: true });
  }

  function openLink(event) {
    const link = event.target.closest('a[data-link]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.button) return false;
    event.preventDefault();
    openPath(link.href);
    return true;
  }

  draw();
  drawStatus();
  bringUpToDate();
  loadToday();
  if (source.sharedLists && account.settings.onboardingComplete) offerInvite(app);

  pullToRefresh(
    { root, page: $('#page'), notice: $('#pull-notice') },
    { onRefresh: refreshAll, isBusy: () => Boolean(sheet || $('.offcanvas.show, .dropdown-menu.show')), signal },
  );
  root.addEventListener(
    'click',
    (event) => {
      if (openLink(event)) return;
      const button = event.target.closest('[data-action]');
      if (!button) return;
      const { action } = button.dataset;
      (screens[view.screen]?.actions?.[action] || actions[action])?.(button.dataset, button);
    },
    { signal },
  );
  for (const [type, handlers] of [
    ['input', 'inputs'],
    ['change', 'changes'],
  ])
    root.addEventListener(
      type,
      ({ target }) => {
        const { pick, key = 'value' } = target.dataset;
        const run = () => {
          if (!pick) return screens[view.screen]?.[handlers]?.[target.name]?.(target);
          if (type !== 'change') return;
          const action = screens[view.screen]?.actions?.[pick] || actions[pick];
          action?.({ ...target.dataset, [key]: target.value }, target);
        };
        if (type === 'change') whenPicked(target, run);
        else run();
      },
      { signal },
    );
  root.addEventListener(
    'submit',
    (event) => {
      event.preventDefault();
      if (event.target.closest('#whole')) screens[view.screen]?.submit?.();
    },
    { signal },
  );
  document.addEventListener(
    'keydown',
    (event) => {
      const isShortcut = event.key === '/' || (event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey));
      const isWriting = event.key === '/' && event.target.matches('input, textarea');
      if (!isShortcut || isWriting || sheet || $('.offcanvas.show')) return;
      event.preventDefault();
      app.openScreen('buscar');
    },
    { signal },
  );
  // No celular o menu é uma janela e precisa de nome. No computador ele faz parte da página.
  const menu = $('#menu');
  menu.addEventListener('show.bs.offcanvas', () => {
    hideToast();
    menu.ariaLabel = 'Menu';
  });
  menu.addEventListener('hidden.bs.offcanvas', () => {
    menu.ariaLabel = null;
    // O Bootstrap devolve o foco ao botão do menu. Se a tela aberta por ele já o pegou, fica com ela.
    const { activeElement } = document;
    if (pageArea().contains(activeElement)) queueMicrotask(() => focusOn(activeElement));
  });
  onHistory(() => {
    sheet?.close();
    draw();
  }, signal);
  // Voltar de um documento pode trazer esta página como ela estava antes.
  window.addEventListener('pageshow', (event) => event.persisted && readAgain(), { signal });
  // As telas que mudam de forma com a largura são desenhadas de novo.
  wide.addEventListener('change', () => draw(), { signal });
  onReminderTap(openPath, signal);
  window.addEventListener('offline', drawStatus, { signal });
  window.addEventListener(
    'online',
    () => {
      state.retry();
      drawStatus();
      agenda.retry();
    },
    { signal },
  );
  window.addEventListener(
    'beforeunload',
    (event) => {
      if (state.status().waiting) event.preventDefault();
    },
    { signal },
  );

  // À meia-noite, ou ao voltar para o app em outro dia, Hoje muda sozinho.
  let shownDay = currentDay();
  let hiddenAt = Date.now();
  // A paisagem, a frase de Hoje e o compromisso que acabou acompanham a hora, também com o app aberto o dia todo.
  const hourState = () => `${dayPart(new Date())} ${app.items.filter(({ ended }) => ended).length}`;
  let shownHour = hourState();
  function followHour() {
    const hour = hourState();
    if (document.hidden || hour === shownHour) return;
    shownHour = hour;
    draw();
  }
  const hourTimer = setInterval(followHour, HOUR_CHECK);
  signal.addEventListener('abort', () => clearInterval(hourTimer), { once: true });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        hiddenAt = Date.now();
        return;
      }
      if (shownDay !== currentDay()) {
        shownDay = currentDay();
        app.resolved.clear();
        draw();
        bringUpToDate();
        loadToday();
      }
      followHour();
      state.retry();
      if (Date.now() - hiddenAt > STALE_AFTER) comeBack();
      else agenda.retry();
    },
    { signal },
  );

  return {
    /** Desliga o app. Devolve o que ficou sem gravar, para juntar se a mesma pessoa entrar de novo. */
    close() {
      controller.abort();
      hideToast();
      sheet?.close();
      Offcanvas.getInstance('#menu')?.hide();
      return state.status().waiting ? { base: state.saved(), mine: state.get() } : null;
    },
    /** Muda a conta por fora das telas. */
    change(mutate) {
      state.change(mutate);
      draw();
    },
  };
}
