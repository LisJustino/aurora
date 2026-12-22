import { voiced } from '../utils/voice.js';
import { $ } from '../utils/dom.js';
import { dk, today } from '../utils/dates.js';
import { isPlainObject } from '../core/data-integrity.js';
import { createToastController } from '../features/feedback/toast.js';
import { normalizeProfileAppearance, PROFILE_APPEARANCE_DEFAULT } from '../features/profile/model.js';
import { defaultHomeModes, defaultHomeShortcuts } from '../features/home/personalization.js';
import { LOOK_DEFAULT } from '../features/appearance/palettes.js';
import { DEFAULT_MENU_ORDER, DEFAULT_VISIBLE_MENU_ITEMS } from '../features/navigation/menu.js';
import { DEF_LISTS, defaultHomeLayout, defCats, preserveCopyTerms, SEX } from './core.js';
import { REMINDER_DEFAULTS } from '../features/reminders/plan.js';
import { normalizeSettings } from './state-validation.js';
import { financeMonthOf } from '../features/finance/period.js';

const stateHooks = {
  render: () => {},
  saveSlices: () => false,
  flush: async () => false,
  hasPendingSnapshot: () => false,
};
export function registerStateHooks(hooks) {
  Object.assign(stateHooks, hooks);
}
export function requestRender() {
  stateHooks.render();
}
export function showToast(msg, tone, undo, minDuration) {
  toastController.show(voiced(msg), tone, undo, minDuration);
}

// Estado do app. Validação dos dados em state-validation.js e categorias em state-categories.js.

export {
  normalizeSettings,
  currentProfileAge,
  isText,
  isNonEmptyText,
  isFiniteValue,
  isSafeInteger,
  isValidTask,
  isValidCycleLog,
  isValidTrashEntry,
  normalizeSlice,
} from './state-validation.js';
export {
  weekStartDay,
  plannedTasks,
  allTags,
  categoryEntries,
  topCategoryNames,
  categoryMatch,
  catNames,
  catInfo,
} from './state-categories.js';

