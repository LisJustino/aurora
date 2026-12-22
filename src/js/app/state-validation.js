import { isDay, normalizeDay } from '../utils/dates.js';
import { filterValidRecords, isPlainObject } from '../core/data-integrity.js';
import { isValidAccountType, normalizeAccountType } from '../features/finance/accounts.js';
import { isValidFeedbackPromptNextAt, normalizeFeedbackPromptNextAt } from '../features/feedback/prompt.js';
import { isValidAreaTutorialsSeen, normalizeAreaTutorialsSeen } from '../features/area-guides.js';
import { normalizeMonthBudgetCents, normalizeNotFixedKeys } from '../features/finance/month-plans.js';
import { isTaskIconKey } from '../features/planning/task-icons.js';
import { normalizeReminders } from '../features/reminders/plan.js';
import { normalizeRemind } from '../features/planning/reminders.js';
import { normalizeDuration } from '../features/planning/day-blocks.js';
import { normalizeDayFocus } from '../features/planning/day-focus.js';
import { normalizeWeekPlan } from '../features/planning/week-prep.js';
import { normalizeRoutineLog, normalizeRoutines } from '../features/planning/routines.js';
import { isValidAnnualPlans, normalizeAnnualPlans } from '../features/planning/annual-plan.js';
import { normalizeCategoryRules } from '../features/finance/category-rules.js';
import { normalizeBudgetSettings } from '../features/finance/budget-insights.js';
import { isValidBirthdayReference } from '../features/profile/birthday.js';
import { normalizeProfileAppearance } from '../features/profile/model.js';
import { isProfileAvatarImageData } from '../features/profile/avatar-image.js';
import {
  normalizeHomeAreaColors,
  normalizeHomeLayout,
  normalizeHomeMessage,
  normalizeHomeMode,
  normalizeHomeModes,
  normalizeHomeShortcuts,
} from '../features/home/personalization.js';
import { isValidHabit, normalizeHabits } from '../features/habits/model.js';
import { isValidWaterGoalMl } from '../features/habits/water-goal.js';
import {
  appIconOk,
  hexOk,
  LOOK_DEFAULT,
  normalizeTextScale,
  normalizeThemeId,
} from '../features/appearance/palettes.js';
import {
  isValidMenuOrder,
  isValidVisibleMenuItems,
  normalizeMenuOrder,
  normalizeVisibleMenuItems,
} from '../features/navigation/menu.js';
import { normalizeRepeatRule, REPEATS } from '../features/planning/recurrence.js';
import { isValidTrashEntry as isValidTrashEntryModel, normalizeTrash } from '../features/trash/model.js';
import { normalizeCycleGoal } from '../features/cycle/goal.js';
import { isValidCycleSexualLog, isValidCycleSocialLog, isValidCycleTrackingLog } from '../features/cycle/log.js';
import { CAT_ICONS, defCats, isTime, normalizeCategoryEntry, SEX } from './core.js';
import { defaults, withoutRemovedStudyTrash } from './state.js';
import { normalizeFinanceMonthStartDay } from '../features/finance/period.js';

