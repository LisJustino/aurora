import { $ } from '../utils/dom.js';
import { shiftMonth, today } from '../utils/dates.js';
import { taskCompletedOn } from '../features/planning/task-selection.js';
import { diaryDayLabel, diaryEntryFor, upsertDiaryEntry } from '../features/home/diary.js';
import {
  applyPomodoroSettings,
  nextPomodoroStep,
  normalizePomodoroSettings,
  pausePomodoro,
  POMODORO_CHOICES,
  resumePomodoro,
  switchPomodoroMode,
} from '../features/pomodoro/timer.js';
import {
  countFocusSoFar,
  endPomodoro,
  expandPomodoro,
  openPomodoro,
  pomodoroSettings,
  primePomodoroSound,
  startTicker,
  syncPomodoroAlert,
} from './pomodoro.js';
import { prefersReducedMotion } from '../utils/motion.js';
import { showPwaInstallPrompt } from '../services/pwa-install.js';
import { isWaterHabit } from '../features/habits/model.js';
import { ACTIONS, focusQuickActionsTrigger } from './actions.js';
import { markReleaseNotesSeen, shouldShowReleaseNotes } from '../features/release-notes.js';
import { capturePlaceholder } from '../features/capture/examples.js';
import {
  CONFIRMABLE_ACTIONS,
  confirmInDialog,
  currentCaptureExamples,
  dlgClose,
  dlgDiscardChanges,
  dlgKeepEditing,
  dlgOpen,
  globalSearchResults,
  requestActionConfirmation,
  settleDialogConfirmation,
} from './dialogs.js';
import { newTxDlg } from './finance-dialogs.js';
import { txListHtml } from './finance-view.js';
import {
  commit,
  createTrashRecord,
  deleteTrashEntryPermanently,
  moveRecordsToTrash,
  Persist,
  emptyTrashEntries,
  restoreTrashEntries,
  restoreTrashEntry,
  saveSlicesWithRollback,
  snapshotSlices,
} from './persistence.js';
import { showMoreResults } from './planning.js';
import { applyPwaUpdate, nav, openFinanceQuickAction, render, renderPwaUpdateNotice, renderToast } from './render.js';
import { findTask, openTaskDialog, toast } from './samples-backup.js';
import { setAreaEnabled, vibrateFeedback } from './shell.js';
import { accountSession, S, settingsDraftDirty, settingsView, ui } from './state.js';
import {
  filterTrashEntries,
  isTrashExpired,
  sortTrashEntriesByExpiry,
  trashEntryDisplay,
} from '../features/trash/model.js';
import { finMonthOf } from './finance-period.js';

// A pessoa abriu ou fechou o aviso de Novidades: guarda na conta que ela viu até a última entrega.
// Abrir o app não basta, porque a atualização automática recarrega a página logo depois de abrir
// e o aviso pode estar atrás de outros avisos do Início.
async function confirmReleaseNotesSeen() {
  if (!accountSession?.user?.id || !shouldShowReleaseNotes(S.settings)) return;
  const snapshot = snapshotSlices(['settings']);
  if (!markReleaseNotesSeen(S.settings)) return;
  if (!saveSlicesWithRollback(['settings'], snapshot, false, 'a confirmação das novidades')) return;
  await Persist.flush();
}