export const defaults = () => ({
  tasks: [],
  habits: [],
  settings: {
    profile: { name: '', preferredName: '', sex: '', age: null, weightKg: null, heightCm: null },
    areas: { finances: false, gym: false, water: false, cycle: false, habits: false },
    theme: 'rose',
    look: { ...LOOK_DEFAULT },
    lists: DEF_LISTS.map((x) => ({ ...x })),
    cats: defCats(),
    weightTracking: false,
    onboardingComplete: false,
    introSeen: false,
    prefs: {
      waterGoalMl: 2000,
      vibrationEnabled: true,
      confirmDelete: true,
      financeValuesHidden: false,
      financeDueReminderDays: 2,
      financeDueDismissedDay: null,
      cycleDiscreet: false,
      backupReminderSnoozedUntil: null,
      birthday: null,
      birthdayCorrectionUsed: false,
      areaTutorialsSeen: [],
      firstStepsDismissed: false,
      firstStepsDismissedVersion: 0,
      firstStepsStarted: false,
      menuOrder: [...DEFAULT_MENU_ORDER],
      visibleMenuItems: [...DEFAULT_VISIBLE_MENU_ITEMS],
      homeLayout: defaultHomeLayout(),
      homeMode: 'overview',
      homeModes: defaultHomeModes(),
      homeShortcuts: defaultHomeShortcuts(),
      homeMessage: '',
      areaColors: {},
      profileAppearance: { ...PROFILE_APPEARANCE_DEFAULT },
      annualPlans: {},
      financeCategoryRules: [],
      financeBudgetSettings: {},
      lastBackup: null,
      feedbackPromptNextAt: null,
      sample: false,
      weeklyReviewReminder: false,
      reminders: { ...REMINDER_DEFAULTS },
      weeklyReflection: null,
      weekPlan: null,
      trash: [],
    },
  },
  water: [],
  gym: { templates: [], logs: [] },
  finance: { accounts: [], tx: [], budgets: {}, goals: [], recurring: [] },
  cycle: [],
  cycleLog: {},
  weight: [],
  // Check-in da manhã (tabela daily_checkins): energia e tempo livre de cada dia.
  checkins: [],
  // Diário de hoje (tabela diary_entries): uma entrada por dia, com texto, humor de 1 a 5 e foto opcional.
  diary: [],
});
export const SLICES = Object.keys(defaults());
export let S = defaults();
export let accountSession = null;
export let releaseNoticePending = false;
export let pwaRegistration = null;
export let pwaReloading = false;
export let pwaApplying = false;
export let pwaUpdateAutoBlocked = false;
export let pwaSupportPromise = null;
export const syncState = {
  pending: new Set(),
  failed: new Set(),
  conflicts: new Set(),
};
export const ui = {
  // Ponto dourado: ids de tarefas, lançamentos e hábitos ainda não enviados (preenchido a cada desenho).
  unsynced: null,
  preview: false,
  demo: false,
  feedbackPromptVisible: false,
  feedbackPromptScheduleAttempted: false,
  dragId: null,
  quickActionsOpen: false,
  lookMenuOpen: false,
  // O que entrou agora pela folha do "+" (até 3 frases), para anotar várias coisas seguidas.
  captureAdded: [],
  planView: 'hoje',
  // Preparar a semana: passo aberto e rascunho das escolhas (só vira mudança ao fechar a semana).
  prepStep: 1,
  weekPrep: null,
  planSearchOpen: false,
  reviewKind: 'semana',
  reviewKey: '',
  taskListName: '',
  taskListOpen: false,
  creatingTaskList: false,
  listDoneOpen: true,
  listQuery: '',
  listFilter: 'all',
  listFolder: 'all',
  listsTab: 'minhas',
  listTemplateCategory: 'all',
  listTemplateOpen: '',
  // Em dezembro o plano já abre no ano seguinte; o ano que está acabando continua no seletor.
  annualYear: String(Math.max(2026, Number(today().slice(0, 4)) + (today().slice(5, 7) === '12' ? 1 : 0))),
  annualEditingGoalId: '',
  annualGoalFormOpen: false,
  annualGoalQuarter: '',
  annualGoalDraft: null,
  annualSeg: 'metas',
  annualIdeaCategory: 'all',
  annualIdeaQuery: '',
  taskCal: dk().slice(0, 7),
  taskDay: dk(),
  googleCalendar: {
    status: 'disconnected',
    accounts: [],
    error: '',
    requestId: 0,
    restoring: false,
    restoreFailed: false,
  },
  habitMonth: today().slice(0, 7),
  habitTab: 'hoje',
  // Semana no céu: semana mostrada na grade (−3 a +1) e modo de toque (mark/skip/correct).
  habitWeekOffset: 0,
  habitGridMode: 'mark',
  // Empilhar hábitos: sugestões dispensadas hoje (só nesta sessão).
  habitStackDismissed: {},
  habitHistoryId: '',
  habitWeekOpen: {},
  waterOther: false,
  cycFeel: '',
  bemTab: 'diario',
  bemDiarioSub: 'escrever',
  bemCicloSub: 'resumo',
  habitSuggestions: null,
  habitIdeaCategory: 'all',
  habitIdeaTag: 'all',
  habitIdeasExpanded: false,
  habitIdeaOpen: '',
  navCollapsed: false,
  profileDraft: null,
  profileSaving: false,
  profileImageBusy: false,
  settingsDraft: null,
  settingsDraftBase: null,
  settingsMenuOpen: false,
  settingsSaving: false,
  route: 'inicio',
  status: 'local',
  toast: null,
  dlg: null,
  dlgPending: null,
  confirmPrevious: null,
  confirmResolver: null,
  confirmedAction: null,
  returnDialog: null,
  focusActive: false,
  financeValuesHidden: false,
  financeWeekDay: '',
  settingsTab: '',
  settingsQuery: '',
  releaseStrip: false,
  releaseNotes: null,
  // Início: avisos fechados hoje (chave do dia + ids) e qual aviso está à mostra.
  homeNotices: { day: '', dismissed: [], index: 0 },
  // Diário: texto mostrado nesta sessão (chave do dia) e a pergunta pedida.
  diaryRevealed: '',
  // Planejar: dia escolhido nos selos da semana.
  planDay: '',
  // Hoje: captura "Adicionar num toque", filtro das listas, escolha do foco,
  // modo do timer e o timer livre (só na memória; some ao fechar).
  planCapture: { title: '', day: '', withTime: false, time: '', timeTouched: false, duration: 30 },
  planDayFilter: '',
  planFocusPicking: false,
  homeReorder: false,
  diaryPrompt: null,
  trashFilter: 'all',
  trashQuery: '',
  pwaUpdateAvailable: false,
  pwaUpdateDismissed: false,
  exploreNoticeDismissed: false,
  filters: { f: 'todas', q: '', sort: 'prazo' },
  // Mês das Finanças: sem escolha, segue o mês atual (que pode começar no dia do salário).
  finMonthChosen: '',
  get finMonth() {
    return this.finMonthChosen || financeMonthOf(today(), S.settings?.prefs?.financeMonthStartDay);
  },
  set finMonth(value) {
    this.finMonthChosen = value || '';
  },
  finTab: 'resumo',
  finResumoTab: 'geral',
  finReportTab: 'resumo',
  finViewMode: 'lista',
  finCalDay: '',
  finTag: '',
  finFlowRange: '6m',
  finForecastDays: 30,
  finForecastExpanded: false,
  finNextMonthAll: false,
  finScope: (() => {
    try {
      return localStorage.getItem('aurora-fin-scope') || 'all';
    } catch {
      return 'all';
    }
  })(),
  finBudgetQ: '',
  finInvoiceShift: {},
  finYear: null,
  finReserveMonths: 6,
  finFilter: 'todos',
  finAcc: '',
  finQ: '',
  finCat: '',
  repKind: 'out',
  repAcc: '',
  repCat: '',
  repBasis: 'competence',
  calMonth: dk().slice(0, 7),
  cycSymptomFilter: '',
  cycleLogSearch: '',
  openDetails: {},
  persistFailed: new Set(),
  persistError: '',
  persistBlocked: new Set(),
  offlineConflict: null,
  integrityIssues: {},
  legacyImport: {
    step: 'start',
    browserData: null,
    discovery: null,
    error: '',
    busy: false,
    completed: false,
    cleanup: null,
    cleanupConfirmed: false,
  },
};
ui.habitCelebrationDay = '';
export const toastController = createToastController({
  readToast: () => ui.toast,
  writeToast: (toast) => {
    ui.toast = toast;
  },
  getContext: () => ({ top: Boolean(ui.dlg || ui.quickActionsOpen) }),
  getOverride: () => {
    if (Object.keys(ui.integrityIssues).length) {
      return 'Alguns dados estão num formato que o Aurora não reconhece, então ele parou de salvar para não perder nada. Confira em Ajustes, em Privacidade e dados.';
    }
    if (ui.persistFailed.size) {
      return {
        message: 'Não foi possível salvar as alterações. Confira sua conexão e tente novamente.',
        details: ui.persistError,
      };
    }
    return null;
  },
  normalizeMessage: preserveCopyTerms,
});
ui.cycleConsentBusy = false;
ui.cycleConsentError = '';
export const stamps = {};
const cloneSettings = (settings) => JSON.parse(JSON.stringify(settings));
export function sameJsonValue(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((value, index) => sameJsonValue(value, b[index]))
    );
  }
  const keysA = Object.keys(a).sort();
  const keysB = Object.keys(b).sort();
  return (
    keysA.length === keysB.length && keysA.every((key, index) => key === keysB[index] && sameJsonValue(a[key], b[key]))
  );
}
function mergeSettingsDraft(base, draft, current) {
  if (isPlainObject(base) && isPlainObject(draft) && isPlainObject(current)) {
    const merged = { ...current };
    Object.keys(draft).forEach((key) => {
      if (Object.hasOwn(base, key)) merged[key] = mergeSettingsDraft(base[key], draft[key], current[key]);
      else merged[key] = cloneSettings(draft[key]);
    });
    return merged;
  }
  return JSON.stringify(base) === JSON.stringify(draft) ? current : cloneSettings(draft);
}
export function settingsView() {
  return ui.settingsDraft ? mergeSettingsDraft(ui.settingsDraftBase, ui.settingsDraft, S.settings) : S.settings;
}
export function withoutRemovedStudyTrash(entries) {
  if (!Array.isArray(entries)) return entries;
  const removedCollections = new Set(['subjects', 'sessions', 'timer.subject']);
  return entries.flatMap((entry) => {
    if (!Array.isArray(entry?.records)) return [entry];
    const records = entry.records.filter((record) => !removedCollections.has(record?.collection));
    return records.length ? [{ ...entry, records }] : [];
  });
}
export function updateSettingsDraft(update, shouldRender = true) {
  if (!ui.settingsDraft) {
    ui.settingsDraftBase = cloneSettings(S.settings);
    ui.settingsDraft = cloneSettings(S.settings);
  }
  update(ui.settingsDraft);
  if (shouldRender) stateHooks.render();
  scheduleSettingsAutosave();
}
export function settingsDraftDirty() {
  return Boolean(ui.settingsDraft && JSON.stringify(settingsView()) !== JSON.stringify(S.settings));
}
let settingsAutosaveTimer = null;
export let profileAutosaveTimer = null;
function scheduleSettingsAutosave() {
  clearTimeout(settingsAutosaveTimer);
  settingsAutosaveTimer = setTimeout(() => {
    settingsAutosaveTimer = null;
    void saveSettingsDraft();
  }, 250);
}
export function scheduleProfileAutosave(delay = 500) {
  clearTimeout(profileAutosaveTimer);
  profileAutosaveTimer = null;
  if (!ui.profileDraft) return;
  profileAutosaveTimer = setTimeout(() => {
    profileAutosaveTimer = null;
    if (ui.profileSaving || ui.settingsSaving || ui.profileImageBusy) return;
    void saveProfileDraft();
  }, delay);
}
export async function saveSettingsDraft() {
  if (!settingsDraftDirty()) return true;
  if (ui.settingsSaving || ui.profileSaving) return false;
  const previousSettings = cloneSettings(S.settings);
  const draft = settingsView();
  let saveAgain = false;
  ui.settingsSaving = true;
  stateHooks.render();
  try {
    S.settings = normalizeSettings(draft);
    if (!stateHooks.saveSlices('settings')) {
      S.settings = previousSettings;
      return false;
    }
    if (!ui.preview && !(await stateHooks.flush())) {
      if (syncState.conflicts.size || !stateHooks.hasPendingSnapshot()) {
        S.settings = previousSettings;
      }
      return false;
    }
    const latestDraft = settingsView();
    if (sameJsonValue(latestDraft, S.settings)) {
      ui.settingsDraft = null;
      ui.settingsDraftBase = null;
    } else {
      ui.settingsDraftBase = cloneSettings(S.settings);
      ui.settingsDraft = cloneSettings(latestDraft);
      saveAgain = true;
    }
    if (!saveAgain) showToast(ui.preview ? 'Salvo nesta demonstração.' : 'Salvo.', 'success');
    return !saveAgain;
  } catch (error) {
    console.error('Aurora: não foi possível preparar os ajustes para salvar.', error);
    S.settings = previousSettings;
    showToast('Não foi possível salvar os ajustes. Suas alterações continuam na tela; tente novamente.', 'error');
    return false;
  } finally {
    ui.settingsSaving = false;
    stateHooks.render();
    if (saveAgain) scheduleSettingsAutosave();
    if (ui.profileDraft) scheduleProfileAutosave();
  }
}
export async function saveProfileDraft() {
  clearTimeout(profileAutosaveTimer);
  profileAutosaveTimer = null;
  if (!ui.profileDraft) return true;
  if (ui.profileSaving || ui.settingsSaving || ui.profileImageBusy) return false;
  const draft = {
    ...ui.profileDraft,
    appearance: normalizeProfileAppearance(ui.profileDraft.appearance),
  };
  const ageInput = String(draft.age ?? '').trim();
  const age = ageInput ? Number(ageInput) : null;
  if (!draft.name.trim()) {
    showToast('Informe seu nome.', 'error');
    $('#pname')?.focus();
    return false;
  }
  if (!draft.preferredName.trim()) {
    showToast('Informe como prefere ser chamado(a).', 'error');
    $('#ppreferred')?.focus();
    return false;
  }
  if (draft.sex && !Object.hasOwn(SEX, draft.sex)) {
    showToast('Selecione uma identidade de gênero válida.', 'error');
    $('#psex')?.focus();
    return false;
  }
  if (ageInput && (!Number.isInteger(age) || age < 0 || age > 120)) {
    showToast('A idade deve ser um número inteiro entre 0 e 120 anos.', 'error');
    $('#page')?.focus();
    return false;
  }
  const previousSettings = cloneSettings(S.settings);
  ui.profileSaving = true;
  let saveAgain = false;
  let renderAfterSave = false;
  try {
    Object.assign(S.settings.profile, {
      name: draft.name.trim().slice(0, 50),
      preferredName: draft.preferredName.trim().slice(0, 50),
      sex: draft.sex,
      age,
    });
    S.settings.prefs.profileAppearance = normalizeProfileAppearance(draft.appearance);
    if (!stateHooks.saveSlices('settings')) {
      S.settings = previousSettings;
      showToast('Não foi possível salvar as alterações. Tente novamente.', 'error');
      renderAfterSave = true;
      return false;
    }
    if (!ui.preview && !(await stateHooks.flush())) {
      if (syncState.conflicts.size || !stateHooks.hasPendingSnapshot()) {
        S.settings = previousSettings;
      } else if (!ui.profileDraft || sameJsonValue(ui.profileDraft, draft)) {
        ui.profileDraft = null;
      }
      renderAfterSave = true;
      return false;
    }
    if (!ui.profileDraft || sameJsonValue(ui.profileDraft, draft)) {
      ui.profileDraft = null;
      showToast(
        ui.preview
          ? 'Alterações aplicadas nesta demonstração; elas não serão salvas após sair.'
          : 'Perfil salvo automaticamente.',
        'success',
      );
    } else {
      saveAgain = true;
    }
    return !saveAgain;
  } catch (error) {
    S.settings = previousSettings;
    console.error('Aurora: não foi possível salvar o perfil.', error);
    showToast('Não foi possível salvar o perfil. Suas alterações continuam na tela; tente novamente.', 'error');
    renderAfterSave = true;
    return false;
  } finally {
    ui.profileSaving = false;
    if (renderAfterSave) stateHooks.render();
    if (saveAgain) scheduleProfileAutosave();
    if (settingsDraftDirty()) scheduleSettingsAutosave();
  }
}
export let habitsTemplate = null;
export let habitsTemplatePromise = null;
export let habitsTemplateError = false;
export let renderHabitsView = null;
export let loadHabitsTemplate = null;
export let renderHabitsTemplate = null;
export let estimatedCyclePhase = null;
export let renderCycleView = null;
export let cycleDialogViews = null;
export let cycleModulesPromise = null;
export let financeDialogViews = null;
export let financePrivacyNotice = null;
export let renderFinanceView = null;
export let financePanelViews = null;
export let financeModulesPromise = null;
export let planningViewBundle = null;
export let planningModulesPromise = null;
export let settingsViewBundle = null;
export let settingsModulesPromise = null;
export let renderedRoute = null;
export const routeScrollPositions = new Map();
export function setS(value) {
  S = value;
  return value;
}