// Normalização e validação dos dados salvos
export function normalizeSettings(s) {
  const d = defaults().settings;
  const source = isPlainObject(s) ? s : {};
  const profile = isPlainObject(source.profile) ? source.profile : {};
  const areas = isPlainObject(source.areas) ? source.areas : {};
  const prefs = isPlainObject(source.prefs) ? source.prefs : {};
  const o = { ...d, ...source };
  o.profile = { ...d.profile, ...profile };
  o.profile.name = typeof profile.name === 'string' ? profile.name.slice(0, 50) : d.profile.name;
  o.profile.preferredName =
    typeof profile.preferredName === 'string' && profile.preferredName.trim()
      ? profile.preferredName.slice(0, 50)
      : o.profile.name;
  o.profile.sex = Object.hasOwn(SEX, profile.sex) ? profile.sex : '';
  o.profile.age = Number.isInteger(profile.age) && profile.age >= 0 && profile.age <= 120 ? profile.age : null;
  o.profile.weightKg =
    Number.isFinite(profile.weightKg) && profile.weightKg >= 20 && profile.weightKg <= 400 ? profile.weightKg : null;
  o.profile.heightCm =
    Number.isInteger(profile.heightCm) && profile.heightCm >= 80 && profile.heightCm <= 250 ? profile.heightCm : null;
  o.areas = Object.fromEntries(
    Object.keys(d.areas).map((key) => [key, typeof areas[key] === 'boolean' ? areas[key] : d.areas[key]]),
  );
  o.prefs = { ...d.prefs, ...prefs };
  o.prefs.annualPlans = normalizeAnnualPlans(prefs.annualPlans);
  o.prefs.dayFocus = normalizeDayFocus(prefs.dayFocus);
  o.prefs.weekPlan = normalizeWeekPlan(prefs.weekPlan);
  o.prefs.routines = normalizeRoutines(prefs.routines);
  o.prefs.routineLog = normalizeRoutineLog(prefs.routineLog);
  delete o.prefs.studyGoalMin;
  o.prefs.trash = withoutRemovedStudyTrash(o.prefs.trash);
  o.prefs.menuOrder = normalizeMenuOrder(prefs.menuOrder);
  o.prefs.visibleMenuItems = normalizeVisibleMenuItems(prefs.visibleMenuItems);
  o.prefs.areaTutorialsSeen = normalizeAreaTutorialsSeen(prefs.areaTutorialsSeen);
  o.prefs.homeLayout = normalizeHomeLayout(prefs.homeLayout);
  o.prefs.homeMode = normalizeHomeMode(prefs.homeMode);
  o.prefs.homeShortcuts = normalizeHomeShortcuts(prefs.homeShortcuts);
  o.prefs.homeModes = normalizeHomeModes(prefs.homeModes);
  if (!isPlainObject(prefs.homeModes)) {
    o.prefs.homeModes[o.prefs.homeMode] = {
      layout: { order: [...o.prefs.homeLayout.order], visible: [...o.prefs.homeLayout.visible] },
      shortcuts: [...o.prefs.homeShortcuts],
    };
  }
  o.prefs.homeMessage = normalizeHomeMessage(prefs.homeMessage);
  o.prefs.areaColors = normalizeHomeAreaColors(prefs.areaColors);
  o.prefs.profileAppearance = normalizeProfileAppearance(prefs.profileAppearance);
  o.prefs.financeCategoryRules = normalizeCategoryRules(prefs.financeCategoryRules);
  o.prefs.financeBudgetSettings = normalizeBudgetSettings(prefs.financeBudgetSettings);
  o.prefs.waterGoalMl =
    Number.isInteger(prefs.waterGoalMl) && prefs.waterGoalMl >= 500 && prefs.waterGoalMl <= 10000
      ? prefs.waterGoalMl
      : d.prefs.waterGoalMl;
  o.prefs.habitWaterGoals = Object.fromEntries(
    Object.entries(isPlainObject(prefs.habitWaterGoals) ? prefs.habitWaterGoals : {}).filter(
      ([id, goal]) => id.length <= 200 && isValidWaterGoalMl(goal),
    ),
  );
  o.prefs.birthday = isValidBirthdayReference(prefs.birthday) ? { ...prefs.birthday } : null;
  o.prefs.birthdayCorrectionUsed = prefs.birthdayCorrectionUsed === true;
  o.prefs.vibrationEnabled = typeof prefs.vibrationEnabled === 'boolean' ? prefs.vibrationEnabled : true;
  o.prefs.confirmDelete = typeof prefs.confirmDelete === 'boolean' ? prefs.confirmDelete : true;
  o.prefs.financeValuesHidden = prefs.financeValuesHidden === true;
  o.prefs.cycleDiscreet = prefs.cycleDiscreet === true;
  o.prefs.backupReminderSnoozedUntil =
    typeof prefs.backupReminderSnoozedUntil === 'string' &&
    Number.isFinite(Date.parse(prefs.backupReminderSnoozedUntil))
      ? prefs.backupReminderSnoozedUntil
      : null;
  o.prefs.firstStepsDismissed = prefs.firstStepsDismissed === true;
  o.prefs.firstStepsDismissedVersion =
    Number.isInteger(prefs.firstStepsDismissedVersion) && prefs.firstStepsDismissedVersion >= 0
      ? prefs.firstStepsDismissedVersion
      : 0;
  // Meta de peso do bloco Corpo (Hábitos), em kg.
  o.prefs.weightGoalKg =
    Number.isFinite(prefs.weightGoalKg) && prefs.weightGoalKg >= 20 && prefs.weightGoalKg <= 400
      ? Math.round(prefs.weightGoalKg * 10) / 10
      : null;
  o.prefs.firstStepsStarted = prefs.firstStepsStarted === true;
  // Finanças: orçamento total do mês e gastos marcados como "Não é fixo".
  o.prefs.financeMonthBudgetCents = normalizeMonthBudgetCents(prefs.financeMonthBudgetCents);
  o.prefs.financeNotFixed = normalizeNotFixedKeys(prefs.financeNotFixed);
  // Dia em que o mês das Finanças começa (1 = mês do calendário; ex.: 5 = do dia do salário).
  o.prefs.financeMonthStartDay = normalizeFinanceMonthStartDay(prefs.financeMonthStartDay);
  const cycleGoal = normalizeCycleGoal(prefs.cycleGoal);
  if (cycleGoal) o.prefs.cycleGoal = cycleGoal;
  else delete o.prefs.cycleGoal;
  o.prefs.sample = typeof prefs.sample === 'boolean' ? prefs.sample : d.prefs.sample;
  o.prefs.reminders = normalizeReminders(prefs.reminders);
  o.prefs.weeklyReviewReminder = prefs.weeklyReviewReminder === true;
  o.prefs.lastBackup =
    typeof prefs.lastBackup === 'string' && Number.isFinite(Date.parse(prefs.lastBackup)) ? prefs.lastBackup : null;
  o.prefs.feedbackPromptNextAt = normalizeFeedbackPromptNextAt(prefs.feedbackPromptNextAt);
  o.prefs.weeklyReflection =
    isPlainObject(prefs.weeklyReflection) &&
    isDay(prefs.weeklyReflection.weekOf) &&
    typeof prefs.weeklyReflection.text === 'string' &&
    prefs.weeklyReflection.text.length <= 500
      ? { weekOf: prefs.weeklyReflection.weekOf, text: prefs.weeklyReflection.text }
      : null;
  // Pausa de todos os hábitos com data de volta (rodada 28).
  o.prefs.habitPause =
    isPlainObject(prefs.habitPause) &&
    isDay(prefs.habitPause.until) &&
    ['', 'Viagem', 'Saúde', 'Outro'].includes(prefs.habitPause.reason || '')
      ? { until: prefs.habitPause.until, reason: prefs.habitPause.reason || '' }
      : null;
  o.prefs.trash = normalizeTrash(prefs.trash === undefined ? [] : prefs.trash, isValidTrashEntry).entries;
  o.weightTracking = typeof source.weightTracking === 'boolean' ? source.weightTracking : d.weightTracking;
  o.onboardingComplete =
    typeof source.onboardingComplete === 'boolean' ? source.onboardingComplete : d.onboardingComplete;
  o.introSeen = typeof source.introSeen === 'boolean' ? source.introSeen : o.onboardingComplete;
  const sourceLook = isPlainObject(source.look) ? source.look : {};
  // Só as opções que ainda existem são guardadas; densidade, fonte de leitura e links saíram.
  const L = {
    mode: ['auto', 'light', 'dark'].includes(sourceLook.mode) ? sourceLook.mode : LOOK_DEFAULT.mode,
    textScale: normalizeTextScale(sourceLook.textScale, sourceLook.font),
    contrast: typeof sourceLook.contrast === 'boolean' ? sourceLook.contrast : LOOK_DEFAULT.contrast,
    reduceMotion: typeof sourceLook.reduceMotion === 'boolean' ? sourceLook.reduceMotion : LOOK_DEFAULT.reduceMotion,
    underlineLinks:
      typeof sourceLook.underlineLinks === 'boolean' ? sourceLook.underlineLinks : LOOK_DEFAULT.underlineLinks,
    weekStart: [0, 1, 5].includes(Number(sourceLook.weekStart)) ? Number(sourceLook.weekStart) : 1,
    voice: sourceLook.voice === 'animado' ? 'animado' : 'calmo',
    start: 'inicio',
    appIcon: appIconOk(sourceLook.appIcon) ? sourceLook.appIcon : LOOK_DEFAULT.appIcon,
  };
  // Até 17/12/2026 o padrão era o ícone escuro (cacau). Quem nunca escolheu uma cor passa para o claro.
  if (sourceLook.appIconChosen === true) L.appIconChosen = true;
  else if (L.appIcon === 'cacau') L.appIcon = LOOK_DEFAULT.appIcon;
  // A cor personalizada só é guardada quando é uma cor válida.
  if (hexOk(sourceLook.custom)) L.custom = sourceLook.custom.toLowerCase();
  o.look = L;
  const cleanL = (a, withIcon) =>
    (Array.isArray(a) ? a : [])
      .filter((x) => x && typeof x.name === 'string' && x.name.trim())
      .slice(0, 60)
      .map((x) => ({
        name: x.name.trim().slice(0, 30),
        color: hexOk(x.color) ? x.color : '#8e8079',
        ...(withIcon
          ? { icon: CAT_ICONS.includes(x.icon) ? x.icon : 'tag' }
          : typeof x.folder === 'string' && x.folder.trim()
            ? { folder: x.folder.trim().slice(0, 30) }
            : {}),
      }));
  const cleanCategoryGroup = (a, kind) =>
    (Array.isArray(a) ? a : [])
      .map((category) => normalizeCategoryEntry(category, kind, {}, true, true))
      .filter(Boolean)
      .slice(0, 60);
  o.lists = cleanL(s?.lists);
  const dc = defCats();
  o.cats = { out: cleanCategoryGroup(s?.cats?.out, 'out'), in: cleanCategoryGroup(s?.cats?.in, 'in') };
  if (!o.cats.out.length) o.cats.out = dc.out;
  if (!o.cats.in.length) o.cats.in = dc.in;
  o.theme = normalizeThemeId(o.theme, L);
  delete o.accountTypes;
  return o;
}
export function currentProfileAge(settings) {
  return settings?.profile?.age ?? null;
}
const optional = (record, key, predicate) => !Object.hasOwn(record, key) || predicate(record[key]);
export const isText = (value) => typeof value === 'string';
export const isNonEmptyText = (value) => isText(value) && value.trim().length > 0;
export const isFiniteValue = (value) => typeof value === 'number' && Number.isFinite(value);
export const isSafeInteger = (value) => Number.isSafeInteger(value);
const isIsoTimestamp = (value) => isText(value) && Number.isFinite(Date.parse(value));
export const isValidTask = (record) =>
  isPlainObject(record) &&
  isNonEmptyText(record.id) &&
  isText(record.title) &&
  optional(record, 'done', (value) => typeof value === 'boolean') &&
  optional(record, 'tag', isText) &&
  optional(record, 'list', isText) &&
  optional(record, 'dueDate', (value) => value === null || isDay(value)) &&
  optional(record, 'priority', (value) => ['low', 'normal', 'high'].includes(value)) &&
  optional(record, 'icon', isTaskIconKey) &&
  optional(record, 'createdAt', isFiniteValue) &&
  optional(record, 'focusSeconds', (value) => Number.isSafeInteger(value) && value >= 0) &&
  optional(record, 'doneAt', (value) => value === undefined || isIsoTimestamp(value)) &&
  optional(record, 'time', isTime) &&
  optional(record, 'repeat', (value) => Object.hasOwn(REPEATS, value)) &&
  optional(record, 'repeatRule', (value) => value === undefined || normalizeRepeatRule(value) !== null) &&
  optional(record, 'remind', (value) => value === undefined || normalizeRemind(value) !== null) &&
  optional(record, 'duration', (value) => value === undefined || normalizeDuration(value) !== null) &&
  optional(record, 'tags', (value) => Array.isArray(value) && value.every(isText)) &&
  optional(record, 'notes', isText) &&
  optional(record, 'order', isFiniteValue) &&
  optional(record, 'groupId', isText) &&
  optional(record, 'groupTitle', isText) &&
  optional(record, 'sample', (value) => typeof value === 'boolean') &&
  optional(
    record,
    'subtasks',
    (value) =>
      Array.isArray(value) &&
      value.every(
        (item) =>
          isPlainObject(item) &&
          isText(item.title) &&
          optional(item, 'id', isNonEmptyText) &&
          optional(item, 'done', (done) => typeof done === 'boolean'),
      ),
  );