export const GENERAL_ACTIONS = {
  'footer-scroll-top': () => {
    if (prefersReducedMotion(settingsView().look.reduceMotion)) {
      window.scrollTo(0, 0);
      return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },
  'pwa-install': () => {
    showPwaInstallPrompt();
  },
  'pwa-update-dismiss': () => {
    ui.pwaUpdateDismissed = true;
    renderPwaUpdateNotice();
  },
  'pwa-update-apply': () => {
    void applyPwaUpdate();
  },
  'reload-app': () => {
    const hasUnsavedChanges =
      settingsDraftDirty() || Boolean(ui.profileDraft) || Boolean(ui.dlg?.dirty) || ui.persistFailed.size > 0;
    if (!hasUnsavedChanges) return window.location.reload();
    void confirmInDialog(
      'Há alterações que ainda não foram salvas. Recarregar pode descartá-las. Deseja continuar?',
    ).then((confirmed) => {
      if (confirmed) window.location.reload();
    });
  },
  'transactions-show-more': () => showMoreResults('transactions', '#tx-results', txListHtml),
  'quick-actions-toggle': () => {
    const opening = !ui.quickActionsOpen;
    ui.quickActionsOpen = opening;
    render();
    requestAnimationFrame(() => {
      const target = opening ? document.querySelector('#quick-actions-menu button') : null;
      if (target) target.focus({ preventScroll: true });
      else focusQuickActionsTrigger();
    });
  },
  'quick-action-habit': () => {
    ui.quickActionsOpen = false;
    ACTIONS['habit-new']();
  },
  'quick-action-expense': () => {
    openFinanceQuickAction(() => newTxDlg('out'));
  },
  'quick-action-transaction': () => {
    openFinanceQuickAction(() => newTxDlg('out'));
  },
  'quick-action-finance': (el) => {
    const kind = el.dataset.kind;
    openFinanceQuickAction(() => newTxDlg(kind === 'card' ? 'out' : kind, kind === 'card'));
  },
  'quick-action-account': () => {
    openFinanceQuickAction(() => ACTIONS['acct-new']());
  },
  'areas-nav-open': (_, event) => {
    event.preventDefault();
    nav('config?section=areas-navigation');
  },
  'release-strip-dismiss': () => {
    ui.releaseStrip = false;
    void confirmReleaseNotesSeen();
    render();
  },
  // Avisos do Início: um por vez. Fechar tira o aviso até amanhã; "+N avisos" mostra o seguinte.
  'home-notice-close': (el) => {
    const id = el.dataset.id;
    if (id === 'release') {
      ui.releaseStrip = false;
      void confirmReleaseNotesSeen();
    }
    ui.homeNotices = { ...ui.homeNotices, dismissed: [...new Set([...ui.homeNotices.dismissed, id])] };
    render();
    requestAnimationFrame(() =>
      document.querySelector('.home-notice a, .home-notice button')?.focus({ preventScroll: true }),
    );
  },
  'home-arrange-open': () => dlgOpen('home-arrange', {}),
  // Check-in da manhã: cada resposta já fica salva no registro do dia (daily_checkins).
  'checkin-answer': (el) => {
    const field = el.dataset.field;
    const value = el.dataset.v;
    const allowed = { energy: ['low', 'medium', 'high'], time: ['30m', '2h', 'day'] };
    if (!allowed[field]?.includes(value)) return;
    saveCheckin((record) => {
      record[field] = value;
    });
  },
  // Diário de hoje: o texto salva sozinho (input com espera curta e change ao sair do campo).
  'diary-text': (el) => saveDiaryText(el, true),
  'diary-type': (el) => {
    clearTimeout(diaryTimer);
    diaryTimer = setTimeout(() => saveDiaryText(el, false), 900);
  },
  'diary-mood': (el) => {
    const mood = Number(el.dataset.v);
    const current = diaryEntryFor(S.diary, today());
    saveDiary({ mood: current?.mood === mood ? null : mood }, true);
  },
  'diary-prompt': () => {
    ui.diaryPrompt = (Number.isInteger(ui.diaryPrompt) ? ui.diaryPrompt : 0) + 1;
    render();
    requestAnimationFrame(() => document.querySelector('#diary-text')?.focus({ preventScroll: true }));
  },
  'diary-reveal': () => {
    ui.diaryRevealed = today();
    render();
    requestAnimationFrame(() => document.querySelector('#diary-text')?.focus({ preventScroll: true }));
  },
  'diary-list-open': () => dlgOpen('diary-list', {}),
  // Início: "Escolher as 3 do dia" abre o Meu dia do Planejar.
  'home-open-my-day': () => {
    ui.planView = 'dia';
    nav('planejar');
  },
  // Registro de um toque: sintoma de hoje no Ciclo, sem sair do Início.
  'home-symptom': () => {
    ui.cycDay = today();
    ACTIONS['cyc-open']();
  },
  // Pomodoro: "Foco" no "+", "Focar com pomodoro" no menu da tarefa e toque longo na tarefa.
  'pomodoro-open': (el) => openPomodoro(render, el?.dataset?.id || ''),
  'pomodoro-expand': () => expandPomodoro(render),
  // Minimizar: o relógio continua andando e vira um selo no topo.
  'pomodoro-minimize': () => {
    ui.dlg = null;
    render();
    startTicker(render);
    requestAnimationFrame(() => document.getElementById('pomodoro-pill')?.focus({ preventScroll: true }));
  },
  'pomodoro-end': () => endPomodoro(render),
  'pomodoro-toggle': () => {
    if (!ui.pomodoro) return;
    if (ui.pomodoro.running) {
      countFocusSoFar();
      ui.pomodoro = pausePomodoro(ui.pomodoro);
    } else {
      primePomodoroSound();
      ui.pomodoro = resumePomodoro(ui.pomodoro);
    }
    render();
    startTicker(render);
  },
  'pomodoro-skip': () => {
    if (!ui.pomodoro) return;
    countFocusSoFar();
    primePomodoroSound();
    ui.pomodoro = nextPomodoroStep(ui.pomodoro);
    render();
    startTicker(render);
  },
  'pomodoro-mode': (el) => {
    if (!ui.pomodoro) return;
    countFocusSoFar();
    primePomodoroSound();
    ui.pomodoro = switchPomodoroMode(ui.pomodoro, el.dataset.v);
    render();
    startTicker(render);
  },
  'pomodoro-settings-toggle': () => {
    if (ui.dlg?.type !== 'pomodoro') return;
    ui.dlg.d = { ...ui.dlg.d, settings: !ui.dlg.d.settings };
    render();
  },
  // Tempos do seu jeito: ficam nas preferências da conta e valem a partir da próxima rodada.
  'pomodoro-setting': (el) => {
    const key = el.dataset.k;
    const current = pomodoroSettings();
    let value;
    if (key === 'sound') value = !current.sound;
    else if (POMODORO_CHOICES[key]) value = Number(el.dataset.v);
    else return;
    const next = normalizePomodoroSettings({ ...current, [key]: value });
    S.settings.prefs.pomodoro = next;
    if (ui.pomodoro) ui.pomodoro = applyPomodoroSettings(ui.pomodoro, next);
    syncPomodoroAlert();
    commit('settings');
  },
  'diary-day-open': (el) => {
    if (ui.dlg?.type === 'diary-list') ui.dlg.d = { ...ui.dlg.d, day: el.dataset.v };
    render();
  },
  // Apagar um dia do Diário: vai para a lixeira por 30 dias, com Desfazer na hora.
  'diary-day-delete': (el) => {
    const day = el.dataset.v;
    const entry = diaryEntryFor(S.diary, day);
    if (!entry) return toast('Este dia do Diário não está mais disponível.', 'info');
    const trashed = moveRecordsToTrash(
      `Diário: ${diaryDayLabel(day, today())}`,
      [createTrashRecord('diary', day, S.diary.indexOf(entry), entry)],
      ['diary'],
      () => {
        S.diary = S.diary.filter((item) => item.date !== day);
        if (ui.dlg?.type === 'diary-list') ui.dlg.d = { ...ui.dlg.d, day: '' };
      },
    );
    if (!trashed) return;
    render();
    toast('Dia do Diário movido para a lixeira.', 'action', () => restoreTrashEntry(trashed.id));
  },
  'diary-day-back': () => {
    if (ui.dlg?.type === 'diary-list') ui.dlg.d = { ...ui.dlg.d, day: '' };
    render();
  },
  'checkin-dismiss': () =>
    saveCheckin((record) => {
      record.dismissed = true;
    }),
  'home-notice-next': () => {
    ui.homeNotices = { ...ui.homeNotices, index: ui.homeNotices.index + 1 };
    render();
    requestAnimationFrame(() =>
      document.querySelector('.home-notice-more, .home-notice a, .home-notice button')?.focus({ preventScroll: true }),
    );
  },
  'release-notes-open': () => {
    ui.releaseStrip = false;
    void confirmReleaseNotesSeen();
    dlgOpen('release-notes');
  },
  'first-steps-dismiss': async () => {
    if (!(await confirmInDialog('Dispensar o cartão “Comece em 3 passos”? Ele não aparecerá novamente.'))) return;
    const snapshot = snapshotSlices(['settings']);
    S.settings.prefs.firstStepsDismissed = true;
    S.settings.prefs.firstStepsStarted = true;
    if (!saveSlicesWithRollback(['settings'], snapshot, false, 'a dispensa dos primeiros passos')) return;
    render();
  },
  'feedback-prompt-dismiss': () => {
    ui.feedbackPromptVisible = false;
    render();
  },
  'finance-values-toggle': () => {
    S.settings.prefs.financeValuesHidden = !S.settings.prefs.financeValuesHidden;
    ui.financeValuesHidden = S.settings.prefs.financeValuesHidden;
    commit('settings');
  },
  'finance-week-day': (el) => {
    const day = el.dataset.day;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '')) return;
    ui.financeWeekDay = day;
    render();
    document.getElementById(`finance-week-day-${day}`)?.focus({ preventScroll: true });
  },
  'finance-trend-range': (el) => {
    ui.financeTrendRange = el.dataset.v === 'month' ? 'month' : '7d';
    render();
    document
      .querySelector(`[data-action="finance-trend-range"][data-v="${ui.financeTrendRange}"]`)
      ?.focus({ preventScroll: true });
  },
  // O "+": abre a folha só com o campo de escrever.
  'capture-open': () => {
    ui.quickActionsOpen = false;
    ui.captureAdded = [];
    dlgOpen('capture', {});
    startCapturePlaceholderRotation();
  },
  // Exemplo tocado numa tela vazia: abre o "+" já com o texto e a prévia, sem salvar.
  'capture-open-with': (el) => {
    const text = el.dataset.v || '';
    ACTIONS['capture-open']();
    requestAnimationFrame(() => {
      const input = $('#capture-input');
      if (!input) return;
      input.value = text;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.focus({ preventScroll: true });
    });
  },
  // Botões "nesta tela" do "+".
  'capture-water': (el) => {
    const before = S.water.length;
    ACTIONS['quick-action-water']?.(el);
    if (ui.dlg?.type === 'capture' && S.water.length > before) {
      ui.captureAdded = ['Água: 250 mL registrados.', ...(ui.captureAdded || [])].slice(0, 3);
      render();
    }
  },
  'capture-diary': () => {
    ui.dlg = null;
    ui.diaryRevealed = today();
    nav('inicio');
    requestAnimationFrame(() => {
      const field = document.querySelector('#diary-text');
      if (!field) return toast('O Diário está escondido no Início. Mostre em Organizar o Início.', 'info');
      field.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      // No celular o teclado só abre quando a pessoa toca no campo.
      if (!window.matchMedia?.('(pointer: coarse)').matches) field.focus({ preventScroll: true });
    });
  },
  'capture-list-item': () => {
    ui.dlg = null;
    render();
    requestAnimationFrame(() => {
      const field = document.querySelector('#planning-list-item-title');
      field?.scrollIntoView({ block: 'center' });
      if (!window.matchMedia?.('(pointer: coarse)').matches) field?.focus({ preventScroll: true });
    });
  },
  // Chip de exemplo: preenche o campo e mostra a prévia, sem salvar.
  'capture-example': (el) => {
    const input = $('#capture-input');
    if (!input) return;
    input.value = el.dataset.v || '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus({ preventScroll: true });
  },
  // Itens do menu em folha (celular): fecha a folha e troca de tela.
  'app-menu-go': (el, event) => {
    const route = el?.dataset.route;
    if (!route) return;
    event?.preventDefault();
    // Fecha a folha sem voltar no histórico: a tela nova ocupa a entrada da folha. Com dlgClose() antes do nav,
    // o "voltar" da folha chegava depois e desfazia a navegação (Ajustes não abria no iPhone).
    ui.dlg = null;
    nav(route);
  },
  'search-open': (el) => {
    el?.closest('details')?.removeAttribute('open');
    dlgOpen('search', { query: '' });
  },
  'search-filter': (el) => {
    if (ui.dlg?.type !== 'search') return;
    ui.dlg.d.filter = el.dataset.v || 'all';
    render();
  },
  'search-clear': () => {
    if (ui.dlg?.type !== 'search') return;
    ui.dlg.d.query = '';
    render();
    requestAnimationFrame(() => $('#f0')?.focus({ preventScroll: true }));
  },
  'search-quick-task': (el) => {
    ACTIONS.toggle?.(el);
    const results = $('#global-search-results');
    if (results && ui.dlg?.type === 'search') results.innerHTML = globalSearchResults(ui.dlg.d.query || '').s;
  },
  'search-quick-tx': (el) => {
    ACTIONS['tx-paid']?.(el);
    const results = $('#global-search-results');
    if (results && ui.dlg?.type === 'search') results.innerHTML = globalSearchResults(ui.dlg.d.query || '').s;
  },
  'search-result': (el) => {
    const query = ui.dlg?.d.query || '';
    ui.dlg = null;
    if (el.dataset.kind === 'action') {
      if (el.dataset.command === 'new-task') {
        openTaskDialog();
        return;
      }
      if (el.dataset.command.startsWith('go:')) {
        nav(el.dataset.command.slice(3));
        return;
      }
      if (el.dataset.command === 'add-water') {
        const habit = S.habits.find((item) => isWaterHabit(item) && item.status === 'active');
        if (!habit) return toast('Não há um hábito de água ativo para registrar.', 'info');
        ui.openDetails[`hab-${habit.id}`] = true;
        nav('habitos');
        requestAnimationFrame(() => document.getElementById(`water-amount-${CSS.escape(habit.id)}`)?.focus());
        return;
      }
    }
    if (el.dataset.kind === 'task') {
      const task = findTask(el.dataset.id);
      if (!task) return toast('Esta tarefa não está mais disponível.', 'info');
      if (task.list) {
        ui.planView = 'listas';
        ui.listsTab = 'minhas';
        ui.taskListName = task.list;
        ui.taskListOpen = true;
        nav('planejar');
        return;
      }
      ui.planView = 'lista';
      ui.filters.f = task.done && !taskCompletedOn(task, today()) ? 'historico' : 'todas';
      ui.filters.q = task.title || query;
      nav('planejar');
      return;
    }
    if (el.dataset.kind === 'annual-goal') {
      const [year] = String(el.dataset.id || '').split(':');
      if (!year || !S.settings.prefs.annualPlans?.[year])
        return toast('Esta conquista não está mais disponível.', 'info');
      ui.planView = 'anual';
      ui.annualYear = year;
      nav('planejar');
      return;
    }
    if (el.dataset.kind === 'account') {
      if (!S.finance.accounts.some((account) => account.id === el.dataset.id))
        return toast('Esta conta não está mais disponível.', 'info');
      ui.finTab = 'contas';
      nav('financas');
      return;
    }
    if (el.dataset.kind === 'finance-goal') {
      if (!S.finance.goals.some((goal) => goal.id === el.dataset.id))
        return toast('Este objetivo não está mais disponível.', 'info');
      ui.finTab = 'planejamento';
      ui.finPlanTab = 'objetivos';
      nav('financas');
      return;
    }
    if (el.dataset.kind === 'habit') {
      if (!S.habits.some((habit) => habit.id === el.dataset.id))
        return toast('Este hábito não está mais disponível.', 'info');
      nav('habitos');
      return;
    }
    if (el.dataset.kind === 'water') {
      nav('habitos');
      return;
    }
    if (el.dataset.kind === 'diary') {
      if (!S.diary.some((entry) => entry.date === el.dataset.id))
        return toast('Este dia do Diário não está mais disponível.', 'info');
      if (el.dataset.id === today()) {
        ui.diaryRevealed = today();
        nav('inicio');
        return;
      }
      render();
      dlgOpen('diary-list', { day: el.dataset.id });
      return;
    }
    if (el.dataset.kind === 'cycle') {
      if (!S.cycleLog[el.dataset.id]) return toast('Este registro do ciclo não está mais disponível.', 'info');
      ui.cycDay = el.dataset.id;
      ui.calMonth = el.dataset.id.slice(0, 7);
      nav('ciclo');
      return;
    }
    const transaction = S.finance.tx.find((item) => item.id === el.dataset.id);
    if (!transaction) return toast('Este lançamento não está mais disponível.', 'info');
    ui.finMonth = finMonthOf(transaction.date);
    ui.finTab = 'lancamentos';
    ui.finFilter = 'todos';
    ui.finQ = transaction.desc || transaction.category || query;
    ui.finFiltersOpen = true;
    nav('financas');
  },
  'trash-restore': (el) => {
    if (restoreTrashEntry(el.dataset.id)) vibrateFeedback('success');
  },
  'trash-delete-permanent': (el) => {
    const id = el.dataset.id;
    const entry = S.settings.prefs.trash.find((item) => item.id === id);
    if (!entry) return;
    const info = trashEntryDisplay(entry);
    if (ui.confirmedAction !== 'trash-delete-permanent') {
      return requestActionConfirmation(
        'trash-delete-permanent',
        { id },
        'Excluir permanentemente?',
        `“${info.title}” será removido da lixeira e não poderá ser recuperado.`,
        'Excluir permanentemente',
      );
    }
    if (deleteTrashEntryPermanently(id)) vibrateFeedback('light');
  },
  'trash-restore-all': () => {
    const active = sortTrashEntriesByExpiry(S.settings.prefs.trash.filter((entry) => !isTrashExpired(entry)));
    const filtered = filterTrashEntries(active, { category: ui.trashFilter, query: ui.trashQuery });
    if (!filtered.length) return;
    const isFiltered = filtered.length < active.length;
    if (filtered.length > 1 && ui.confirmedAction !== 'trash-restore-all') {
      return requestActionConfirmation(
        'trash-restore-all',
        {},
        isFiltered ? 'Restaurar itens filtrados?' : 'Restaurar toda a lixeira?',
        `${filtered.length} itens serão restaurados para suas áreas de origem.`,
        'Restaurar itens',
      );
    }
    const result = restoreTrashEntries(filtered.map((entry) => entry.id));
    if (result.restored) vibrateFeedback('success');
  },
  'trash-empty': () => {
    const active = sortTrashEntriesByExpiry(S.settings.prefs.trash.filter((entry) => !isTrashExpired(entry)));
    const filtered = filterTrashEntries(active, { category: ui.trashFilter, query: ui.trashQuery });
    if (!filtered.length) return;
    const isFiltered = filtered.length < active.length;
    if (ui.confirmedAction !== 'trash-empty') {
      return requestActionConfirmation(
        'trash-empty',
        {},
        isFiltered ? 'Apagar os itens filtrados?' : 'Esvaziar a lixeira?',
        isFiltered
          ? `${filtered.length === 1 ? 'O item exibido será apagado' : `Os ${filtered.length} itens exibidos serão apagados`} para sempre. Não dá para recuperar depois.`
          : `${active.length === 1 ? 'O item da lixeira será apagado' : `Os ${active.length} itens da lixeira serão apagados`} para sempre. Não dá para recuperar depois.`,
        isFiltered ? 'Apagar os filtrados' : 'Esvaziar a lixeira',
      );
    }
    const removed = emptyTrashEntries(isFiltered ? filtered.map((entry) => entry.id) : null);
    if (removed) vibrateFeedback('light');
  },
  'trash-filter': (el) => {
    const category = el.dataset.trashCategory || 'all';
    if (ui.trashFilter === category) return;
    ui.trashFilter = category;
    render();
    requestAnimationFrame(() => {
      document.querySelector(`.trash-filter-pill[data-trash-category="${category}"]`)?.focus({ preventScroll: true });
    });
  },
  'trash-search-clear': () => {
    ui.trashQuery = '';
    ui.trashFilter = 'all';
    render();
    requestAnimationFrame(() => {
      $('#trash-search')?.focus({ preventScroll: true });
    });
  },
  'enable-area': (el) => {
    if (setAreaEnabled(S.settings, el.dataset.area, true)) commit('settings');
  },
  undo: () => {
    const u = ui.toast && ui.toast.undo;
    ui.toast = null;
    if (u) u();
    renderToast();
  },
  'action-confirm-cancel': () => dlgClose(),
  'confirmation-cancel': () => settleDialogConfirmation(false),
  'confirmation-accept': () => settleDialogConfirmation(true),
  'action-confirm-accept': () => {
    const d = ui.dlg?.type === 'action-confirm' ? ui.dlg.d : null;
    if (!d || !CONFIRMABLE_ACTIONS.has(d.action) || !ACTIONS[d.action]) {
      console.error('Aurora: confirmação de ação inválida.');
      ui.confirmPrevious = null;
      ui.dlg = null;
      render();
      toast('Não foi possível concluir esta ação.', 'info');
      return;
    }
    const { action, data } = d;
    ui.confirmPrevious = null;
    ui.dlg = null;
    render();
    ui.confirmedAction = action;
    try {
      ACTIONS[action]({ dataset: data });
    } finally {
      ui.confirmedAction = null;
    }
  },
  'dlg-close': () => dlgClose(),
  'dlg-keep': () => dlgKeepEditing(),
  'dlg-discard': () => dlgDiscardChanges(),
  'nav-collapse': () => {
    ui.navCollapsed = !ui.navCollapsed;
    render();
    document.querySelector('.nav-collapse-toggle')?.focus({ preventScroll: true });
  },
  skip: (el, e) => {
    e.preventDefault();
    const m = $('#main');
    if (m) {
      m.focus();
      m.scrollIntoView();
    }
  },
  'cal-month': (el) => {
    ui.calMonth = shiftMonth(ui.calMonth, Number(el.dataset.n));
    render();
  },
};