export function setAccountSession(value) {
  accountSession = value;
  return value;
}

export function setReleaseNoticePending(value) {
  releaseNoticePending = value;
  return value;
}

export function setPwaRegistration(value) {
  pwaRegistration = value;
  return value;
}

export function setPwaReloading(value) {
  pwaReloading = value;
  return value;
}

export function setPwaApplying(value) {
  pwaApplying = value;
  return value;
}

export function setPwaUpdateAutoBlocked(value) {
  pwaUpdateAutoBlocked = value;
  return value;
}

export function setPwaSupportPromise(value) {
  pwaSupportPromise = value;
  return value;
}

export function setProfileAutosaveTimer(value) {
  profileAutosaveTimer = value;
  return value;
}

export function setHabitsTemplate(value) {
  habitsTemplate = value;
  return value;
}

export function setHabitsTemplatePromise(value) {
  habitsTemplatePromise = value;
  return value;
}

export function setHabitsTemplateError(value) {
  habitsTemplateError = value;
  return value;
}

export function setRenderHabitsView(value) {
  renderHabitsView = value;
  return value;
}

export function setLoadHabitsTemplate(value) {
  loadHabitsTemplate = value;
  return value;
}

export function setRenderHabitsTemplate(value) {
  renderHabitsTemplate = value;
  return value;
}