const isValidWaterEntry = (record) =>
  isPlainObject(record) &&
  isNonEmptyText(record.id) &&
  isFiniteValue(record.ml) &&
  record.ml > 0 &&
  isIsoTimestamp(record.at);
const isValidGymTemplate = (record) =>
  isPlainObject(record) &&
  isNonEmptyText(record.id) &&
  isText(record.name) &&
  Array.isArray(record.exercises) &&
  record.exercises.every(isText);
const isValidGymLog = (record) =>
  isPlainObject(record) &&
  isNonEmptyText(record.id) &&
  isDay(record.date) &&
  optional(record, 'name', isText) &&
  optional(record, 'minutes', isFiniteValue) &&
  optional(record, 'notes', isText);
const isValidAccount = (record) =>
  isPlainObject(record) &&
  isNonEmptyText(record.id) &&
  isText(record.name) &&
  isValidAccountType(record.type) &&
  isSafeInteger(record.initialCents) &&
  optional(record, 'bank', isText) &&
  optional(record, 'linkedAccountId', isNonEmptyText) &&
  optional(record, 'limitCents', (value) => isSafeInteger(value) && value >= 0) &&
  optional(record, 'closingDay', (value) => Number.isInteger(value) && value >= 0 && value <= 31) &&
  optional(record, 'dueDay', (value) => Number.isInteger(value) && value >= 0 && value <= 31) &&
  optional(record, 'pj', (value) => typeof value === 'boolean');