// O texto de fundo do "+" troca de exemplo a cada 3 s enquanto o campo está vazio; para quando a folha fecha.
let capturePlaceholderTimer = 0;
function startCapturePlaceholderRotation() {
  clearInterval(capturePlaceholderTimer);
  let index = 0;
  capturePlaceholderTimer = setInterval(() => {
    const input = document.querySelector('#capture-input');
    if (!input || ui.dlg?.type !== 'capture') {
      clearInterval(capturePlaceholderTimer);
      return;
    }
    if (input.value) return;
    const examples = currentCaptureExamples();
    index = (index + 1) % examples.length;
    input.placeholder = capturePlaceholder(examples[index]);
  }, 3000);
}

let diaryTimer = null;
function saveDiaryText(el, shouldRender) {
  clearTimeout(diaryTimer);
  const text = String(el.value || '');
  if ((diaryEntryFor(S.diary, today())?.text || '') === text) return;
  // Quem está escrevendo continua vendo o texto mesmo depois de salvo.
  ui.diaryRevealed = today();
  saveDiary({ text }, shouldRender);
}
function saveDiary(patch, shouldRender) {
  const snapshot = snapshotSlices(['diary']);
  S.diary = upsertDiaryEntry(S.diary, today(), patch);
  const saved = saveSlicesWithRollback(['diary'], snapshot, shouldRender, 'o diário de hoje');
  // Enquanto a pessoa escreve a tela não é redesenhada: o aviso de salvo muda sozinho.
  if (saved !== false && !shouldRender) {
    const status = document.querySelector('.home-diary-status');
    if (status) {
      status.classList.add('is-saved');
      status.querySelector('.home-diary-status-text').textContent = 'Salvo';
    }
  }
}

function saveCheckin(update) {
  const day = today();
  const snapshot = snapshotSlices(['checkins']);
  const list = Array.isArray(S.checkins) ? [...S.checkins] : [];
  const index = list.findIndex((item) => item.date === day);
  const record =
    index >= 0 ? { ...list[index] } : { date: day, energy: null, time: null, dismissed: false, deferred: [] };
  update(record);
  if (index >= 0) list[index] = record;
  else list.push(record);
  S.checkins = list;
  if (!saveSlicesWithRollback(['checkins'], snapshot, true, 'o check-in de hoje')) return;
  render();
}