export function setEstimatedCyclePhase(value) {
  estimatedCyclePhase = value;
  return value;
}

export function setRenderCycleView(value) {
  renderCycleView = value;
  return value;
}

export function setCycleDialogViews(value) {
  cycleDialogViews = value;
  return value;
}

export function setCycleModulesPromise(value) {
  cycleModulesPromise = value;
  return value;
}

export function setFinanceDialogViews(value) {
  financeDialogViews = value;
  return value;
}

export function setFinancePrivacyNotice(value) {
  financePrivacyNotice = value;
  return value;
}

export function setRenderFinanceView(value) {
  renderFinanceView = value;
  return value;
}

export function setFinancePanelViews(value) {
  financePanelViews = value;
  return value;
}

export function setFinanceModulesPromise(value) {
  financeModulesPromise = value;
  return value;
}

export function setPlanningViewBundle(value) {
  planningViewBundle = value;
  return value;
}

export function setPlanningModulesPromise(value) {
  planningModulesPromise = value;
  return value;
}

export function setSettingsViewBundle(value) {
  settingsViewBundle = value;
  return value;
}

export function setSettingsModulesPromise(value) {
  settingsModulesPromise = value;
  return value;
}

export function setRenderedRoute(value) {
  renderedRoute = value;
  return value;
}