const isValidTransaction = (record) =>
  isPlainObject(record) &&
  isNonEmptyText(record.id) &&
  ['in', 'out', 'tr'].includes(record.type) &&
  isNonEmptyText(record.accountId) &&
  isSafeInteger(record.cents) &&
  record.cents > 0 &&
  isDay(record.date) &&
  optional(record, 'settledDate', isDay) &&
  optional(record, 'interestCents', (value) => isSafeInteger(value) && value >= 0 && value <= record.cents) &&
  optional(record, 'anticipatedDate', isDay) &&
  optional(record, 'groupId', isText) &&
  optional(record, 'invoiceInstallment', (value) => typeof value === 'boolean') &&
  optional(record, 'category', isText) &&
  optional(record, 'desc', isText) &&
  optional(record, 'paid', (value) => typeof value === 'boolean') &&
  optional(record, 'createdAt', isFiniteValue) &&
  optional(record, 'toAccountId', isNonEmptyText) &&
  (record.type !== 'tr' || isNonEmptyText(record.toAccountId)) &&
  (record.invoiceInstallment !== true || (record.type === 'tr' && isNonEmptyText(record.groupId)));
const isValidGoal = (record) =>
  isPlainObject(record) &&
  isNonEmptyText(record.id) &&
  isNonEmptyText(record.name) &&
  record.name.length <= 50 &&
  isSafeInteger(record.targetCents) &&
  record.targetCents > 0 &&
  isSafeInteger(record.savedCents) &&
  record.savedCents >= 0 &&
  optional(record, 'deadline', (value) => value === '' || value === null || isDay(value)) &&
  optional(record, 'linkedAccountId', isNonEmptyText);
const isValidRecurring = (record) =>
  isPlainObject(record) &&
  isNonEmptyText(record.id) &&
  ['in', 'out'].includes(record.type) &&
  isNonEmptyText(record.accountId) &&
  isText(record.category) &&
  isSafeInteger(record.cents) &&
  record.cents > 0 &&
  Number.isInteger(record.day) &&
  record.day >= 1 &&
  record.day <= 31 &&
  /^\d{4}-(0[1-9]|1[0-2])$/.test(record.startYM) &&
  optional(record, 'lastYM', (value) => value === null || /^\d{4}-(0[1-9]|1[0-2])$/.test(value)) &&
  optional(record, 'desc', isText) &&
  optional(record, 'firstPaid', (value) => typeof value === 'boolean') &&
  optional(record, 'paused', (value) => typeof value === 'boolean');
const isValidCheckin = (record) =>
  isPlainObject(record) &&
  isDay(record.date) &&
  optional(record, 'energy', (value) => value === null || ['low', 'medium', 'high'].includes(value)) &&
  optional(record, 'time', (value) => value === null || ['30m', '2h', 'day', 'unknown'].includes(value)) &&
  optional(record, 'dismissed', (value) => typeof value === 'boolean') &&
  optional(record, 'deferred', Array.isArray);
const isValidDiaryEntry = (record) =>
  isPlainObject(record) &&
  isDay(record.date) &&
  typeof record.text === 'string' &&
  record.text.length <= 20000 &&
  optional(record, 'mood', (value) => value === null || (Number.isInteger(value) && value >= 1 && value <= 5)) &&
  optional(record, 'photo', isText);
export const isValidCycleLog = (record) =>
  isPlainObject(record) &&
  ['flow', 'energy', 'sleep', 'discharge', 'color', 'clots', 'note'].every((key) => optional(record, key, isText)) &&
  ['pain', 'mood', 'digestion', 'skin'].every((key) =>
    optional(record, key, (value) => Array.isArray(value) && value.every(isText)),
  ) &&
  isValidCycleSocialLog(record) &&
  isValidCycleTrackingLog(record) &&
  optional(record, 'orgasmCount', (value) => Number.isInteger(value) && value >= 0 && value <= 99) &&
  isValidCycleSexualLog(record);
const isValidCycleEntry = (record) =>
  isPlainObject(record) &&
  isDay(record.start) &&
  optional(record, 'end', (value) => value === null || (isDay(value) && value >= record.start));
const isValidWeight = (record) =>
  isPlainObject(record) &&
  isNonEmptyText(record.id) &&
  isFiniteValue(record.kg) &&
  record.kg >= 20 &&
  record.kg <= 400 &&
  isDay(record.date);
const TRASH_RECORD_VALIDATORS = {
  tasks: isValidTask,
  habits: isValidHabit,
  water: isValidWaterEntry,
  'finance.accounts': isValidAccount,
  'finance.tx': isValidTransaction,
  'finance.goals': isValidGoal,
  'finance.recurring': isValidRecurring,
};
const isValidTrashRecord = (record) => {
  if (
    !isPlainObject(record) ||
    !isNonEmptyText(record.key) ||
    !Number.isSafeInteger(record.index) ||
    record.index < 0 ||
    !isPlainObject(record.value)
  )
    return false;
  if (record.collection === 'cycleLog') return isDay(record.key) && isValidCycleLog(record.value);
  if (record.collection === 'diary') return isValidDiaryEntry(record.value) && record.key === record.value.date;
  if (record.collection === 'cycle') {
    return isValidCycleEntry(record.value) && record.key === `${record.value.start}|${record.value.end || ''}`;
  }
  if (record.collection === 'finance.budgets') {
    return isPlainObject(record.value) && isSafeInteger(record.value.cents) && record.value.cents > 0;
  }
  const validator = TRASH_RECORD_VALIDATORS[record.collection];
  return Boolean(validator && validator(record.value) && record.key === record.value.id);
};
export const isValidTrashEntry = (entry) => isValidTrashEntryModel(entry, isValidTrashRecord);
const recordsOrEmpty = (value, validator) =>
  value == null ? { records: [], rejectedCount: 0 } : filterValidRecords(value, validator);

function settingsIssueCount(value) {
  if (!isPlainObject(value)) return 1;
  let issues = 0;
  const checkObject = (key) => {
    if (Object.hasOwn(value, key) && value[key] !== undefined && !isPlainObject(value[key])) issues++;
  };
  ['profile', 'areas', 'prefs', 'look'].forEach(checkObject);
  if (isPlainObject(value.profile)) {
    const profile = value.profile;
    if (Object.hasOwn(profile, 'name') && profile.name !== undefined && !isText(profile.name)) issues++;
    if (
      Object.hasOwn(profile, 'preferredName') &&
      profile.preferredName !== undefined &&
      !isText(profile.preferredName)
    )
      issues++;
    if (
      Object.hasOwn(profile, 'sex') &&
      profile.sex !== undefined &&
      profile.sex !== '' &&
      !Object.hasOwn(SEX, profile.sex)
    )
      issues++;
    if (
      Object.hasOwn(profile, 'age') &&
      profile.age !== undefined &&
      profile.age !== null &&
      !(Number.isInteger(profile.age) && profile.age >= 0 && profile.age <= 120)
    )
      issues++;
    if (
      Object.hasOwn(profile, 'weightKg') &&
      profile.weightKg !== undefined &&
      profile.weightKg !== null &&
      !(isFiniteValue(profile.weightKg) && profile.weightKg >= 20 && profile.weightKg <= 400)
    )
      issues++;
    if (
      Object.hasOwn(profile, 'heightCm') &&
      profile.heightCm !== undefined &&
      profile.heightCm !== null &&
      !(Number.isInteger(profile.heightCm) && profile.heightCm >= 80 && profile.heightCm <= 250)
    )
      issues++;
  }
  if (isPlainObject(value.areas)) {
    issues += Object.keys(defaults().settings.areas).filter(
      (key) => Object.hasOwn(value.areas, key) && typeof value.areas[key] !== 'boolean',
    ).length;
  }
  if (isPlainObject(value.prefs)) {
    const prefs = value.prefs;
    if (
      Object.hasOwn(prefs, 'profileAppearance') &&
      (!isPlainObject(prefs.profileAppearance) ||
        (Object.hasOwn(prefs.profileAppearance, 'avatarImage') &&
          !isProfileAvatarImageData(prefs.profileAppearance.avatarImage)))
    )
      issues++;
    if (Object.hasOwn(prefs, 'annualPlans') && !isValidAnnualPlans(prefs.annualPlans)) issues++;
    if (Object.hasOwn(prefs, 'birthday') && prefs.birthday !== null && !isValidBirthdayReference(prefs.birthday))
      issues++;
    if (Object.hasOwn(prefs, 'birthdayCorrectionUsed') && typeof prefs.birthdayCorrectionUsed !== 'boolean') issues++;
    if (Object.hasOwn(prefs, 'financeValuesHidden') && typeof prefs.financeValuesHidden !== 'boolean') issues++;
    if (Object.hasOwn(prefs, 'cycleDiscreet') && typeof prefs.cycleDiscreet !== 'boolean') issues++;
    if (
      Object.hasOwn(prefs, 'backupReminderSnoozedUntil') &&
      prefs.backupReminderSnoozedUntil !== null &&
      (!isText(prefs.backupReminderSnoozedUntil) || !Number.isFinite(Date.parse(prefs.backupReminderSnoozedUntil)))
    )
      issues++;
    if (Object.hasOwn(prefs, 'firstStepsDismissed') && typeof prefs.firstStepsDismissed !== 'boolean') issues++;
    if (
      Object.hasOwn(prefs, 'firstStepsDismissedVersion') &&
      (!Number.isInteger(prefs.firstStepsDismissedVersion) || prefs.firstStepsDismissedVersion < 0)
    )
      issues++;
    if (Object.hasOwn(prefs, 'firstStepsStarted') && typeof prefs.firstStepsStarted !== 'boolean') issues++;
    if (Object.hasOwn(prefs, 'menuOrder') && prefs.menuOrder !== undefined && !isValidMenuOrder(prefs.menuOrder))
      issues++;
    if (
      Object.hasOwn(prefs, 'visibleMenuItems') &&
      prefs.visibleMenuItems !== undefined &&
      !isValidVisibleMenuItems(prefs.visibleMenuItems)
    )
      issues++;
    if (
      Object.hasOwn(prefs, 'areaTutorialsSeen') &&
      prefs.areaTutorialsSeen !== undefined &&
      !isValidAreaTutorialsSeen(prefs.areaTutorialsSeen)
    )
      issues++;
    ['waterGoalMl'].forEach((key) => {
      if (
        Object.hasOwn(prefs, key) &&
        prefs[key] !== undefined &&
        !(Number.isInteger(prefs[key]) && prefs[key] >= 500 && prefs[key] <= 10000)
      )
        issues++;
    });
    if (Object.hasOwn(prefs, 'sample') && prefs.sample !== undefined && typeof prefs.sample !== 'boolean') issues++;
    if (
      Object.hasOwn(prefs, 'vibrationEnabled') &&
      prefs.vibrationEnabled !== undefined &&
      typeof prefs.vibrationEnabled !== 'boolean'
    )
      issues++;
    if (
      Object.hasOwn(prefs, 'confirmDelete') &&
      prefs.confirmDelete !== undefined &&
      typeof prefs.confirmDelete !== 'boolean'
    )
      issues++;
    if (
      Object.hasOwn(prefs, 'weeklyReviewReminder') &&
      prefs.weeklyReviewReminder !== undefined &&
      typeof prefs.weeklyReviewReminder !== 'boolean'
    )
      issues++;
    if (
      Object.hasOwn(prefs, 'lastBackup') &&
      prefs.lastBackup !== undefined &&
      prefs.lastBackup !== null &&
      (!isText(prefs.lastBackup) || !Number.isFinite(Date.parse(prefs.lastBackup)))
    )
      issues++;
    if (Object.hasOwn(prefs, 'feedbackPromptNextAt') && !isValidFeedbackPromptNextAt(prefs.feedbackPromptNextAt))
      issues++;
    if (
      Object.hasOwn(prefs, 'weeklyReflection') &&
      prefs.weeklyReflection !== null &&
      (!isPlainObject(prefs.weeklyReflection) ||
        !isDay(prefs.weeklyReflection.weekOf) ||
        !isText(prefs.weeklyReflection.text) ||
        prefs.weeklyReflection.text.length > 500)
    )
      issues++;
    if (Object.hasOwn(prefs, 'trash') && prefs.trash !== undefined) {
      issues += normalizeTrash(withoutRemovedStudyTrash(prefs.trash), isValidTrashEntry).rejectedCount;
    }
  }
  if (Object.hasOwn(value, 'look') && isPlainObject(value.look)) {
    const look = value.look;
    if (Object.hasOwn(look, 'mode') && look.mode !== undefined && !['auto', 'light', 'dark'].includes(look.mode))
      issues++;
    if (Object.hasOwn(look, 'density') && look.density !== undefined && !['comfy', 'compact'].includes(look.density))
      issues++;
    if (Object.hasOwn(look, 'font') && look.font !== undefined && !['s', 'm', 'l'].includes(look.font)) issues++;
    if (Object.hasOwn(look, 'contrast') && look.contrast !== undefined && typeof look.contrast !== 'boolean') issues++;
    if (Object.hasOwn(look, 'readable') && look.readable !== undefined && typeof look.readable !== 'boolean') issues++;
    if (
      Object.hasOwn(look, 'highlightLinks') &&
      look.highlightLinks !== undefined &&
      typeof look.highlightLinks !== 'boolean'
    )
      issues++;
    if (
      Object.hasOwn(look, 'reduceMotion') &&
      look.reduceMotion !== undefined &&
      typeof look.reduceMotion !== 'boolean'
    )
      issues++;
    if (Object.hasOwn(look, 'appIcon') && look.appIcon !== undefined && !appIconOk(look.appIcon)) issues++;
    if (
      Object.hasOwn(look, 'underlineLinks') &&
      look.underlineLinks !== undefined &&
      typeof look.underlineLinks !== 'boolean'
    )
      issues++;
    if (
      Object.hasOwn(look, 'weekStart') &&
      look.weekStart !== undefined &&
      ![0, 1, 5, '0', '1', '5'].includes(look.weekStart)
    )
      issues++;
    if (Object.hasOwn(look, 'start') && look.start !== undefined && typeof look.start !== 'string') issues++;
    if (Object.hasOwn(look, 'custom') && look.custom !== undefined && !hexOk(look.custom)) issues++;
    if (Object.hasOwn(look, 'textScale') && look.textScale !== undefined && !Number.isFinite(Number(look.textScale)))
      issues++;
  }
  // Paletas antigas continuam aceitas: a normalização troca pela cor da marca mais próxima.
  if (Object.hasOwn(value, 'theme') && value.theme !== undefined && (typeof value.theme !== 'string' || !value.theme))
    issues++;
  if (
    Object.hasOwn(value, 'weightTracking') &&
    value.weightTracking !== undefined &&
    typeof value.weightTracking !== 'boolean'
  )
    issues++;
  if (
    Object.hasOwn(value, 'onboardingComplete') &&
    value.onboardingComplete !== undefined &&
    typeof value.onboardingComplete !== 'boolean'
  )
    issues++;
  if (Object.hasOwn(value, 'introSeen') && value.introSeen !== undefined && typeof value.introSeen !== 'boolean')
    issues++;
  if (Object.hasOwn(value, 'lists') && value.lists !== undefined) {
    if (!Array.isArray(value.lists)) issues++;
    else
      issues += value.lists.filter(
        (item) =>
          !isPlainObject(item) ||
          !isNonEmptyText(item.name) ||
          optional(item, 'color', hexOk) === false ||
          optional(item, 'folder', isText) === false,
      ).length;
  }
  if (Object.hasOwn(value, 'accountTypes') && value.accountTypes !== undefined) {
    if (!Array.isArray(value.accountTypes)) issues++;
    else issues += value.accountTypes.filter((key) => !isValidAccountType(key)).length;
  }
  if (Object.hasOwn(value, 'cats') && value.cats !== undefined) {
    if (!isPlainObject(value.cats)) issues++;
    else
      ['out', 'in'].forEach((key) => {
        if (!Object.hasOwn(value.cats, key)) return;
        if (!Array.isArray(value.cats[key])) {
          issues++;
          return;
        }
        issues += value.cats[key].filter(
          (item) =>
            !isPlainObject(item) ||
            !isNonEmptyText(item.name) ||
            optional(item, 'color', hexOk) === false ||
            optional(item, 'icon', (iconName) => CAT_ICONS.includes(iconName)) === false,
        ).length;
      });
  }
  return issues;
}

export function normalizeSlice(k, v) {
  const d = defaults()[k];
  if (v == null) return { value: d, invalidCount: 0 };
  if (k === 'settings') {
    return { value: normalizeSettings(v), invalidCount: settingsIssueCount(v) };
  }
  if (k === 'gym') {
    if (!isPlainObject(v)) return { value: d, invalidCount: 1 };
    const templates = recordsOrEmpty(v.templates, isValidGymTemplate);
    const logs = recordsOrEmpty(v.logs, isValidGymLog);
    return {
      value: { templates: templates.records, logs: logs.records },
      invalidCount: templates.rejectedCount + logs.rejectedCount,
    };
  }
  if (k === 'finance') {
    if (!isPlainObject(v)) return { value: d, invalidCount: 1 };
    const accounts = recordsOrEmpty(v.accounts, isValidAccount);
    const tx = recordsOrEmpty(v.tx, isValidTransaction);
    const goals = recordsOrEmpty(v.goals, isValidGoal);
    const recurring = recordsOrEmpty(v.recurring, isValidRecurring);
    let invalidCount = accounts.rejectedCount + tx.rejectedCount + goals.rejectedCount + recurring.rejectedCount;
    const budgets = {};
    if (v.budgets != null && !isPlainObject(v.budgets)) invalidCount++;
    else
      Object.entries(v.budgets || {}).forEach(([name, budget]) => {
        if (isNonEmptyText(name) && isPlainObject(budget) && isSafeInteger(budget.cents) && budget.cents > 0) {
          Object.defineProperty(budgets, name, { value: budget, enumerable: true, writable: true, configurable: true });
        } else invalidCount++;
      });
    const financeTx = tx.records.map((transaction) => {
      const date = normalizeDay(transaction.date) || transaction.date;
      const settledDate = transaction.settledDate
        ? normalizeDay(transaction.settledDate) || transaction.settledDate
        : undefined;
      return {
        ...transaction,
        date,
        ...(settledDate ? { settledDate } : {}),
      };
    });
    return {
      value: {
        accounts: accounts.records.map((account) => ({ ...account, type: normalizeAccountType(account.type) })),
        tx: financeTx,
        budgets,
        goals: goals.records,
        recurring: recurring.records,
      },
      invalidCount,
    };
  }
  if (k === 'habits') {
    const result = normalizeHabits(v);
    return { value: result.records, invalidCount: result.rejectedCount };
  }
  if (k === 'cycleLog') {
    if (!isPlainObject(v)) return { value: d, invalidCount: 1 };
    const entries = Object.entries(v).filter(([day, log]) => isDay(day) && isValidCycleLog(log));
    return {
      value: Object.fromEntries(entries),
      invalidCount: Object.keys(v).length - entries.length,
    };
  }
  if (Array.isArray(d)) {
    const validators = {
      tasks: isValidTask,
      habits: isValidHabit,
      water: isValidWaterEntry,
      cycle: isValidCycleEntry,
      weight: isValidWeight,
      checkins: isValidCheckin,
      diary: isValidDiaryEntry,
    };
    const result = recordsOrEmpty(v, validators[k]);
    return { value: result.records, invalidCount: result.rejectedCount };
  }
  return { value: v, invalidCount: 0 };
}
