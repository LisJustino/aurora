import { runStorageTransaction } from './core/backup-transaction.js';

import { readStorage, removeStorage, writeStorage } from './services/storage.js';
import { $, $$, esc, h, raw } from './utils/dom.js';
import { brl, parseMoney } from './utils/currency.js';
import {
  addDays, clock, dayDiff, DIAS, dk, dur, isoDay, isDay, longDate,
  MESES, MESES_L, pad, pk, shortDate, today,
} from './utils/dates.js';
import { newId } from './utils/ids.js';
import {
  actionNeedsProfileSetup,
  PROFILE_ACCESS_CHANGES,
  PROFILE_ACCESS_FORMS,
} from './core/access-control.js';
import { filterValidRecords, isPlainObject } from './core/data-integrity.js';
import { resolveRoute } from './core/router.js';
import {
  accountBalance as balanceForAccount,
  byCategory as summarizeByCategory,
  cardInfo as calculateCardInfo,
  invoiceMonth,
  isCreditAccount,
  isPaid as transactionIsPaid,
  monthStats as summarizeMonth,
  netAccountBalance,
  signedAmount,
} from './features/finance/calculations.js';
import { loadStudiesTemplate, renderStudiesTemplate } from './features/studies/template.js';
import {
  advancePomodoro,
  effectivePomodoroSettings,
  LONG_BREAK_SECONDS,
  POMODORO_PRESETS,
  POMODOROS_PER_LONG_BREAK,
  phaseDurationSeconds,
  phaseElapsedSeconds,
  studyElapsedSeconds,
} from './features/studies/pomodoro.js';
import { playPomodoroChime } from './features/studies/pomodoro-audio.js';
import { loadWaterTemplate, renderWaterTemplate } from './features/water/template.js';
import {
  createSuggestedHabits,
  habitIsComplete,
  habitMonthDays,
  habitMonthStats,
  habitStats,
  isValidHabit,
  normalizeHabits,
  SUGGESTED_HABITS,
} from './features/habits/model.js';
import { estimateWaterGoal } from './features/habits/water-goal.js';
import {
  DEFAULT_VISIBLE_MENU_ITEMS,
  DEFAULT_MENU_ORDER,
  defaultMenuPreferences,
  HIDDEN_MENU_IDS,
  isDefaultMenuPreferences,
  isValidMenuOrder,
  isValidVisibleMenuItems,
  MENU_ITEMS,
  moveMenuItem,
  normalizeMenuOrder,
  normalizeVisibleMenuItems,
  orderMenuItems,
} from './features/navigation/menu.js';
import { tasksForWeek, weekDays, weeklyReview } from './features/planning/week.js';
import { nextDue } from './features/planning/recurrence.js';
import { searchRecords } from './features/search/search.js';
import { estimatedCyclePhase } from './features/cycle/phases.js';
import {
  getAccountOptions,
  getAccountState,
  getCalendarStatus,
  getCurrentAccount,
  importAccountState,
  logoutAccount,
  replaceAccountState,
  syncCalendar,
} from './services/account-api.js';
import { ACCOUNT_SLICES, createAccountSnapshot, readAccountSnapshot } from './features/account/state.js';

'use strict';
/* ========== Núcleo: templates, datas, estado e persistência ========== */
const weekStartDay = () => { try { return settingsView().look.weekStart === 0 ? 0 : 1; } catch (e) { return 1; } };
const REPEATS = { none: 'Nunca', day: 'Todo dia', weekday: 'Dias úteis', week: 'Toda semana', month: 'Todo mês', year: 'Todo ano' };
const REMINDS = [['', 'Sem lembrete'], ['0', 'Na hora'], ['10', '10 min antes'], ['30', '30 min antes'], ['60', '1 hora antes'], ['1440', '1 dia antes']];
const isTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const orderOf = (t) => (t.order != null ? t.order : t.createdAt || 0);
function parseTags(raw_) {
  const tags = []; const title = String(raw_).replace(/(^|\s)#([\p{L}\d_-]{1,24})/gu, (m, sp, tg) => { const k = tg.toLowerCase(); if (!tags.includes(k)) tags.push(k); return sp; }).replace(/\s{2,}/g, ' ').trim();
  return { title: title || String(raw_).trim(), tags };
}
const allTags = () => [...new Set(S.tasks.flatMap((t) => t.tags || []))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const norm = (s) => String(s).toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[̀-ͯ]/g, '');
const plural = (n, a, b) => n === 1 ? a : b;

const PALETTES = {
  rose: ['Rosé', '#c8a19e', '#78504c'], coral: ['Coral', '#e07a5f', '#b5432a'], crimson: ['Carmim', '#d6455d', '#a8213a'], plum: ['Ameixa', '#a24f9e', '#7c2f78'],
  lavender: ['Lavanda', '#9a86b2', '#75618e'], indigo: ['Índigo', '#6a67d8', '#4a46b8'], ocean: ['Oceano', '#3b6fd1', '#274da6'], sky: ['Céu', '#4f9be0', '#1f68b3'],
  teal: ['Turquesa', '#2fa3b0', '#12707c'], mint: ['Menta', '#4fb59a', '#1f7a63'], sage: ['Sálvia', '#829a89', '#5f7967'], amber: ['Âmbar', '#d99a2b', '#8a5a00'],
  earth: ['Terra', '#ad8c76', '#795b47'], graphite: ['Grafite', '#7b8794', '#46505b']
};
const LIST_COLORS = ['#c97994', '#e07a5f', '#d9a05b', '#a3b55a', '#5fa68a', '#5aa5b8', '#7c8fd4', '#8a7ac4', '#a24f9e', '#d6455d', '#8b8b95', '#ad8c76'];
const CAT_ICONS = ['utensils', 'home', 'car', 'heart', 'book', 'sparkles', 'bag', 'repeat', 'user', 'tag', 'wallet', 'plus', 'trendUp', 'calendar', 'card', 'bank'];
const DEF_LISTS = [{ name: 'Pessoal', color: '#c97994' }];
const DEF_CATS = {
  out: [['Alimentação', '#c97994', 'utensils'], ['Moradia', '#7c8fd4', 'home'], ['Transporte', '#5fa68a', 'car'], ['Saúde', '#d9a05b', 'heart'], ['Educação', '#8a7ac4', 'book'], ['Lazer', '#d27a6a', 'sparkles'], ['Compras', '#5aa5b8', 'bag'], ['Assinaturas', '#a3b55a', 'repeat'], ['Cuidados pessoais', '#b78a6e', 'user'], ['Outros', '#8b8b95', 'tag']],
  in: [['Salário', '#3d9a6b', 'wallet'], ['Renda extra', '#5fb08a', 'plus'], ['Rendimentos', '#7bb89c', 'trendUp'], ['Presente', '#8fc7a8', 'sparkles'], ['Reembolso', '#4f9a74', 'repeat'], ['Outros', '#8b8b95', 'tag']]
};
const defCats = () => ({ out: DEF_CATS.out.map(([name, color, icon]) => ({ name, color, icon })), in: DEF_CATS.in.map(([name, color, icon]) => ({ name, color, icon })) });
const catNames = (k) => S.settings.cats[k].map((c) => c.name);
const catInfo = (k, n) => { const L = S.settings.cats[k]; const c = L.find((x) => x.name === n) || (n === 'Estudos' && L.find((x) => x.name === 'Educação')); return c ? { c: c.color, i: c.icon } : { c: '#8b8b95', i: 'tag' }; };
const LOOK_DEFAULT = { mode: 'auto', custom: '#7c6cf0', density: 'comfy', font: 'm', contrast: false, readable: false, highlightLinks: false, reduceMotion: false, weekStart: 1, start: 'inicio' };
const LEGACY_START_PAGES = { inicio: 'Início', planejar: 'Planejar', estudos: 'Estudos' };
const hexOk = (v) => /^#[0-9a-f]{6}$/i.test(String(v));
function lum(hex) { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
function darkenFor(hex) { let c = hex; for (let i = 0; i < 40 && 1.05 / (lum(c) + .05) < 5; i++) { const n = [1, 3, 5].map((j) => Math.round(parseInt(c.slice(j, j + 2), 16) * .93).toString(16).padStart(2, '0')); c = '#' + n.join(''); } return c; }
function paletteColors(t, look) { if (t === 'custom') { const p = hexOk(look.custom) ? look.custom : LOOK_DEFAULT.custom; return [p, darkenFor(p)]; } const x = PALETTES[t] || PALETTES.rose; return [x[1], x[2]]; }
const ACCOUNT_TYPES = { checking: 'Conta corrente', savings: 'Poupança', cash: 'Dinheiro', credit: 'Cartão de crédito' };
const OTHER_BANK = 'other';
const BANKS = {
  nubank: { name: 'Nubank', logo: new URL('../assets/bank-logos/18236120.svg', import.meta.url).href },
  itau: { name: 'Itaú', logo: new URL('../assets/bank-logos/60701190.svg', import.meta.url).href },
  bradesco: { name: 'Bradesco', logo: new URL('../assets/bank-logos/60746948.svg', import.meta.url).href },
  banco_do_brasil: { name: 'Banco do Brasil', logo: new URL('../assets/bank-logos/00000000.svg', import.meta.url).href },
  santander: { name: 'Santander', logo: new URL('../assets/bank-logos/90400888.svg', import.meta.url).href },
  caixa: { name: 'Caixa', logo: new URL('../assets/bank-logos/00360305.svg', import.meta.url).href },
  inter: { name: 'Inter', logo: new URL('../assets/bank-logos/00416968.svg', import.meta.url).href },
  c6: { name: 'C6 Bank', logo: new URL('../assets/bank-logos/31872495.svg', import.meta.url).href },
  picpay: { name: 'PicPay', logo: new URL('../assets/bank-logos/22896431.svg', import.meta.url).href },
  mercado_pago: { name: 'Mercado Pago', logo: new URL('../assets/bank-logos/10573521.svg', import.meta.url).href },
  sicredi: { name: 'Sicredi', logo: new URL('../assets/bank-logos/01181521.svg', import.meta.url).href },
  sicoob: { name: 'Sicoob', logo: new URL('../assets/bank-logos/02038232.svg', import.meta.url).href },
};
const AREAS = { pomodoro: ['Pomodoro', 'Ciclos de foco e pausa para organizar seu tempo'], finances: ['Finanças', 'Contas, entradas e saídas'], studies: ['Estudos', 'Cronômetro, matérias e histórico de estudos'], cycle: ['Ciclo', 'Registro e estimativas'], habits: ['Hábitos', 'Rotinas e histórico semanal'] };
const SEX = { f: 'Feminino', m: 'Masculino', o: 'Outro', n: 'Prefiro não informar' };
const waterWhy = (c) => `${c.kg.toLocaleString('pt-BR')} kg × ${c.per} ml = ${c.exact.toLocaleString('pt-BR')} ml, arredondado para ${c.ml.toLocaleString('pt-BR')} ml${c.assumed ? ' (sem a idade, usei 35 ml/kg)' : ''}.`;
const PRIO = { low: 'Baixa', normal: 'Normal', high: 'Alta' };
const HOME_BLOCKS = [
  ['summary', 'Resumo do dia', 'Indicadores de estudos, tarefas sem data e hidratação.'],
  ['quick', 'Adicionar tarefa', 'Campo rápido para registrar o próximo passo.'],
  ['habits', 'Hábitos de hoje', 'Check-ins e acompanhamento da rotina.'],
  ['today', 'Plano de hoje', 'Tarefas pendentes, atrasadas e concluídas.'],
];
const HOME_BLOCK_IDS = HOME_BLOCKS.map(([id]) => id);
const defaultHomeLayout = () => ({ order: [...HOME_BLOCK_IDS], visible: [...HOME_BLOCK_IDS] });
function normalizeHomeLayout(value) {
  const layout = isPlainObject(value) ? value : {};
  const order = Array.isArray(layout.order) ? layout.order.filter((id) => HOME_BLOCK_IDS.includes(id)) : [];
  const visible = Array.isArray(layout.visible) ? layout.visible.filter((id) => HOME_BLOCK_IDS.includes(id)) : HOME_BLOCK_IDS;
  return {
    order: [...new Set(order), ...HOME_BLOCK_IDS.filter((id) => !order.includes(id))],
    visible: [...new Set(visible)],
  };
}

/* ---------- Estado ---------- */
const defaults = () => ({
  tasks: [], subjects: [], sessions: [],
  habits: [],
  timer: { elapsedSeconds: 0, startedAt: null, subjectId: '', phase: 'focus', phaseElapsedSeconds: 0, completedPomodoros: 0, dailyCompletedPomodoros: 0, dailyCompletedOn: '' },
  pomodoro: { elapsedSeconds: 0, startedAt: null, phase: 'focus', phaseElapsedSeconds: 0, completedPomodoros: 0, dailyCompletedPomodoros: 0, dailyCompletedOn: '' },
  settings: { profile: { name: '', sex: '', age: null, weightKg: null, heightCm: null }, areas: { pomodoro: false, finances: false, studies: false, gym: false, water: false, cycle: false, habits: false }, theme: 'rose', look: { ...LOOK_DEFAULT }, lists: DEF_LISTS.map((x) => ({ ...x })), cats: defCats(), weightTracking: false, accountTypes: ['checking', 'cash'], onboardingComplete: false, introSeen: false, prefs: { studyGoalMin: 120, waterGoalMl: 2000, menuOrder: [...DEFAULT_MENU_ORDER], visibleMenuItems: [...DEFAULT_VISIBLE_MENU_ITEMS], homeLayout: defaultHomeLayout(), pomodoro: { on: false, preset: 'classic', focusMin: 25, breakMin: 5 }, lastBackup: null, sample: false } },
  water: [], gym: { templates: [], logs: [] }, finance: { accounts: [], tx: [], budgets: {}, goals: [], recurring: [] }, cycle: [], cycleLog: {}, weight: [],
});
const SLICES = Object.keys(defaults());
let S = defaults();
const ui = { dragId: null, alerts: {}, fired: {}, snooze: {}, notificationsOpen: false, accessibilityOpen: false, navigationOpen: false, planView: 'lista', taskCal: dk().slice(0, 7), taskWeek: today(), taskDay: dk(), habitMonth: today().slice(0, 7), habitSuggestions: null, profileDraft: null, settingsDraft: null, settingsDraftBase: null, route: 'inicio', status: 'local', toast: null, dlg: null, dlgPending: null, confirmPrevious: null, confirmedAction: null, returnDialog: null, focusActive: false, settingsTab: 'profile', exploreNoticeDismissed: false, account: { status: 'idle', options: null, user: null, remote: null, revision: 0, ready: false, busy: false, lockUi: false, error: '', calendar: null, lastSyncedAt: null }, filters: { f: 'todas', q: '', sort: 'prazo' }, finMonth: dk().slice(0, 7), finTab: 'resumo', finFilter: 'todos', finAcc: '', finQ: '', finView: 'lista', finDay: '', finCat: '', repKind: 'out', calMonth: dk().slice(0, 7), openDetails: {}, persistFailed: new Set(), persistBlocked: new Set(), integrityIssues: {} };
const stamps = {};
const cloneSettings = (settings) => JSON.parse(JSON.stringify(settings));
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
function settingsView() {
  return ui.settingsDraft
    ? mergeSettingsDraft(ui.settingsDraftBase, ui.settingsDraft, S.settings)
    : S.settings;
}
function refreshSettingsSaveControls() {
  const dirty = settingsDraftDirty();
  document.querySelectorAll('[data-settings-save-button]').forEach((button) => { button.disabled = !dirty; });
  document.querySelectorAll('[data-settings-discard-button]').forEach((button) => {
    button.disabled = !dirty;
    button.hidden = !dirty;
  });
}
function updateSettingsDraft(update, shouldRender = true) {
  if (!ui.settingsDraft) {
    ui.settingsDraftBase = cloneSettings(S.settings);
    ui.settingsDraft = cloneSettings(S.settings);
  }
  update(ui.settingsDraft);
  if (shouldRender) render();
  else refreshSettingsSaveControls();
}
function settingsDraftDirty() {
  return Boolean(ui.settingsDraft && JSON.stringify(settingsView()) !== JSON.stringify(S.settings));
}
function saveSettingsDraft() {
  if (!settingsDraftDirty()) return;
  const previousSettings = S.settings;
  S.settings = normalizeSettings(settingsView());
  if (!saveSlices('settings')) {
    S.settings = previousSettings;
    render();
    return;
  }
  ui.settingsDraft = null;
  ui.settingsDraftBase = null;
  render();
  toast('Configurações salvas.');
}
function settingsSaveButton(label = 'Salvar') {
  const dirty = settingsDraftDirty();
  return h`<div class="row settings-save-actions"><button class="btn back" type="button" data-settings-discard-button data-action="discard-settings" ${dirty ? '' : raw('disabled hidden')}>Descartar alterações</button><button class="btn primary" type="submit" data-settings-save-button ${dirty ? '' : raw('disabled')}>${label}</button></div>`;
}
let studiesTemplate = null;
let studiesTemplatePromise = null;
let studiesTemplateError = false;
let waterTemplate = null;
let waterTemplatePromise = null;
let waterTemplateError = false;
let renderedRoute = null;

function normalizeSettings(s) {
  const d = defaults().settings;
  const source = isPlainObject(s) ? s : {};
  const profile = isPlainObject(source.profile) ? source.profile : {};
  const areas = isPlainObject(source.areas) ? source.areas : {};
  const prefs = isPlainObject(source.prefs) ? source.prefs : {};
  const pomodoro = isPlainObject(prefs.pomodoro) ? prefs.pomodoro : {};
  const o = { ...d, ...source };
  o.profile = { ...d.profile, ...profile };
  o.profile.name = typeof profile.name === 'string' ? profile.name.slice(0, 50) : d.profile.name;
  o.profile.sex = Object.hasOwn(SEX, profile.sex) ? profile.sex : '';
  o.profile.age = Number.isInteger(profile.age) && profile.age >= 5 && profile.age <= 120 ? profile.age : null;
  o.profile.weightKg = Number.isFinite(profile.weightKg) && profile.weightKg >= 20 && profile.weightKg <= 400 ? profile.weightKg : null;
  o.profile.heightCm = Number.isInteger(profile.heightCm) && profile.heightCm >= 80 && profile.heightCm <= 250 ? profile.heightCm : null;
  o.areas = Object.fromEntries(Object.keys(d.areas).map((key) => [key, typeof areas[key] === 'boolean' ? areas[key] : d.areas[key]]));
  o.prefs = { ...d.prefs, ...prefs };
  o.prefs.menuOrder = normalizeMenuOrder(prefs.menuOrder);
  o.prefs.visibleMenuItems = normalizeVisibleMenuItems(prefs.visibleMenuItems);
  o.prefs.homeLayout = normalizeHomeLayout(prefs.homeLayout);
  o.prefs.pomodoro = { ...d.prefs.pomodoro, ...pomodoro };
  o.prefs.pomodoro.on = typeof pomodoro.on === 'boolean' ? pomodoro.on : d.prefs.pomodoro.on;
  o.prefs.pomodoro.preset = ['classic', 'custom'].includes(pomodoro.preset)
    ? pomodoro.preset
    : Object.hasOwn(pomodoro, 'focusMin') || Object.hasOwn(pomodoro, 'breakMin')
      ? 'custom'
      : d.prefs.pomodoro.preset;
  o.prefs.pomodoro.focusMin = Number.isInteger(pomodoro.focusMin) && pomodoro.focusMin >= 5 && pomodoro.focusMin <= 120 ? pomodoro.focusMin : d.prefs.pomodoro.focusMin;
  o.prefs.pomodoro.breakMin = Number.isInteger(pomodoro.breakMin) && pomodoro.breakMin >= 1 && pomodoro.breakMin <= 60 ? pomodoro.breakMin : d.prefs.pomodoro.breakMin;
  o.prefs.studyGoalMin = Number.isInteger(prefs.studyGoalMin) && prefs.studyGoalMin >= 10 && prefs.studyGoalMin <= 1440 ? prefs.studyGoalMin : d.prefs.studyGoalMin;
  o.prefs.waterGoalMl = Number.isInteger(prefs.waterGoalMl) && prefs.waterGoalMl >= 500 && prefs.waterGoalMl <= 10000 ? prefs.waterGoalMl : d.prefs.waterGoalMl;
  o.prefs.sample = typeof prefs.sample === 'boolean' ? prefs.sample : d.prefs.sample;
  o.prefs.lastBackup = typeof prefs.lastBackup === 'string' && Number.isFinite(Date.parse(prefs.lastBackup)) ? prefs.lastBackup : null;
  o.weightTracking = typeof source.weightTracking === 'boolean' ? source.weightTracking : d.weightTracking;
  o.onboardingComplete = typeof source.onboardingComplete === 'boolean' ? source.onboardingComplete : d.onboardingComplete;
  o.introSeen = typeof source.introSeen === 'boolean' ? source.introSeen : o.onboardingComplete;
  const L = { ...LOOK_DEFAULT, ...(isPlainObject(source.look) ? source.look : {}) };
  if (!['auto', 'light', 'dark'].includes(L.mode)) L.mode = 'auto';
  if (!['comfy', 'compact'].includes(L.density)) L.density = 'comfy';
  if (!['s', 'm', 'l'].includes(L.font)) L.font = 'm';
  if (typeof L.contrast !== 'boolean') L.contrast = LOOK_DEFAULT.contrast;
  if (typeof L.readable !== 'boolean') L.readable = LOOK_DEFAULT.readable;
  if (typeof L.highlightLinks !== 'boolean') L.highlightLinks = LOOK_DEFAULT.highlightLinks;
  if (typeof L.reduceMotion !== 'boolean') L.reduceMotion = LOOK_DEFAULT.reduceMotion;
  L.weekStart = Number(L.weekStart) === 0 ? 0 : 1;
  L.start = 'inicio';
  if (!hexOk(L.custom)) L.custom = LOOK_DEFAULT.custom;
  o.look = L;
  const cleanL = (a, withIcon) => (Array.isArray(a) ? a : []).filter((x) => x && typeof x.name === 'string' && x.name.trim()).slice(0, 60).map((x) => ({ name: x.name.trim().slice(0, 30), color: hexOk(x.color) ? x.color : '#8b8b95', ...(withIcon ? { icon: CAT_ICONS.includes(x.icon) ? x.icon : 'tag' } : (typeof x.folder === 'string' && x.folder.trim() ? { folder: x.folder.trim().slice(0, 30) } : {})) }));
  o.lists = cleanL(s?.lists); if (!o.lists.length) o.lists = DEF_LISTS.map((x) => ({ ...x }));
  const dc = defCats(); o.cats = { out: cleanL(s?.cats?.out, true), in: cleanL(s?.cats?.in, true) };
  if (!o.cats.out.length) o.cats.out = dc.out; if (!o.cats.in.length) o.cats.in = dc.in;
  if (!PALETTES[o.theme] && o.theme !== 'custom') o.theme = 'rose';
  o.accountTypes = Array.isArray(source.accountTypes)
    ? [...new Set(source.accountTypes.filter((key) => Object.hasOwn(ACCOUNT_TYPES, key)))]
    : d.accountTypes;
  return o;
}
const optional = (record, key, predicate) => !Object.hasOwn(record, key) || predicate(record[key]);
const isText = (value) => typeof value === 'string';
const isNonEmptyText = (value) => isText(value) && value.trim().length > 0;
const isFiniteValue = (value) => typeof value === 'number' && Number.isFinite(value);
const isSafeInteger = (value) => Number.isSafeInteger(value);
const isIsoTimestamp = (value) => isText(value) && Number.isFinite(Date.parse(value));
const isValidTask = (record) => isPlainObject(record)
  && isNonEmptyText(record.id) && isText(record.title)
  && optional(record, 'done', (value) => typeof value === 'boolean')
  && optional(record, 'tag', isText)
  && optional(record, 'dueDate', (value) => value === null || isDay(value))
  && optional(record, 'priority', (value) => ['low', 'normal', 'high'].includes(value))
  && optional(record, 'createdAt', isFiniteValue)
  && optional(record, 'doneAt', (value) => value === undefined || isIsoTimestamp(value))
  && optional(record, 'time', isTime)
  && optional(record, 'repeat', (value) => Object.hasOwn(REPEATS, value))
  && optional(record, 'remind', (value) => Number.isFinite(value) && value >= 0 && value <= 1440)
  && optional(record, 'tags', (value) => Array.isArray(value) && value.every(isText))
  && optional(record, 'notes', isText)
  && optional(record, 'order', isFiniteValue)
  && optional(record, 'groupId', isText)
  && optional(record, 'groupTitle', isText)
  && optional(record, 'sample', (value) => typeof value === 'boolean')
  && optional(record, 'subtasks', (value) => Array.isArray(value) && value.every((item) => (
    isPlainObject(item) && isText(item.title)
      && optional(item, 'id', isNonEmptyText)
      && optional(item, 'done', (done) => typeof done === 'boolean')
  )));
const isValidSubject = (record) => isPlainObject(record)
  && isNonEmptyText(record.id) && isText(record.name)
  && optional(record, 'archived', (value) => typeof value === 'boolean');
const isValidSession = (record) => isPlainObject(record)
  && isNonEmptyText(record.id) && isText(record.subjectId) && isText(record.subjectName)
  && isFiniteValue(record.durationSeconds) && record.durationSeconds >= 0
  && isIsoTimestamp(record.completedAt);
const isValidWaterEntry = (record) => isPlainObject(record)
  && isNonEmptyText(record.id) && isFiniteValue(record.ml) && record.ml > 0
  && isIsoTimestamp(record.at);
const isValidGymTemplate = (record) => isPlainObject(record)
  && isNonEmptyText(record.id) && isText(record.name)
  && Array.isArray(record.exercises) && record.exercises.every(isText);
const isValidGymLog = (record) => isPlainObject(record)
  && isNonEmptyText(record.id) && isDay(record.date)
  && optional(record, 'name', isText)
  && optional(record, 'minutes', isFiniteValue)
  && optional(record, 'notes', isText);
const isValidAccount = (record) => isPlainObject(record)
  && isNonEmptyText(record.id) && isText(record.name)
  && Object.hasOwn(ACCOUNT_TYPES, record.type)
  && isSafeInteger(record.initialCents)
  && optional(record, 'bank', isText)
  && optional(record, 'limitCents', (value) => isSafeInteger(value) && value >= 0)
  && optional(record, 'closingDay', (value) => Number.isInteger(value) && value >= 0 && value <= 31)
  && optional(record, 'dueDay', (value) => Number.isInteger(value) && value >= 0 && value <= 31);
const isValidTransaction = (record) => isPlainObject(record)
  && isNonEmptyText(record.id) && ['in', 'out', 'tr'].includes(record.type)
  && isNonEmptyText(record.accountId) && isSafeInteger(record.cents) && record.cents > 0
  && isDay(record.date)
  && optional(record, 'category', isText)
  && optional(record, 'desc', isText)
  && optional(record, 'paid', (value) => typeof value === 'boolean')
  && optional(record, 'createdAt', isFiniteValue)
  && optional(record, 'toAccountId', isNonEmptyText)
  && (record.type !== 'tr' || isNonEmptyText(record.toAccountId));
const isValidGoal = (record) => isPlainObject(record)
  && isNonEmptyText(record.id) && isText(record.name)
  && isSafeInteger(record.targetCents) && record.targetCents > 0
  && isSafeInteger(record.savedCents) && record.savedCents >= 0
  && optional(record, 'deadline', (value) => value === '' || value === null || isDay(value));
const isValidRecurring = (record) => isPlainObject(record)
  && isNonEmptyText(record.id) && ['in', 'out'].includes(record.type)
  && isNonEmptyText(record.accountId) && isText(record.category)
  && isSafeInteger(record.cents) && record.cents > 0
  && Number.isInteger(record.day) && record.day >= 1 && record.day <= 31
  && /^\d{4}-(0[1-9]|1[0-2])$/.test(record.startYM)
  && optional(record, 'lastYM', (value) => value === null || /^\d{4}-(0[1-9]|1[0-2])$/.test(value))
  && optional(record, 'desc', isText)
  && optional(record, 'firstPaid', (value) => typeof value === 'boolean')
  && optional(record, 'paused', (value) => typeof value === 'boolean');
const isValidCycleLog = (record) => isPlainObject(record)
  && ['flow', 'energy', 'sleep', 'discharge', 'note'].every((key) => optional(record, key, isText))
  && ['pain', 'mood', 'digestion', 'skin'].every((key) => optional(record, key, (value) => Array.isArray(value) && value.every(isText)));
const isValidCycleEntry = (record) => isPlainObject(record)
  && isDay(record.start)
  && optional(record, 'end', (value) => value === null || (isDay(value) && value >= record.start));
const isValidWeight = (record) => isPlainObject(record)
  && isNonEmptyText(record.id) && isFiniteValue(record.kg)
  && record.kg >= 20 && record.kg <= 400 && isDay(record.date);
const recordsOrEmpty = (value, validator) => value == null
  ? { records: [], rejectedCount: 0 }
  : filterValidRecords(value, validator);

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
    if (Object.hasOwn(profile, 'sex') && profile.sex !== undefined && profile.sex !== '' && !Object.hasOwn(SEX, profile.sex)) issues++;
    if (Object.hasOwn(profile, 'age') && profile.age !== undefined && profile.age !== null && !(Number.isInteger(profile.age) && profile.age >= 5 && profile.age <= 120)) issues++;
    if (Object.hasOwn(profile, 'weightKg') && profile.weightKg !== undefined && profile.weightKg !== null && !(isFiniteValue(profile.weightKg) && profile.weightKg >= 20 && profile.weightKg <= 400)) issues++;
    if (Object.hasOwn(profile, 'heightCm') && profile.heightCm !== undefined && profile.heightCm !== null && !(Number.isInteger(profile.heightCm) && profile.heightCm >= 80 && profile.heightCm <= 250)) issues++;
  }
  if (isPlainObject(value.areas)) {
    issues += Object.keys(defaults().settings.areas)
      .filter((key) => Object.hasOwn(value.areas, key) && typeof value.areas[key] !== 'boolean').length;
  }
  if (isPlainObject(value.prefs)) {
    const prefs = value.prefs;
    if (Object.hasOwn(prefs, 'menuOrder') && prefs.menuOrder !== undefined
      && !isValidMenuOrder(prefs.menuOrder)) issues++;
    if (Object.hasOwn(prefs, 'visibleMenuItems') && prefs.visibleMenuItems !== undefined
      && !isValidVisibleMenuItems(prefs.visibleMenuItems)) issues++;
    if (Object.hasOwn(prefs, 'pomodoro') && prefs.pomodoro !== undefined && !isPlainObject(prefs.pomodoro)) issues++;
    ['studyGoalMin', 'waterGoalMl'].forEach((key) => {
      if (Object.hasOwn(prefs, key) && prefs[key] !== undefined
        && !(Number.isInteger(prefs[key])
          && (key === 'studyGoalMin' ? prefs[key] >= 10 && prefs[key] <= 1440 : prefs[key] >= 500 && prefs[key] <= 10000))) issues++;
    });
    if (Object.hasOwn(prefs, 'sample') && prefs.sample !== undefined && typeof prefs.sample !== 'boolean') issues++;
    if (Object.hasOwn(prefs, 'lastBackup') && prefs.lastBackup !== undefined && prefs.lastBackup !== null
      && (!isText(prefs.lastBackup) || !Number.isFinite(Date.parse(prefs.lastBackup)))) issues++;
    if (isPlainObject(prefs.pomodoro)) {
      const pomodoro = prefs.pomodoro;
      if (Object.hasOwn(pomodoro, 'on') && pomodoro.on !== undefined && typeof pomodoro.on !== 'boolean') issues++;
      if (Object.hasOwn(pomodoro, 'preset') && pomodoro.preset !== undefined && !['classic', 'custom'].includes(pomodoro.preset)) issues++;
      if (Object.hasOwn(pomodoro, 'focusMin') && pomodoro.focusMin !== undefined
        && !(Number.isInteger(pomodoro.focusMin) && pomodoro.focusMin >= 5 && pomodoro.focusMin <= 120)) issues++;
      if (Object.hasOwn(pomodoro, 'breakMin') && pomodoro.breakMin !== undefined
        && !(Number.isInteger(pomodoro.breakMin) && pomodoro.breakMin >= 1 && pomodoro.breakMin <= 60)) issues++;
    }
  }
  if (Object.hasOwn(value, 'look') && isPlainObject(value.look)) {
    const look = value.look;
    if (Object.hasOwn(look, 'mode') && look.mode !== undefined && !['auto', 'light', 'dark'].includes(look.mode)) issues++;
    if (Object.hasOwn(look, 'density') && look.density !== undefined && !['comfy', 'compact'].includes(look.density)) issues++;
    if (Object.hasOwn(look, 'font') && look.font !== undefined && !['s', 'm', 'l'].includes(look.font)) issues++;
    if (Object.hasOwn(look, 'contrast') && look.contrast !== undefined && typeof look.contrast !== 'boolean') issues++;
    if (Object.hasOwn(look, 'readable') && look.readable !== undefined && typeof look.readable !== 'boolean') issues++;
    if (Object.hasOwn(look, 'highlightLinks') && look.highlightLinks !== undefined && typeof look.highlightLinks !== 'boolean') issues++;
    if (Object.hasOwn(look, 'reduceMotion') && look.reduceMotion !== undefined && typeof look.reduceMotion !== 'boolean') issues++;
    if (Object.hasOwn(look, 'weekStart') && look.weekStart !== undefined
      && ![0, 1, '0', '1'].includes(look.weekStart)) issues++;
    if (Object.hasOwn(look, 'start') && look.start !== undefined     && !Object.hasOwn(LEGACY_START_PAGES, look.start)) issues++;
    if (Object.hasOwn(look, 'custom') && look.custom !== undefined && !hexOk(look.custom)) issues++;
  }
  if (Object.hasOwn(value, 'theme') && value.theme !== undefined && !PALETTES[value.theme] && value.theme !== 'custom') issues++;
  if (Object.hasOwn(value, 'weightTracking') && value.weightTracking !== undefined && typeof value.weightTracking !== 'boolean') issues++;
  if (Object.hasOwn(value, 'onboardingComplete') && value.onboardingComplete !== undefined && typeof value.onboardingComplete !== 'boolean') issues++;
  if (Object.hasOwn(value, 'introSeen') && value.introSeen !== undefined && typeof value.introSeen !== 'boolean') issues++;
  if (Object.hasOwn(value, 'lists') && value.lists !== undefined) {
    if (!Array.isArray(value.lists)) issues++;
    else issues += value.lists.filter((item) => !isPlainObject(item) || !isNonEmptyText(item.name)
      || optional(item, 'color', hexOk)
      === false || optional(item, 'folder', isText) === false).length;
  }
  if (Object.hasOwn(value, 'accountTypes') && value.accountTypes !== undefined) {
    if (!Array.isArray(value.accountTypes)) issues++;
    else issues += value.accountTypes.filter((key) => !Object.hasOwn(ACCOUNT_TYPES, key)).length;
  }
  if (Object.hasOwn(value, 'cats') && value.cats !== undefined) {
    if (!isPlainObject(value.cats)) issues++;
    else ['out', 'in'].forEach((key) => {
      if (!Object.hasOwn(value.cats, key)) return;
      if (!Array.isArray(value.cats[key])) { issues++; return; }
      issues += value.cats[key].filter((item) => !isPlainObject(item) || !isNonEmptyText(item.name)
        || optional(item, 'color', hexOk) === false
        || optional(item, 'icon', (iconName) => CAT_ICONS.includes(iconName)) === false).length;
    });
  }
  return issues;
}

function normalizeSlice(k, v) {
  const d = defaults()[k];
  if (v == null) return { value: d, invalidCount: 0 };
  if (k === 'settings') {
    return { value: normalizeSettings(v), invalidCount: settingsIssueCount(v) };
  }
  if (k === 'timer' || k === 'pomodoro') {
    let invalidCount = 0;
    if (!isPlainObject(v)) return { value: d, invalidCount: 1 };
    const timer = { ...d, ...v };
    if (!isFiniteValue(timer.elapsedSeconds) || timer.elapsedSeconds < 0) { timer.elapsedSeconds = d.elapsedSeconds; invalidCount++; }
    if (timer.startedAt !== null && !isFiniteValue(timer.startedAt)) { timer.startedAt = d.startedAt; invalidCount++; }
    if (k === 'timer' && !isText(timer.subjectId)) { timer.subjectId = d.subjectId; invalidCount++; }
    if (!Object.hasOwn(v, 'phase')) {
      timer.phase = 'focus';
      timer.phaseElapsedSeconds = 0;
      timer.completedPomodoros = 0;
      if (timer.startedAt !== null) timer.startedAt = Date.now();
    } else if (!['focus', 'short-break', 'long-break'].includes(timer.phase)) {
      timer.phase = 'focus';
      invalidCount++;
    }
    if (!Number.isInteger(timer.phaseElapsedSeconds) || timer.phaseElapsedSeconds < 0 || timer.phaseElapsedSeconds > 7200) {
      timer.phaseElapsedSeconds = 0;
      invalidCount++;
    }
    if (!Number.isSafeInteger(timer.completedPomodoros) || timer.completedPomodoros < 0) {
      timer.completedPomodoros = 0;
      invalidCount++;
    }
    if (!Number.isSafeInteger(timer.dailyCompletedPomodoros) || timer.dailyCompletedPomodoros < 0) {
      timer.dailyCompletedPomodoros = 0;
      invalidCount++;
    }
    if (!Object.hasOwn(v, 'dailyCompletedOn')) {
      timer.dailyCompletedOn = '';
      timer.dailyCompletedPomodoros = 0;
    } else if (timer.dailyCompletedOn !== '' && !isDay(timer.dailyCompletedOn)) {
      timer.dailyCompletedOn = '';
      timer.dailyCompletedPomodoros = 0;
      invalidCount++;
    }
    if (!timer.dailyCompletedOn) timer.dailyCompletedPomodoros = 0;
    return { value: timer, invalidCount };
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
    else Object.entries(v.budgets || {}).forEach(([name, budget]) => {
      if (isNonEmptyText(name) && isPlainObject(budget) && isSafeInteger(budget.cents) && budget.cents > 0) budgets[name] = budget;
      else invalidCount++;
    });
    return { value: { accounts: accounts.records, tx: tx.records, budgets, goals: goals.records, recurring: recurring.records }, invalidCount };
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
      subjects: isValidSubject,
      sessions: isValidSession,
      habits: isValidHabit,
      water: isValidWaterEntry,
      cycle: isValidCycleEntry,
      weight: isValidWeight,
    };
    const result = recordsOrEmpty(v, validators[k]);
    return { value: result.records, invalidCount: result.rejectedCount };
  }
  return { value: v, invalidCount: 0 };
}

/* ---------- Persistência local ---------- */
const Persist = {
  lsKey: (k) => 'aurora.app.' + k,
  hadLocalData: false,
  loadLocal() {
    for (const k of SLICES) {
      try {
        const r = readStorage(this.lsKey(k));
        if (r == null) continue;
        this.hadLocalData = true;
        if (!isPlainObject(r) || !Object.hasOwn(r, 'v')) {
          ui.persistFailed.add(k);
          ui.persistBlocked.add(k);
          ui.integrityIssues[k] = 1;
          console.error(`Aurora: o envelope local de ${k} não tem o formato esperado; o valor original foi preservado.`);
          continue;
        }
        const normalized = normalizeSlice(k, r.v);
        S[k] = normalized.value;
        stamps[k] = isFiniteValue(r.t) ? r.t : 0;
        if (normalized.invalidCount) {
          ui.persistFailed.add(k);
          ui.persistBlocked.add(k);
          ui.integrityIssues[k] = normalized.invalidCount;
          console.error(`Aurora: ${normalized.invalidCount} registro(s) local(is) inválido(s) em ${k}; o valor original foi preservado.`);
        }
      } catch (e) {
        ui.persistFailed.add(k);
        if (e instanceof SyntaxError) {
          ui.persistBlocked.add(k);
          ui.integrityIssues[k] = 1;
        }
        console.error(`Aurora: não foi possível ler os dados locais de ${k}.`, e);
      }
    }
  },
  save(k) {
    if (ui.persistBlocked.has(k)) return false;
    const t = Date.now();
    try {
      writeStorage(this.lsKey(k), { v: S[k], t });
      stamps[k] = t;
      ui.persistFailed.delete(k);
      return true;
    } catch (e) {
      ui.persistFailed.add(k);
      console.error(`Aurora: não foi possível salvar os dados locais de ${k}.`, e);
      return false;
    }
  },
  wipe() { for (const k of SLICES) { try { removeStorage(this.lsKey(k)); } catch (e) { /* ok */ } } },
};
const saveSlices = (...ks) => {
  const saved = ks.map((k) => Persist.save(k));
  if (saved.includes(false)) toast('Alguns dados locais não puderam ser salvos ou lidos. Recarregar pode descartar alterações; faça um backup dos dados disponíveis.');
  else if (ks.some((key) => ACCOUNT_SLICES.includes(key))) queueAccountSync();
  return saved.every(Boolean);
};
const commit = (...ks) => { saveSlices(...ks); render(); };

/* ========== Ícones (SVG inline, traço arredondado) ========== */
const IC = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  calendarCheck: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/><path d="m9 15 2 2 4-4"/>',
  book: '<path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H19v17H7.5A2.5 2.5 0 0 0 5 21.5z"/><path d="M5 4.5v17"/><path d="M9 7h6"/>',
  sparkles: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H19v3"/><rect x="3" y="8" width="18" height="12" rx="3"/><circle cx="16.5" cy="14" r="1.2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chevDown: '<path d="m6 9 6 6 6-6"/>',
  chevLeft: '<path d="m15 6-6 6 6 6"/>',
  chevRight: '<path d="m9 6 6 6-6 6"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  pencil: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/><path d="M10 11v5M14 11v5"/>',
  droplet: '<path d="M12 3s6 6.2 6 10.5a6 6 0 0 1-12 0C6 9.2 12 3 12 3z"/>',
  dumbbell: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  cloud: '<path d="M7 18a4.5 4.5 0 0 1-.5-9A6 6 0 0 1 18 10a4 4 0 0 1-.5 8z"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  accessibility: '<circle cx="12" cy="4.5" r="1.5"/><path d="M4 8h16M12 8v6m0 0-4 6m4-6 5 6"/>',
  undo: '<path d="M9 7 4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 8h-3"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  inbox: '<path d="M4 13l2.5-8h11L20 13v6H4z"/><path d="M4 13h5l1 2h4l1-2h5"/>',
  scale: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 9.5a5 5 0 0 1 7 0M12 13l2-2.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
  alert: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.5h.01"/>',
  activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  archive: '<rect x="3" y="4" width="18" height="4.5" rx="1.5"/><path d="M5 8.5V20h14V8.5M10 13h4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  repeat: '<path d="M17 3l3 3-3 3"/><path d="M4 11V9a3 3 0 0 1 3-3h13"/><path d="M7 21l-3-3 3-3"/><path d="M20 13v2a3 3 0 0 1-3 3H4"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h4"/>',
  bank: '<path d="M3 10 12 4l9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>',
  bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
  utensils: '<path d="M7 3v8M4 3v5a3 3 0 0 0 6 0V3M7 11v10"/><path d="M17 3c-2 2-2.5 5-2.5 8H17v10"/>',
  car: '<path d="M5 16v-5l2-5h10l2 5v5"/><path d="M3 16h18v3H3zM7 13h.01M17 13h.01"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8" r="1"/>',
  transfer: '<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>',
  trendUp: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
  pie: '<path d="M12 3v9h9a9 9 0 1 1-9-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
  arrowDown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="2.5"/><path d="M8 20h8M12 16v4"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  bell: '<path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  note: '<path d="M5 4h14v16H5z"/><path d="M9 9h6M9 13h6M9 17h3"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
};
const icon = (n, size = 18, cls = '') => raw(`<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${IC[n] || ''}</svg>`);
const GRAD = raw('<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="auroraGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#D991AA"/><stop offset="1" stop-color="#8D4665"/></linearGradient></defs></svg>');
const brandIcon = (size = 40) => raw(`<svg width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="18" fill="url(#auroraGrad)"/><path d="M32 14 46 48h-7.5l-2.600-6.800H28.100L25.5 48H18zm0 12.5-3.200 8.5h6.400z" fill="#fff"/><circle cx="46.5" cy="17.5" r="4" fill="#FBE7D3"/></svg>`);
const configLink = () => h`<a class="inline-link" href="#config?weight" aria-label="Abrir Ajustes e editar o peso">ajustes</a>`;

/* ========== Casca, roteamento e componentes comuns ========== */
const ROUTE_TITLES = { inicio: 'Início', planejar: 'Planejar', pomodoro: 'Pomodoro', financas: 'Finanças', ciclo: 'Ciclo', habitos: 'Hábitos', config: 'Ajustes' };
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const money = (cents) => h`<span class="money">${brl(cents)}</span>`;
const expenseTitle = (name) => String(name ?? '').toLocaleLowerCase('pt-BR').replace(/^(\s*\p{L})/u, (first) => first.toLocaleUpperCase('pt-BR'));
const tabLabel = (label) => h`<span class="tab-label-group"><span class="tab-label">${label.toLowerCase()}</span><i class="tab-period" aria-hidden="true">.</i></span>`;
const brandLink = h`<a class="brand" href="#inicio" aria-label="aurora, início">${brandIcon(36)}<span class="wordmark">aurora<i>.</i></span></a>`;

const notificationCount = () => Object.keys(ui.alerts).length;
function updateDocumentTitle() {
  const title = ui.focusActive ? 'Estudos' : ROUTE_TITLES[ui.route] || 'Aurora';
  document.title = `${notificationCount() ? `(${notificationCount()}) ` : ''}${title.toLowerCase()} | aurora`;
}
function notificationButton(cls, id) {
  const count = notificationCount();
  return h`<button type="button" id="${id}" class="${cls} notification-trigger" data-action="toggle-notifications" aria-label="${count ? `Notificações, ${count} ativas` : 'Notificações'}" aria-expanded="${ui.notificationsOpen}" aria-controls="notification-panel" aria-haspopup="dialog" title="Notificações">${icon('bell', 20)}${count ? h`<span class="notification-count" aria-hidden="true">${count > 99 ? '99+' : count}</span>` : ''}${cls.includes('nl') ? h`<span>Notificações</span>` : ''}</button>`;
}
function notificationsHtml() {
  const items = Object.entries(ui.alerts).sort(([, a], [, b]) => (a.due || 0) - (b.due || 0));
  return h`<section class="notification-panel" id="notification-panel" role="dialog" aria-modal="false" aria-labelledby="notification-title" ${ui.notificationsOpen ? raw('') : raw('hidden')}>
    <header class="notification-head"><div><h2 id="notification-title">Notificações</h2><span class="small muted">${items.length ? `${items.length} ativa${items.length === 1 ? '' : 's'}` : 'Tudo em dia'}</span></div><button type="button" class="ibtn" id="notification-close" data-action="close-notifications" aria-label="Fechar notificações">${icon('close', 18)}</button></header>
    ${items.length ? h`<div class="notification-list" aria-live="polite">${items.map(([k, a]) => h`<article class="notification-item ${a.kind === 'pomodoro' ? 'pomo-notification' : ''}">
      <span class="notification-icon">${icon(a.kind === 'pomodoro' ? 'clock' : 'bell', 18)}</span>
      <div class="notification-copy"><b class="user-value">${a.title}</b><small>${a.time} · ${a.kind === 'pomodoro' ? 'Pomodoro' : a.kind === 'habit' ? 'lembrete de hábito' : 'lembrete de tarefa'}</small>${a.detail ? h`<p class="user-value">${a.detail}</p>` : ''}</div>
      <div class="notification-actions">${a.kind === 'pomodoro'
        ? h`<button class="btn sm primary" data-action="pomo-pause" data-k="${k}">Pausar ${a.phase === 'focus' ? 'foco' : 'intervalo'}</button>`
        : a.kind === 'habit'
          ? h`<button class="btn sm primary" data-action="habit-reminder-done" data-k="${k}" data-id="${a.id}">${S.habits.find((habit) => habit.id === a.id)?.tracking === 'water' ? 'Registrar água' : 'Marcar hábito'}</button>`
          : h`<button class="btn sm primary" data-action="rem-done" data-k="${k}" data-id="${a.id}">Concluir</button><button class="btn sm" data-action="rem-snooze" data-k="${k}">+10 min</button>`}<button class="ibtn" data-action="rem-dismiss" data-k="${k}" aria-label="Dispensar: ${a.title}">${icon('close', 18)}</button></div>
    </article>`)}</div>` : h`<div class="notification-empty">${icon('check', 20)}<b>Nenhuma notificação por enquanto</b><span>Lembretes de tarefas e avisos do Pomodoro aparecem aqui.</span></div>`}
  </section>`;
}
function closeNotifications(restoreFocus = true) {
  ui.notificationsOpen = false;
  render();
  if (restoreFocus) {
    const trigger = $$('.notification-trigger').find((el) => el.getClientRects().length);
    if (trigger) trigger.focus();
  }
}
function closeAccessibility(restoreFocus = true) {
  ui.accessibilityOpen = false;
  render();
  if (restoreFocus) $('#accessibility-trigger')?.focus();
}
function completionFeedback(selector) {
  requestAnimationFrame(() => {
    const target = document.querySelector(selector);
    if (!target) return;
    target.classList.remove('completion-feedback');
    void target.offsetWidth;
    target.classList.add('completion-feedback');
    setTimeout(() => target.classList.remove('completion-feedback'), 760);
  });
}
function updateAccessibilityLook(updates, focusId) {
  updateSettingsDraft((settings) => {
    settings.look = { ...settings.look, ...updates };
  });
  if (focusId) document.getElementById(focusId)?.focus();
}
function clearPomodoroNotifications(slice) {
  Object.keys(ui.alerts).forEach((key) => {
    const alert = ui.alerts[key];
    if (alert.kind === 'pomodoro' && (!slice || alert.timerSlice === slice)) delete ui.alerts[key];
  });
}
function shell(body) {
  const overdue = S.tasks.filter((t) => !t.done && t.dueDate && t.dueDate < today()).length;
  const menuItems = orderMenuItems(S.settings.prefs.menuOrder, S.settings.areas, false, S.settings.prefs.visibleMenuItems, HIDDEN_MENU_IDS);
  const compactItems = menuItems.slice(0, 4);
  const secondaryItems = menuItems.slice(4);
  const isCurrent = (id) => id === ui.route && (id !== 'planejar' || !ui.focusActive) || (id === 'estudos' && ui.focusActive);
  const navLink = ({ id, label, icon: iconName, area }, className = '') => h`<a class="${area ? 'nav-area ' : ''}${className}" href="#${id}" ${isCurrent(id) ? raw('aria-current="page"') : ''} ${id === 'planejar' ? raw('data-action="plan-home"') : id === 'estudos' ? raw('data-action="focus-go"') : ''}><span class="ni">${icon(iconName, area ? 20 : 22)}${id === 'planejar' && overdue ? h`<span class="dot" aria-label="${overdue} tarefas atrasadas"></span>` : ''}</span>${tabLabel(label)}</a>`;
  const currentInMore = secondaryItems.some(({ id }) => isCurrent(id));
  const navItems = h`${compactItems.map((item) => navLink(item, 'nav-primary'))}${secondaryItems.map((item) => navLink(item, 'nav-secondary'))}${secondaryItems.length ? h`<button type="button" class="nav-more-trigger" data-action="nav-more-toggle" aria-expanded="${String(ui.navigationOpen)}" aria-controls="nav-more-menu" ${currentInMore ? raw('aria-current="page"') : ''}><span class="ni">${icon('more', 22)}</span><span>mais</span></button><div class="nav-more-menu" id="nav-more-menu" ${ui.navigationOpen ? '' : raw('hidden')}>${secondaryItems.map((item) => navLink(item, 'nav-more-link'))}</div>` : ''}`;
  return h`${GRAD}<a class="skip" href="#main" data-action="skip">Pular para o conteúdo principal</a><div class="app">
    <!-- aria-expanded and aria-controls announce the popover state and its relationship to assistive technology. -->
    <header class="topbar">${brandLink}<nav class="nav" aria-label="Principal">${navItems}</nav><span class="header-actions"><button type="button" class="iconbtn global-create-trigger" data-action="quick-create-open" aria-label="Criar novo registro" title="Criar novo">${icon('plus', 20)}</button><button type="button" class="iconbtn global-search-trigger" data-action="search-open" aria-label="Busca global" title="Buscar (Ctrl+K)">${icon('search', 20)}</button>${notificationButton('iconbtn', 'notification-top')}<span class="accessibility-control"><button type="button" id="accessibility-trigger" class="iconbtn" data-action="accessibility-toggle" aria-label="Opções de acessibilidade" aria-expanded="${String(ui.accessibilityOpen)}" aria-haspopup="true" aria-controls="accessibility-panel" title="Opções de acessibilidade">${icon('accessibility', 20)}</button>${accessibilityPanel()}</span>${modeBtn('iconbtn')}<a class="profile-link iconbtn" href="#config" ${ui.route === 'config' ? raw('aria-current="page"') : ''} aria-label="Perfil e configurações" title="Perfil e configurações">${icon('user', 20)}</a></span></header>
    <main class="main" id="main" data-route="${ui.route}" data-view="${ui.focusActive ? 'focus' : 'default'}" tabindex="-1">
      ${notificationsHtml()}
      ${ui.route === 'inicio' && !S.settings.introSeen && !ui.exploreNoticeDismissed ? h`<section class="notice welcome-card" aria-labelledby="welcome-title"><span class="welcome-mark">${icon('sparkles', 22)}</span><div class="welcome-copy"><h2 id="welcome-title">Boas-vindas ao <span class="brand-name">Aurora</span><i>.</i></h2><p>Seu perfil é opcional: você pode criar tarefas sem preenchê-lo. A área de Estudos solicitará as informações necessárias para começar; seus dados ficam neste navegador.</p></div><div class="welcome-actions"><button class="btn primary" data-action="open-profile-setup">Personalizar o <span class="brand-name">Aurora</span></button><button class="btn ghost" data-action="explore-dismiss">Explorar primeiro</button></div></section>` : ''}
      ${body}
    </main>
    <footer class="app-footer"><span class="small muted">aurora · organização pessoal</span><span class="save-indicator" data-status="${ui.persistFailed.size ? 'warning' : 'saved'}" role="status" aria-live="polite">${ui.persistFailed.size ? 'Alterações pendentes de backup' : 'Salvo neste navegador'}</span></footer>
  </div>`;
}
function weeklyReviewView() {
  const review = weeklyReview(S.tasks, habitsWithWater(), today(), weekStartDay(), (habit, day) => habitCompletedFor(habit, day));
  const week = weekDays(today(), weekStartDay());
  const first = pk(week[0]), last = pk(week[6]);
  const nextFirst = pk(review.nextWeek.start), nextLast = pk(review.nextWeek.end);
  const completion = review.habits.scheduled
    ? Math.round(review.habits.completed / review.habits.scheduled * 100)
    : 0;
  const studySeconds = week.reduce((total, day) => total + studyOn(day), 0);
  const weekTx = S.finance.tx.filter((transaction) => transaction.date >= week[0] && transaction.date <= week[6] && transaction.type !== 'tr');
  const weekIncome = weekTx.filter((transaction) => transaction.type === 'in').reduce((total, transaction) => total + transaction.cents, 0);
  const weekOut = weekTx.filter((transaction) => transaction.type === 'out').reduce((total, transaction) => total + transaction.cents, 0);
  const overdue = S.tasks.filter((task) => !task.done && task.dueDate && task.dueDate < today()).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return h`<div class="weekly-review">
    <section class="weekly-review-hero"><div><span>FECHAMENTO SEMANAL</span><h2>Veja o que avançou<i>.</i></h2><p>${first.getDate()} ${MESES_L[first.getMonth()]}–${last.getDate()} ${MESES_L[last.getMonth()]} · use este retrato para ajustar a próxima semana.</p></div><div class="weekly-review-actions"><button class="btn primary" data-action="plan-open">${icon('plus', 16)}Planejar próxima semana</button><button class="btn" data-action="weekly-open-finances">${icon('wallet', 16)}Ver finanças</button></div></section>
    <section class="card weekly-review-main"><div class="head"><div><p class="section-kicker">SEU RITMO</p><h2>Revisão da semana<i>.</i></h2></div><span class="small muted">Atualizada hoje</span></div>
      <div class="review-stats">
        <div class="stat"><b>${review.tasks.completed}</b><span>tarefas concluídas</span></div>
        <div class="stat"><b>${completion}%</b><span>hábitos concluídos</span></div>
        <div class="stat"><b>${dur(studySeconds)}</b><span>tempo de estudo</span></div>
        <div class="stat"><b class="${weekOut > weekIncome ? 'err' : ''}">${money(weekIncome - weekOut)}</b><span>resultado financeiro</span></div>
      </div>
      <section class="review-habits" aria-labelledby="review-habits-title"><h3 id="review-habits-title">Hábitos</h3>
        ${review.habits.count
          ? h`<p>${review.habits.completed} de ${review.habits.scheduled} check-ins previstos concluídos (${completion}%). Em ${review.habits.count} ${plural(review.habits.count, 'hábito ativo', 'hábitos ativos')}.</p>`
          : h`<p class="small muted">Nenhum hábito ativo para esta revisão.</p>`}
      </section>
    </section>
    <div class="weekly-review-grid">${overdue.length ? h`<section class="card weekly-review-alert"><div class="head"><div><p class="section-kicker">PRECISA DE ATENÇÃO</p><h2>${overdue.length} ${plural(overdue.length, 'tarefa atrasada', 'tarefas atrasadas')}<i>.</i></h2></div><button class="btn ghost sm" data-action="weekly-open-overdue">Organizar</button></div><ul class="list">${overdue.slice(0, 3).map(taskRow)}</ul></section>` : h`<section class="card weekly-review-clear"><span>${icon('check', 20)}</span><div><h2>Sem tarefas atrasadas<i>.</i></h2><p>Você pode entrar na próxima semana com mais clareza.</p></div></section>`}
    <section class="card"><div class="head"><div><p class="section-kicker">OLHANDO À FRENTE</p><h2>Prioridades da próxima semana<i>.</i></h2></div><span class="small muted">${nextFirst.getDate()}–${nextLast.getDate()} ${MESES_L[nextLast.getMonth()]}</span></div>
      ${review.nextWeek.tasks.length
        ? h`<ul class="list">${review.nextWeek.tasks.map(taskRow)}</ul>`
        : empty('Semana livre por enquanto', 'Crie um plano por etapas ou adicione a próxima prioridade.', h`<button class="btn" data-action="plan-open">${icon('plus', 16)}Planejar semana</button>`, 'calendar')}
    </section></div>
    <section class="review-discovery" aria-label="Atalhos úteis"><span>PRÓXIMOS PASSOS</span><button type="button" data-action="weekly-open-studies">${icon('book', 16)}Registrar estudo</button><button type="button" data-action="weekly-open-habits">${icon('check', 16)}Revisar hábitos</button><button type="button" data-action="weekly-open-finances">${icon('wallet', 16)}Conferir gastos</button></section>
  </div>`;
}

const greet = () => { const hr = new Date().getHours(); return hr < 5 ? 'Boa madrugada' : hr < 12 ? 'Bom dia' : hr < 18 ? 'Boa tarde' : 'Boa noite'; };
const PAGE_CONTEXT = {
  Planejar: ['Organização do dia', 'Transforme prioridades em tarefas, prazos e planos possíveis.'],
  Estudos: ['Aprendizado com intenção', 'Planeje sessões, mantenha o foco e acompanhe seu ritmo de estudo.'],
  Pomodoro: ['Tempo com intenção', 'Estruture ciclos de foco e pausa no seu próprio ritmo.'],
  Finanças: ['Visão financeira', 'Acompanhe contas, movimentos e objetivos em um só lugar.'],
  Água: ['Bem-estar diário', 'Registre sua hidratação e acompanhe a meta de hoje.'],
  Ciclo: ['Acompanhamento pessoal', 'Registre sinais e acompanhe seu ciclo com privacidade.'],
  Hábitos: ['Rotina que evolui', 'Acompanhe pequenos passos e construa constância no dia a dia.'],
  Ajustes: ['Central de preferências', 'Personalize seu perfil, organize as áreas e cuide da sua experiência.'],
};
const pageTitle = (title, action = '') => {
  const [eyebrow, description] = PAGE_CONTEXT[title] || [];
  return h`<header class="page-title"><div class="page-title-copy">${eyebrow ? h`<span class="page-title-eyebrow">${eyebrow}</span>` : ''}<h1>${title.toLowerCase()}<i>.</i></h1>${description ? h`<p>${description}</p>` : ''}</div>${action}</header>`;
};
const empty = (title, text, action = '', iconName = 'sparkles') => h`<section class="empty" aria-label="${title}"><span class="eic" aria-hidden="true">${icon(iconName, 28)}</span><div class="empty-copy"><b>${title}</b><span>${text}</span></div>${action ? h`<div class="empty-action">${action}</div>` : ''}</section>`;
const ring = (done, total) => { const c = 2 * Math.PI * 32, pc = total ? done / total : 0; return h`<div class="ringw" role="img" aria-label="${done} de ${total} tarefas de hoje concluídas"><svg width="76" height="76" viewBox="0 0 76 76" aria-hidden="true"><circle class="ring-bg" cx="38" cy="38" r="32" fill="none" stroke-width="7"/><circle class="ring-fg" cx="38" cy="38" r="32" fill="none" stroke-width="7" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - pc)).toFixed(1)}" transform="rotate(-90 38 38)"/></svg><div class="rt">${done}/${total}</div></div>`; };
const areaOn = (a) => S.settings.areas[a];
function gate(area, name) {
  if (areaOn(area)) return null;
  return h`<div class="card">${empty(name + ' está desligado', 'Esta área é opcional. Ative quando quiser; você pode desligar depois sem perder o que registrou.', h`<button class="btn primary" data-action="enable-area" data-area="${area}">Ativar ${name}</button>`)}</div>`;
}
function areaNav(cur) {
  const items = orderMenuItems(S.settings.prefs.menuOrder, S.settings.areas, false, S.settings.prefs.visibleMenuItems, HIDDEN_MENU_IDS).filter(({ area }) => area);
  if (items.length < 2) return '';
  return h`<nav class="areanav scroll-x" aria-label="Áreas">${items.map(({ id, label, icon: iconName }) => h`<a href="#${id}" ${id === cur ? raw('aria-current="page"') : ''}>${icon(iconName, 16)}${tabLabel(label)}</a>`)}</nav>`;
}

/* ---------- Tarefas (reuso) ---------- */
const taskVisible = (t) => !t.done || (t.doneAt && isoDay(t.doneAt) === today());
function dueBadge(t) {
  if (!t.dueDate) return '';
  const d = dayDiff(t.dueDate, today());
  if (!t.done && d < 0) return h`<span class="badge bad">${icon('alert', 12)}Atrasada · ${shortDate(t.dueDate)}</span>`;
  if (d === 0) return h`<span class="badge warn">Hoje</span>`;
  if (d === 1) return h`<span class="badge">Amanhã</span>`;
  return h`<span class="badge">${shortDate(t.dueDate)}</span>`;
}
function taskRow(t) {
  const d = t.dueDate ? dayDiff(t.dueDate, today()) : null;
  const tm = t.time ? ' ' + t.time : '', subs = t.subtasks || [], sd = subs.filter((x) => x.done).length;
  const due = !t.dueDate ? '' : (!t.done && d < 0) ? h`<span class="m-bad">Atrasada · ${shortDate(t.dueDate)}${tm}</span>` : d === 0 ? h`<span class="m-warn">Hoje${tm}</span>` : d === 1 ? h`<span>Amanhã${tm}</span>` : h`<span>${shortDate(t.dueDate)}${tm}</span>`;
  const man = ui.route === 'planejar' && ui.filters.sort === 'manual' && !t.done;
  return h`<li class="task ${t.done ? 'done' : ''}" data-k="${t.id}" ${man ? raw('draggable="true"') : ''}>${man ? h`<span class="mvc"><button type="button" class="ibtn mv" data-action="mv-up" data-id="${t.id}" aria-label="Mover para cima: ${t.title}">${icon('arrowUp', 16)}</button><button type="button" class="ibtn mv" data-action="mv-down" data-id="${t.id}" aria-label="Mover para baixo: ${t.title}">${icon('arrowDown', 16)}</button></span>` : ''}
    <button class="chk p-${t.priority}" role="checkbox" aria-checked="${t.done}" aria-label="${t.done ? 'Reabrir' : 'Concluir'}: ${t.title}" data-action="toggle" data-id="${t.id}"><span>${icon('check', 15)}</span></button>
    <button class="tt" data-action="edit-task" data-id="${t.id}" aria-label="Editar: ${t.title}"><span class="ttl">${t.title}</span>
      <span class="meta">${due}${t.priority === 'high' ? h`<span class="m-hi">${icon('flag', 12)}Alta</span>` : t.priority === 'low' ? h`<span>Prioridade baixa</span>` : ''}${t.repeat && t.repeat !== 'none' ? h`<span class="mi" title="${REPEATS[t.repeat]}">${icon('repeat', 12)}${REPEATS[t.repeat]}</span>` : ''}${t.remind != null && t.time ? h`<span class="mi" title="Lembrete">${icon('bell', 12)}</span>` : ''}${subs.length ? h`<span class="mi">${icon('list', 12)}${sd}/${subs.length}</span>` : ''}${t.notes ? h`<span class="mi" title="Tem notas">${icon('note', 12)}</span>` : ''}${(t.tags || []).map((g) => h`<span class="tgx">#${g}</span>`)}${t.groupTitle ? h`<span>${icon('list', 12)} <span class="user-value">${t.groupTitle}</span></span>` : ''}${t.sample ? h`<span>Exemplo</span>` : ''}</span></button>
    <button class="ibtn" data-action="del-task" data-id="${t.id}" aria-label="Excluir ${t.title}">${icon('trash', 18)}</button>
  </li>`;
}
const prioOptions = (cur) => Object.entries(PRIO).map(([k, v]) => h`<option value="${k}" ${k === cur ? raw('selected') : ''}>${v}</option>`);

/* ---------- gráfico de barras semanal (SVG) ---------- */
function barChart(points, goal, unit) {
  const W = 320, H = 150, top = goal ? 30 : 14, bot = 24, bw = 28, gap = (W - bw * points.length) / (points.length + 1);
  const max = Math.max(goal || 0, ...points.map((p) => p.v), 1) * 1.1;
  const y = (v) => top + (H - top - bot) * (1 - v / max);
  const bars = points.map((p, i) => { const x = gap + i * (bw + gap), yy = y(p.v); return `<rect class="b ${p.today ? 'today' : ''}" x="${x}" y="${yy}" width="${bw}" height="${Math.max(0, H - bot - yy)}" rx="6"><title>${esc(p.label)}: ${p.v} ${unit}</title></rect><text x="${x + bw / 2}" y="${H - 7}" text-anchor="middle">${esc(p.label)}</text>`; }).join('');
  const g = goal ? `<text class="goal-label" x="4" y="16" text-anchor="start">meta ${goal} ${unit}</text><line class="g" x1="0" x2="${W}" y1="${y(goal)}" y2="${y(goal)}"/>` : '';
  const sum = points.map((p) => `${p.label}: ${p.v} ${unit}`).join(', ');
  return raw(`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Últimos 7 dias. ${esc(sum)}">${bars}${g}</svg>`);
}
const last7 = (valueOf) => Array.from({ length: 7 }, (_, i) => { const k = addDays(today(), i - 6); return { label: DIAS[pk(k).getDay()], v: valueOf(k), today: i === 6 }; });

/* ---------- render principal ---------- */
function applyTheme(theme) {
  const settings = settingsView();
  const r = document.documentElement, L = settings.look, th = theme || settings.theme, [p, pd] = paletteColors(th, L);
  r.setAttribute('data-palette', th); r.style.setProperty('--p', p); r.style.setProperty('--pd', pd);
  const effectiveMode = L.mode === 'auto' ? (systemThemeQuery?.matches ? 'dark' : 'light') : L.mode;
  r.setAttribute('data-theme', effectiveMode);
  r.setAttribute('data-density', L.density); r.setAttribute('data-fs', L.font);
  r.setAttribute('data-contrast', L.contrast ? 'high' : 'normal');
  r.setAttribute('data-readable', L.readable ? 'true' : 'false');
  r.setAttribute('data-links', L.highlightLinks ? 'highlight' : 'normal');
  r.setAttribute('data-motion', L.reduceMotion ? 'reduce' : 'normal');
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.content = getComputedStyle(r).getPropertyValue('--bg').trim();
}
const systemThemeQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
let headerScrollFrame = 0;
// O atributo no documento persiste quando o shell é renderizado novamente.
function syncHeaderScrollState() {
  if (headerScrollFrame) return;
  headerScrollFrame = requestAnimationFrame(() => {
    if (window.scrollY > 28) document.documentElement.setAttribute('data-scrolled', 'true');
    else document.documentElement.removeAttribute('data-scrolled');
    headerScrollFrame = 0;
  });
}
window.addEventListener('scroll', syncHeaderScrollState, { passive: true });
syncHeaderScrollState();
if (systemThemeQuery) {
  const updateSystemTheme = () => { if (settingsView().look.mode === 'auto') applyTheme(); };
  if (typeof systemThemeQuery.addEventListener === 'function') systemThemeQuery.addEventListener('change', updateSystemTheme);
  else systemThemeQuery.addListener(updateSystemTheme);
}
const MODE_NEXT = { auto: 'light', light: 'dark', dark: 'auto' }, MODE_NAME = { auto: 'automático', light: 'claro', dark: 'escuro' }, MODE_IC = { auto: 'monitor', light: 'sun', dark: 'moon' };
function modeBtn(cls) { const m = settingsView().look.mode; return h`<button type="button" class="${cls}" data-action="look-cycle" aria-label="${'Tema ' + MODE_NAME[m] + '. Tocar para alternar'}" title="${'Tema: ' + MODE_NAME[m]}">${icon(MODE_IC[m], 18)}${cls === 'nl nlb' ? h`<span>Tema: ${MODE_NAME[m]}</span>` : ''}</button>`; }
function cycleThemeMode() {
  const mode = MODE_NEXT[settingsView().look.mode] || 'auto';
  const previousSettings = S.settings;
  S.settings = { ...S.settings, look: { ...S.settings.look, mode } };
  if (!saveSlices('settings')) {
    S.settings = previousSettings;
    render();
    return;
  }
  if (ui.settingsDraft) {
    ui.settingsDraftBase.look.mode = mode;
    ui.settingsDraft.look.mode = mode;
  }
  render();
  toast(`Tema ${MODE_NAME[mode]} aplicado e salvo.`);
}
function accessibilityPanel() {
  const look = settingsView().look;
  const effectiveDark = look.mode === 'dark' || (look.mode === 'auto' && systemThemeQuery?.matches);
  const fonts = ['s', 'm', 'l'];
  const fontIndex = fonts.indexOf(look.font);
  const toggle = (id, action, label, description, pressed) => h`<button type="button" id="${id}" class="accessibility-option" data-action="${action}" aria-pressed="${String(pressed)}"><span class="accessibility-option-copy"><b>${label}</b><small>${description}</small></span><span class="accessibility-state" aria-hidden="true">${pressed ? 'Ativado' : 'Desativado'}</span></button>`;
  return h`<form class="accessibility-panel" id="accessibility-panel" data-form="settings-save" aria-labelledby="accessibility-title" ${ui.accessibilityOpen ? raw('') : raw('hidden')}>
    <header class="accessibility-head"><div><h2 id="accessibility-title">Acessibilidade</h2><p>As preferências ficam salvas neste navegador.</p></div><button type="button" class="ibtn" id="accessibility-close" data-action="accessibility-close" aria-label="Fechar opções de acessibilidade">${icon('close', 18)}</button></header>
    <div class="accessibility-font" role="group" aria-label="Tamanho do texto">
      <span class="accessibility-group-label">Tamanho do texto</span>
      <div class="accessibility-font-controls"><button type="button" class="btn sm" id="accessibility-font-down" data-action="accessibility-font" data-step="-1" aria-label="A− Diminuir tamanho do texto" ${fontIndex <= 0 ? raw('disabled') : ''}>A−</button><button type="button" class="btn sm" id="accessibility-font-reset" data-action="accessibility-font-reset" aria-label="Restaurar tamanho padrão do texto" ${look.font === 'm' ? raw('disabled') : ''}>Padrão</button><button type="button" class="btn sm" id="accessibility-font-up" data-action="accessibility-font" data-step="1" aria-label="A+ Aumentar tamanho do texto" ${fontIndex >= fonts.length - 1 ? raw('disabled') : ''}>A+</button></div>
    </div>
    <div class="accessibility-options">
      ${toggle('accessibility-dark', 'accessibility-dark', 'Modo escuro', 'Alterna entre tema claro e escuro.', Boolean(effectiveDark))}
      ${toggle('accessibility-contrast', 'accessibility-contrast', 'Alto contraste', 'Reforça textos, bordas e foco.', look.contrast)}
      ${toggle('accessibility-readable', 'accessibility-readable', 'Legibilidade aprimorada', 'Usa fonte simples e aumenta o espaçamento entre linhas.', look.readable)}
      ${toggle('accessibility-links', 'accessibility-links', 'Destacar links', 'Sublinha os links para identificá-los com mais facilidade.', look.highlightLinks)}
      ${toggle('accessibility-spacing', 'accessibility-spacing', 'Espaçamento confortável', 'Aumenta o respiro e as áreas para toque.', look.density === 'comfy')}
    </div>
    <button type="button" class="btn accessibility-reset" id="accessibility-reset" data-action="accessibility-reset">Restaurar configurações visuais</button>
    ${settingsSaveButton('Salvar configurações')}
  </form>`;
}
function render() {
  ui.dirty = false;
  applyTheme();
  const routeChanged = renderedRoute !== null && renderedRoute !== ui.route;
  const keep = {};
  $$('[data-keep]').forEach((el) => { if (el.id) keep[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
  const active = document.activeElement;
  const af = active && active.id;
  const page = (ROUTES[ui.route] || ROUTES.inicio)();
  const app = $('#app');
  app.innerHTML = shell(page).s;
  if (routeChanged) {
    const main = app.querySelector('.main');
    if (main) main.classList.add('route-enter');
  }
  renderedRoute = ui.route;
  updateDocumentTitle();
  for (const [id, v] of Object.entries(keep)) { const el = document.getElementById(id); if (el) { if (el.type === 'checkbox') el.checked = v; else el.value = v; } }
  if (af && keep[af] !== undefined) { const el = document.getElementById(af); if (el) { el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) { /* tipo sem seleção */ } } }
  const dc = $('.dchip.on'); if (dc && dc.parentElement) { const sx = dc.parentElement; sx.scrollLeft = dc.offsetLeft - sx.clientWidth / 2 + dc.offsetWidth / 2; }
  renderDialog();
  $('#app').inert = Boolean(ui.account.lockUi || Boolean(ui.dlg));
  renderToast();
  tick();
}
function setToast(msg, undo) {
  clearTimeout(ui.toastT);
  if (Object.keys(ui.integrityIssues).length) {
    const slices = Object.keys(ui.integrityIssues).join(', ');
    msg = `Dados locais inválidos em ${slices}. O original foi preservado; abra Ajustes para baixar uma cópia ou importar um backup.`;
    undo = null;
  } else if (ui.persistFailed.size) {
    msg = 'Alterações não salvas no navegador. Faça um backup e verifique o espaço de armazenamento.';
    undo = null;
  }
  const text = String(msg?.s || msg).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().toLocaleLowerCase('pt-BR');
  const tone = undo ? 'action'
    : /não foi|falha|inválid|não puderam|indisponível|erro|não consegui/.test(text) ? 'error'
      : /selecione|informe|escolha|revise|dê um nome|pause|conclua ou descarte|máx\.|deve/.test(text) ? 'warning'
        : /salv|adicion|concluíd|baixad|atualiz|registrad|sincroniz|enviad|importad|copiad|conectad|restaurad/.test(text) ? 'success'
          : 'info';
  ui.toast = { msg, undo, tone };
  ui.toastT = setTimeout(() => { ui.toast = null; renderToast(); }, undo ? 7000 : 3500);
  renderToast();
}
function renderToast() {
  let el = $('#toast');
  if (!ui.toast) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; document.body.appendChild(el); }
  const icons = { success: 'check', warning: 'alert', error: 'alert', action: 'repeat', info: 'info' };
  const labels = { success: 'Concluído', warning: 'Atenção', error: 'Não foi possível concluir', action: 'Alteração feita', info: 'Informação' };
  el.className = `toast toast-${ui.toast.tone}`;
  el.setAttribute('role', ui.toast.tone === 'error' ? 'alert' : 'status');
  el.innerHTML = h`<span class="toast-icon" aria-hidden="true">${icon(icons[ui.toast.tone], 18)}</span><span class="toast-content"><span class="toast-label">${labels[ui.toast.tone]}</span><span class="toast-message">${ui.toast.msg}</span></span>${ui.toast.undo ? h`<button data-action="undo">Desfazer</button>` : ''}<i class="toast-timer" aria-hidden="true"></i>`.s;
}
function nav(route) { if (location.hash.slice(1) !== route) location.hash = route; else render(); }
function focusRouteTarget(id) {
  const target = document.getElementById(id);
  if (!target) return;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'start' });
}
function onRoute() {
  ui.navigationOpen = false;
  let r = location.hash.slice(1);
  const queryIndex = r.indexOf('?');
  const query = queryIndex >= 0 ? r.slice(queryIndex + 1) : '';
  if (queryIndex >= 0) r = r.slice(0, queryIndex);
  if (!r && !ui.booted) {
    r = document.querySelector('meta[name="aurora-route"]')?.content || 'inicio';
    if (r !== 'inicio') history.replaceState(null, '', '#' + r);
  }
  if (r === 'agua') ui.openDetails.water = true;
  ui.booted = true;
  const resolved = resolveRoute(r, new Set(Object.keys(ROUTES)));
  // Um acesso direto a #estudos já é uma escolha explícita da pessoa: abre a área
  // imediatamente, em vez de deixá-la presa na tela de ativação opcional.
  if (resolved.focusActive && !S.settings.areas.studies) {
    S.settings.areas.studies = true;
    Persist.save('settings');
  }
  ui.route = resolved.route;
  ui.focusActive = resolved.focusActive;
  const targetFocus = query === 'weight' ? 'pk' : null;
  const requestedSettingsTab = new URLSearchParams(query).get('section');
  if (ui.route === 'config' && SETTINGS_SECTIONS.some(([id]) => id === requestedSettingsTab)) {
    ui.settingsTab = requestedSettingsTab;
  } else if (ui.route === 'config' && targetFocus) ui.settingsTab = 'profile';
  if (resolved.replaceHash) history.replaceState(null, '', '#' + resolved.replaceHash);
  render();
  if (resolved.scrollTarget) requestAnimationFrame(() => focusRouteTarget(resolved.scrollTarget));
  if (targetFocus) {
    requestAnimationFrame(() => {
      const el = document.getElementById(targetFocus);
      if (el) {
        el.focus();
        try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) { /* tipo sem seleção */ }
      }
    });
  }
  window.scrollTo(0, 0);
}

/* ========== Páginas: Início, Planejar, Foco ========== */
const todayTasks = () => S.tasks.filter((t) => t.dueDate && t.dueDate <= today() && taskVisible(t)).sort((a, b) => a.dueDate.localeCompare(b.dueDate) || (a.time || '99:99').localeCompare(b.time || '99:99'));
const studySecs = studyElapsedSeconds;
const timerPhaseName = (phase) => phase === 'long-break' ? 'pausa longa' : phase === 'short-break' ? 'pausa curta' : 'foco';
const timerPhaseLabel = (phase, running, started) => {
  const name = timerPhaseName(phase);
  if (!started) return 'Pronto para começar';
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${running ? 'em andamento' : 'pausado'}`;
};
const timerPhaseMessage = (phase, pom, completed, includeCycle = true) => {
  if (!includeCycle) {
    return phase === 'focus'
      ? `${pom.focusMin} min de foco, depois pausa curta de ${pom.breakMin} min.`
      : phase === 'long-break'
        ? `Pausa longa de ${LONG_BREAK_SECONDS / 60} min antes de recomeçar.`
        : `Pausa curta de ${pom.breakMin} min.`;
  }
  const cycle = phase === 'focus'
    ? (completed % POMODOROS_PER_LONG_BREAK) + 1
    : completed % POMODOROS_PER_LONG_BREAK || POMODOROS_PER_LONG_BREAK;
  return phase === 'focus'
    ? `Ciclo ${cycle} de 4 · ${pom.focusMin} min de foco, depois pausa curta de ${pom.breakMin} min.`
    : phase === 'long-break'
      ? `Quatro ciclos concluídos · pausa longa de ${LONG_BREAK_SECONDS / 60} min antes de recomeçar.`
      : `Ciclo ${cycle} de 4 · pausa curta de ${pom.breakMin} min.`;
};
const timerCycleLabel = (phase, completed) => {
  const cycle = phase === 'focus'
    ? (completed % POMODOROS_PER_LONG_BREAK) + 1
    : completed % POMODOROS_PER_LONG_BREAK || POMODOROS_PER_LONG_BREAK;
  return `Ciclo ${cycle} de ${POMODOROS_PER_LONG_BREAK}`;
};
const timerReset = (subjectId = '', progress = S.timer) => ({
  elapsedSeconds: 0,
  startedAt: null,
  subjectId,
  phase: 'focus',
  phaseElapsedSeconds: 0,
  completedPomodoros: 0,
  dailyCompletedPomodoros: progress.dailyCompletedPomodoros || 0,
  dailyCompletedOn: progress.dailyCompletedOn || '',
});
const standaloneTimerReset = (progress = S.pomodoro) => ({
  elapsedSeconds: 0,
  startedAt: null,
  phase: 'focus',
  phaseElapsedSeconds: 0,
  completedPomodoros: 0,
  dailyCompletedPomodoros: progress.dailyCompletedPomodoros || 0,
  dailyCompletedOn: progress.dailyCompletedOn || '',
});
const pomodoroSettingsForTimer = (slice) => slice === 'pomodoro'
  ? effectivePomodoroSettings(S.settings.prefs.pomodoro)
  : S.settings.prefs.pomodoro;

let pomodoroAudioContext = null;
let pomodoroAudioUnavailable = false;
function activatePomodoroAudio() {
  if (pomodoroAudioUnavailable) return;
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) {
    pomodoroAudioUnavailable = true;
    console.warn('A reprodução de áudio não está disponível neste navegador.');
    return;
  }
  try {
    if (!pomodoroAudioContext) pomodoroAudioContext = new AudioContextConstructor();
    if (pomodoroAudioContext.state === 'suspended') {
      pomodoroAudioContext.resume().catch((error) => console.warn('Não foi possível ativar o áudio do Pomodoro.', error));
    }
  } catch (error) {
    pomodoroAudioUnavailable = true;
    console.warn('Não foi possível ativar o áudio do Pomodoro.', error);
  }
}
function playPomodoroSound() {
  const context = pomodoroAudioContext;
  if (!context) return;
  const play = () => {
    if (context.state !== 'running') return;
    try {
      playPomodoroChime(context);
    } catch (error) {
      console.warn('Não foi possível reproduzir o aviso sonoro do Pomodoro.', error);
    }
  };
  if (context.state === 'running') {
    play();
  } else if (context.state === 'suspended') {
    context.resume()
      .then(play)
      .catch((error) => console.warn('Não foi possível ativar o áudio do Pomodoro.', error));
  }
}
function togglePomodoroTimer(slice) {
  const now = Date.now(), pom = pomodoroSettingsForTimer(slice);
  let timer = S[slice];
  if (timer.startedAt !== null) {
    const advanced = advancePomodoro(timer, pom, now);
    timer = { ...advanced.timer, phaseElapsedSeconds: phaseElapsedSeconds(advanced.timer, now), startedAt: null };
    if (advanced.transitions.length) notifyPomodoroPhase(advanced.transitions[advanced.transitions.length - 1], timer, slice);
  } else {
    if (slice === 'timer' && !activeSubjects().some((subject) => subject.id === timer.subjectId)) {
      return toast('Escolha uma matéria antes de iniciar.');
    }
    activatePomodoroAudio();
    timer = { ...timer, startedAt: now };
  }
  S[slice] = timer;
  commit(slice);
}
function skipPomodoroBreak(slice) {
  const now = Date.now(), advanced = advancePomodoro(S[slice], pomodoroSettingsForTimer(slice), now);
  let timer = advanced.timer;
  if (timer.phase === 'focus') {
    if (advanced.transitions.length) {
      S[slice] = timer;
      notifyPomodoroPhase(advanced.transitions[advanced.transitions.length - 1], timer, slice);
      commit(slice);
    }
    return;
  }
  S[slice] = { ...timer, phase: 'focus', phaseElapsedSeconds: 0, startedAt: timer.startedAt === null ? null : now };
  commit(slice);
}
function finishPomodoro(slice) {
  const advanced = advancePomodoro(S[slice], pomodoroSettingsForTimer(slice));
  if (advanced.transitions.length) notifyPomodoroPhase(advanced.transitions[advanced.transitions.length - 1], advanced.timer, slice);
  const timer = advanced.timer;
  clearPomodoroNotifications(slice);
  if (slice === 'timer') {
    const seconds = studySecs(timer), subject = S.subjects.find((item) => item.id === timer.subjectId);
    S.timer = timerReset(timer.subjectId, timer);
    if (seconds > 0 && subject) {
      S.sessions.unshift({ id: newId(), subjectId: subject.id, subjectName: subject.name, durationSeconds: seconds, completedAt: new Date().toISOString() });
      commit('sessions', 'timer');
      toast(h`Sessão de <span class="user-value">${subject.name}</span> salva: ${dur(seconds)}.`);
      return;
    }
  } else {
    S.pomodoro = standaloneTimerReset(timer);
  }
  commit(slice);
  if (slice === 'pomodoro') toast('Pomodoro concluído.');
}
function discardPomodoro(slice) {
  const previous = S[slice];
  clearPomodoroNotifications(slice);
  S[slice] = slice === 'timer' ? timerReset(previous.subjectId, previous) : standaloneTimerReset(previous);
  commit(slice);
  toast(slice === 'timer' ? 'Sessão descartada.' : 'Pomodoro descartado.', () => { S[slice] = previous; commit(slice); });
}
const sessionsOn = (k) => S.sessions.filter((s) => isoDay(s.completedAt) === k);
const studyOn = (k) => sessionsOn(k).reduce((a, s) => a + s.durationSeconds, 0);
const waterOn = (k) => S.water.filter((w) => isoDay(w.at) === k).reduce((a, w) => a + w.ml, 0);
const habitCompletedFor = (habit, day) => habitIsComplete(
  habit,
  day,
  waterOn(day),
  S.settings.prefs.waterGoalMl,
);
function habitsWithWater() {
  const savedWaterHabit = S.habits.find((habit) => habit.tracking === 'water');
  if (savedWaterHabit?.status === 'archived') return S.habits;
  const waterHabit = savedWaterHabit || {
    id: 'builtin-water-habit',
    name: 'Beber água',
    days: [0, 1, 2, 3, 4, 5, 6],
    completions: [],
    status: 'active',
    tracking: 'water',
  };
  return [waterHabit, ...S.habits.filter((habit) => habit.tracking !== 'water')];
}
const sampleBanner = () => S.settings.prefs.sample ? h`<div class="notice warn" role="note">${icon('info', 18)}<div class="grow">Você está vendo dados de exemplo. Eles ajudam a conhecer o app, mas não são seus.</div><button class="btn sm" data-action="clear-sample">Limpar exemplos</button></div>` : '';

function homeHabitCheckins() {
  if (!areaOn('habits')) return '';
  const scheduled = habitsWithWater().filter((habit) => (
    (habit.status || 'active') === 'active'
    && habit.days.includes(pk(today()).getDay())
  ));
  if (!scheduled.length) return '';
  const waterGoal = settingsView().prefs.waterGoalMl;
  return h`<section class="card home-habit-checkins" aria-labelledby="home-habits-title">
    <div class="head"><h2 id="home-habits-title">Hábitos de hoje<i>.</i></h2><a class="btn ghost sm" href="#habitos">Ver hábitos</a></div>
    <ul class="list">${scheduled.map((habit) => {
      const water = habit.tracking === 'water';
      const completed = habitCompletedFor(habit, today());
      const volume = waterOn(today());
      const progress = water ? clamp(Math.round(volume / waterGoal * 100), 0, 100) : 0;
      return h`<li class="home-habit-row">
        <span class="grow"><b>${habit.name}</b>${water
          ? h`<span class="small muted">${volume.toLocaleString('pt-BR')} de ${waterGoal.toLocaleString('pt-BR')} ml · dados de Água</span><span class="bar home-habit-progress" role="progressbar" aria-label="Progresso de água do hábito" aria-valuenow="${progress}" aria-valuemin="0" aria-valuemax="100"><span style="width:${progress}%"></span></span>`
          : h`<span class="small muted">${completed ? 'Concluído hoje' : 'Ainda não marcado'}</span>`}</span>
        ${water
          ? h`<a class="btn sm ${completed ? 'back' : 'primary'}" href="#agua">${completed ? 'Meta atingida' : 'Registrar água'}</a>`
          : h`<button type="button" class="btn sm ${completed ? 'back' : 'primary'}" data-action="habit-check" data-id="${habit.id}" aria-pressed="${completed}">${icon(completed ? 'check' : 'plus', 16)}${completed ? 'Concluído' : 'Marcar'}</button>`}
      </li>`;
    })}</ul>
  </section>`;
}

function viewInicio() {
  const name = S.settings.profile.name.trim();
  const tt = todayTasks(), pend = tt.filter((t) => !t.done), doneN = tt.length - pend.length;
  const overdue = pend.filter((t) => t.dueDate < today());
  const dueToday = pend.filter((t) => t.dueDate === today());
  const completed = tt.filter((t) => t.done);
  const inbox = S.tasks.filter((t) => !t.dueDate && !t.done);
  const goal = settingsView().prefs.studyGoalMin, running = S.timer.startedAt !== null;
  const optionalAreas = areaTiles();
  const homeLayout = settingsView().prefs.homeLayout;
  const showHomeBlock = (id) => homeLayout.visible.includes(id);
  const homeBlockStyle = (id) => `style="order:${homeLayout.order.indexOf(id)}"`;
  const lead = !tt.length ? 'Seu dia está livre por enquanto. Que tal planejar algo?' : pend.length ? `Você tem ${pend.length} ${plural(pend.length, 'tarefa pendente', 'tarefas pendentes')} para hoje.` : 'Tudo concluído por hoje. Aproveite o resto do dia.';
  return h`
    <header class="home-head" aria-labelledby="hi"><div><p class="date">${cap(longDate(today()))}</p><h1 id="hi">${greet().toLowerCase()}${name ? h`, <span class="proper-name">${name}</span>` : ''}<i>.</i></h1><p class="lead">${lead}</p><button type="button" class="home-action" data-action="home-quick-focus">${icon('plus', 18)}Adicionar tarefa para hoje${icon('chevRight', 16)}</button></div>${tt.length ? ring(doneN, tt.length) : ''}</header>
    ${sampleBanner()}
    <div class="home-dashboard${optionalAreas ? '' : ' no-optional-areas'}">
      <div class="home-primary">
        ${showHomeBlock('summary') ? h`<section class="strip" aria-label="Resumo do dia" ${raw(homeBlockStyle('summary'))}>
          ${areaOn('studies') ? h`<a href="#estudos" data-action="focus-go"><b>${dur(studyOn(today()))}</b><span>estudo hoje · abrir Estudos</span></a>` : h`<button type="button" class="strip-enable" data-action="enable-area" data-area="studies"><b>Ativar</b><span>Estudos</span></button>`}
          <a href="#planejar" data-action="filter-inbox"><b>${inbox.length}</b><span>sem data</span></a>
          <a href="#agua"><b>${(waterOn(today()) / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} L</b><span>água de ${(S.settings.prefs.waterGoalMl / 1000).toLocaleString('pt-BR')} L</span></a>
        </section>` : ''}
        ${showHomeBlock('quick') ? h`<section class="card home-quick-card" aria-labelledby="home-quick-title" ${raw(homeBlockStyle('quick'))}>
          <div class="home-quick-copy"><span class="home-quick-mark" aria-hidden="true">${icon('plus', 18)}</span><div><h2 id="home-quick-title">Qual é o próximo passo<i>?</i></h2><p>Registre uma tarefa para hoje sem sair da sua rotina.</p></div></div>
          <form class="home-quick-form" data-form="home-quick-task"><label class="sr" for="home-quick-title-input">Nova tarefa para hoje</label><input id="home-quick-title-input" name="title" type="text" maxlength="120" autocomplete="off" placeholder="Ex.: revisar a apresentação" required><button class="btn primary" type="submit">${icon('plus', 16)}Adicionar</button></form>
        </section>` : ''}
        ${showHomeBlock('habits') ? h`<div ${raw(homeBlockStyle('habits'))}>${homeHabitCheckins()}</div>` : ''}
        ${showHomeBlock('today') ? h`<section class="card home-today-card" aria-labelledby="th" ${raw(homeBlockStyle('today'))}><div class="head"><div><p class="section-kicker">SEU PLANO</p><h2 id="th">Hoje<i>.</i></h2></div><div class="row"><a class="btn ghost sm" href="#planejar">Ver planejamento</a></div></div>
          ${tt.length ? h`<div class="home-task-groups">
            ${overdue.length ? h`<section class="home-task-group is-overdue" aria-label="Tarefas atrasadas"><h3>${icon('alert', 15)}Atrasadas <span>${overdue.length}</span></h3><ul class="list">${overdue.map(taskRow)}</ul></section>` : ''}
            ${dueToday.length ? h`<section class="home-task-group" aria-label="Tarefas para hoje"><h3>${icon('calendarCheck', 15)}Para hoje <span>${dueToday.length}</span></h3><ul class="list">${dueToday.map(taskRow)}</ul></section>` : ''}
            ${completed.length ? h`<details class="home-completed"><summary>${icon('check', 15)}Concluídas hoje <span>${completed.length}</span></summary><ul class="list">${completed.map(taskRow)}</ul></details>` : ''}
          </div>` : empty('Seu dia está aberto', 'Inclua a primeira prioridade acima ou monte um plano por etapas.', h`<a class="btn" href="#planejar">Montar plano por etapas</a>`, 'calendarCheck')}
        </section>` : ''}
      </div>
      ${optionalAreas ? h`<section class="home-areas" aria-labelledby="ar">${optionalAreas}</section>` : ''}
    </div>
    ${!areaOn('studies') ? h`<section class="home-tools" aria-labelledby="home-tools-title">
      <div class="head"><h2 id="home-tools-title">O que você pode fazer<i>.</i></h2></div>
      <div class="home-tool-grid">
        <a class="home-tool" href="#planejar"><span class="home-tool-icon">${icon('calendarCheck', 20)}</span><span><b>Planejar</b><small>Tarefas, prazos, calendário e planos por etapas.</small></span>${icon('chevRight', 18, 'home-tool-go')}</a>
        <a class="home-tool" href="#estudos"><span class="home-tool-icon">${icon('book', 20)}</span><span><b>Estudos <i class="badge">Opcional</i></b><small>Matérias, sessões e histórico de estudos.</small></span>${icon('chevRight', 18, 'home-tool-go')}</a>
      </div>
    </section>` : ''}`;
}

const FILTERS = [['todas', 'Todas'], ['pendentes', 'Pendentes'], ['atrasadas', 'Atrasadas'], ['caixa', 'Sem data'], ['concluidas', 'Concluídas']];
function filteredTasks() {
  const { f, q, sort } = ui.filters, tdy = today(), nq = norm(q.trim());
  let r = S.tasks.filter((t) => {
    if (f === 'pendentes' && t.done) return false;
    if (f === 'concluidas' && !t.done) return false;
    if (f === 'atrasadas' && (t.done || !t.dueDate || t.dueDate >= tdy)) return false;
    if (f === 'caixa' && (t.done || t.dueDate)) return false;
    if (f.startsWith('etq:') && !(t.tags || []).includes(f.slice(4))) return false;
    return !nq || norm(t.title).includes(nq) || (t.tags || []).some((g) => norm(g).includes(nq)) || norm(t.notes || '').includes(nq) || norm(t.groupTitle || '').includes(nq);
  });
  const pr = { high: 0, normal: 1, low: 2 };
  r.sort((a, b) => a.done - b.done || (sort === 'manual' ? orderOf(a) - orderOf(b) : sort === 'prioridade' ? pr[a.priority] - pr[b.priority] : sort === 'recentes' ? (b.createdAt || 0) - (a.createdAt || 0) : (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || (a.time || '99:99').localeCompare(b.time || '99:99')));
  return r;
}
function taskListHtml() {
  const r = filteredTasks(), { f, sort } = ui.filters, tdy = today();
  if (!r.length) {
    const hasTasks = S.tasks.length > 0;
    return empty(
      hasTasks ? 'Nenhuma tarefa nesse filtro' : 'Ainda não há tarefas',
      hasTasks ? 'Troque o filtro ou limpe a busca.' : 'Crie sua primeira tarefa ou monte um plano por etapas.',
      hasTasks ? '' : h`<button type="button" class="btn" data-action="task-new">${icon('plus', 16)}Criar tarefa</button>`,
      hasTasks ? 'search' : 'calendarCheck',
    );
  }
  if (!(sort === 'prazo' && (f === 'todas' || f === 'pendentes' || f.startsWith('etq:')))) return h`<ul class="list">${r.map(taskRow)}</ul>`;
  const G = [['Atrasadas', 'bad', (t) => !t.done && t.dueDate && t.dueDate < tdy], ['Hoje', '', (t) => !t.done && t.dueDate === tdy], ['Próximas', '', (t) => !t.done && t.dueDate && t.dueDate > tdy], ['Sem data', '', (t) => !t.done && !t.dueDate], ['Concluídas', '', (t) => t.done]];
  return raw('<div style="display:flex;flex-direction:column;gap:16px">' + G.map(([l, c, fn]) => { const it = r.filter(fn); return it.length ? h`<section class="grp"><h3 class="gh ${c}">${l}<span class="n">${it.length}</span></h3><ul class="list">${it.map(taskRow)}</ul></section>`.s : ''; }).join('') + '</div>');
}
function plansHtml() {
  const g = {};
  S.tasks.forEach((t) => { if (t.groupId) (g[t.groupId] ||= { title: t.groupTitle, items: [] }).items.push(t); });
  const plans = Object.entries(g); if (!plans.length) return '';
  return h`<section class="card"><h2>Planos<i>.</i></h2><ul class="list">${plans.map(([id, p]) => { const d = p.items.filter((t) => t.done).length, pc = Math.round(d / p.items.length * 100); return h`<li><div class="grow"><div class="ttl">${p.title}</div><div class="bar" role="progressbar" aria-valuenow="${pc}" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso de ${p.title}" style="margin:6px 0 2px"><span style="width:${pc}%"></span></div><span class="small muted">${d} de ${p.items.length} concluídas</span></div><button class="ibtn" data-action="del-plan" data-id="${id}" aria-label="Excluir plano ${p.title}">${icon('trash', 18)}</button></li>`; })}</ul></section>`;
}
function taskCalendar() {
  const ym = ui.taskCal, [y, m] = ym.split('-').map(Number), ws = weekStartDay(), first = new Date(y, m - 1, 1), n = new Date(y, m, 0).getDate(), tdy = today();
  const wd = Array.from({ length: 7 }, (_, i) => DIAS[(ws + i) % 7]);
  const by = {}; S.tasks.forEach((t) => { if (t.dueDate && t.dueDate.startsWith(ym) && !(t.done && ui.filters.f === 'pendentes')) (by[t.dueDate] = by[t.dueDate] || []).push(t); });
  const cells = []; for (let i = 0; i < (first.getDay() + 7 - ws) % 7; i++) cells.push('<span></span>');
  for (let d = 1; d <= n; d++) {
    const k = `${ym}-${pad(d)}`, ts = by[k] || [], pend = ts.filter((t) => !t.done);
    cells.push(`<button type="button" class="tc ${k === tdy ? 't' : ''} ${k === ui.taskDay ? 's' : ''} ${pend.some((t) => k < tdy) ? 'od' : ''}" data-action="tcal-day" data-d="${k}" aria-label="${d} de ${MESES_L[m - 1]}, ${pend.length} ${pend.length === 1 ? 'tarefa pendente' : 'tarefas pendentes'}"><b>${d}</b><i>${pend.length ? '<u class="has-tasks"></u>'.repeat(Math.min(pend.length, 3)) : ts.length ? '<u class="dn"></u>' : ''}</i></button>`);
  }
  const day = S.tasks.filter((t) => t.dueDate === ui.taskDay).sort((a, b) => a.done - b.done || (a.time || '99:99').localeCompare(b.time || '99:99'));
  return h`<div class="tcal-wrap"><div class="mnav"><button class="ibtn" data-action="tcal-month" data-n="-1" aria-label="Mês anterior">${icon('chevLeft', 20)}</button><b>${cap(ymLabel(ym))}</b><button class="ibtn" data-action="tcal-month" data-n="1" aria-label="Próximo mês">${icon('chevRight', 20)}</button></div>
    <div class="tcal" role="group" aria-label="Calendário de tarefas">${wd.map((w) => h`<em>${w}</em>`)}${raw(cells.join(''))}</div></div>
    <section class="card"><div class="head"><h3>${ui.taskDay === tdy ? 'Hoje' : cap(longDate(ui.taskDay))}</h3><span class="small muted">${day.filter((t) => !t.done).length} pendente(s)</span></div>
      ${day.length ? h`<ul class="list">${day.map(taskRow)}</ul>` : h`<p class="small muted">Nada marcado para este dia.</p>`}
      <button type="button" class="btn sm" data-action="task-new" data-due="${ui.taskDay}">${icon('plus', 16)}Adicionar tarefa neste dia</button></section>`;
}
function taskWeek() {
  const days = weekDays(ui.taskWeek, weekStartDay());
  const entries = tasksForWeek(S.tasks, days);
  const first = pk(days[0]), last = pk(days[6]);
  const label = first.getMonth() === last.getMonth()
    ? `${first.getDate()}–${last.getDate()} ${MESES_L[last.getMonth()]} ${last.getFullYear()}`
    : `${shortDate(days[0])}–${shortDate(days[6])}`;
  return h`<div class="week-planner">
    <div class="mnav"><button class="ibtn" data-action="tweek-nav" data-n="-1" aria-label="Semana anterior">${icon('chevLeft', 20)}</button><b>${label}</b><button class="ibtn" data-action="tweek-nav" data-n="1" aria-label="Próxima semana">${icon('chevRight', 20)}</button><button class="btn sm" data-action="tweek-today">Esta semana</button></div>
    <div class="week-days">${entries.map(({ day, tasks }) => h`<section class="week-day${day === today() ? ' is-today' : ''}" aria-labelledby="week-${day}">
      <div class="head"><h3 id="week-${day}">${cap(DIAS[pk(day).getDay()])} <span>${shortDate(day)}</span>${day === today() ? h` <span class="badge">Hoje</span>` : ''}</h3><span class="small muted">${tasks.filter((task) => !task.done).length} pendente(s)</span></div>
      ${tasks.length ? h`<ul class="list">${tasks.map(taskRow)}</ul>` : h`<p class="small muted">Nada marcado.</p>`}
      <button type="button" class="btn ghost sm" data-action="week-add" data-d="${day}">${icon('plus', 15)}Adicionar tarefa</button>
    </section>`)}</div>
  </div>`;
}
function viewPlanejar() {
  const f = ui.filters;
  return h`${ui.focusActive ? areaNav('estudos') : ''}${pageTitle(ui.focusActive ? 'Estudos' : 'Planejar')}${ui.focusActive ? h`<div class="row"><button class="btn sm" data-action="plan-home">${icon('calendarCheck', 16)}Voltar ao planejamento</button></div>` : ''}
    ${ui.focusActive ? (gate('studies', 'Estudos') || focusSection()) : h`<section class="card focus-entry"><div><h2>Estudos<i>.</i></h2><p class="small muted">Concentre-se, organize matérias e acompanhe cada sessão.</p></div><button class="btn" data-action="focus-go">${icon('book', 18)}Abrir Estudos</button></section>`}
    ${ui.focusActive ? '' : h`
    <section class="card qa-card" aria-labelledby="nt"><div class="head"><h2 id="nt" class="sr">Nova tarefa</h2><div class="row"><button type="button" class="btn primary sm" data-action="task-new">${icon('plus', 16)}Nova tarefa</button><button type="button" class="btn sm" data-action="plan-open">${icon('calendar', 16)}Plano por etapas</button></div></div></section>
    <section class="planning-shortcuts" aria-label="Atalhos de planejamento"><span>ATENÇÃO AO SEU PLANO</span><button type="button" data-action="plan-view" data-v="semana">${icon('calendarCheck', 16)}Organizar a semana</button><button type="button" data-action="plan-view" data-v="revisao">${icon('chart', 16)}Fazer revisão semanal</button><button type="button" data-action="focus-go">${icon('book', 16)}Abrir Estudos</button></section>
    <section class="card plain" aria-labelledby="mt"><h2 id="mt" class="sr">Minhas tarefas</h2>
      <div class="seg" role="group" aria-label="Modo de visualização"><button type="button" aria-pressed="${ui.planView === 'lista'}" data-action="plan-view" data-v="lista">${icon('list', 16)}Lista</button><button type="button" aria-pressed="${ui.planView === 'calendario'}" data-action="plan-view" data-v="calendario">${icon('calendar', 16)}Calendário</button><button type="button" aria-pressed="${ui.planView === 'semana'}" data-action="plan-view" data-v="semana">${icon('calendarCheck', 16)}Semana</button><button type="button" aria-pressed="${ui.planView === 'revisao'}" data-action="plan-view" data-v="revisao">${icon('chart', 16)}Revisão</button></div>
      ${ui.planView === 'calendario' ? taskCalendar() : ui.planView === 'semana' ? taskWeek() : ui.planView === 'revisao' ? weeklyReviewView() : h`<div class="scroll-x" role="group" aria-label="Filtrar tarefas">${FILTERS.map(([k, l]) => h`<button class="chip" aria-pressed="${f.f === k}" data-action="set-filter" data-f="${k}">${l}</button>`)}${allTags().map((g) => h`<button class="chip" aria-pressed="${f.f === 'etq:' + g}" data-action="set-filter" data-f="${'etq:' + g}">#${g}</button>`)}</div>
      <div class="row"><label class="search"><span class="sr">Buscar tarefas</span>${icon('search', 18)}<input type="search" id="q" data-keep value="${f.q}" placeholder="Buscar tarefas" data-input="search"></label>
        <label style="flex:0 0 132px"><span class="sr">Ordenar</span><select id="sortsel" data-change="sort">${[['prazo', 'Por prazo'], ['prioridade', 'Prioridade'], ['recentes', 'Recentes'], ['manual', 'Manual']].map(([k, l]) => h`<option value="${k}" ${f.sort === k ? raw('selected') : ''}>${l}</option>`)}</select></label></div>
      <div id="task-results" aria-live="polite">${taskListHtml()}</div>`}</section>
    ${plansHtml()}`}`;
}

function habitDaysLabel(habit) {
  if (habit.days.length === 7) return 'Todos os dias';
  return [...habit.days].sort((a, b) => a - b).map((day) => DIAS[day]).join(', ');
}
function habitMonthlyHistory(habit) {
  const days = habitMonthDays(ui.habitMonth, weekStartDay());
  const stats = habitMonthStats(habit, ui.habitMonth, today(), (day) => habitCompletedFor(habit, day));
  return h`<details class="habit-month">
    <summary>Histórico mensal · ${cap(ymLabel(ui.habitMonth))}</summary>
    <div class="mnav"><button class="ibtn" type="button" data-action="habit-month" data-n="-1" aria-label="Mês anterior">${icon('chevLeft', 18)}</button><b>${cap(ymLabel(ui.habitMonth))}</b><button class="ibtn" type="button" data-action="habit-month" data-n="1" aria-label="Próximo mês" ${ui.habitMonth >= today().slice(0, 7) ? raw('disabled') : ''}>${icon('chevRight', 18)}</button></div>
    <p class="small muted">${stats.completed} de ${stats.scheduled} dias programados concluídos até hoje neste mês.</p>
    <div class="habit-month-grid" role="group" aria-label="Calendário de ${habit.name} em ${ymLabel(ui.habitMonth)}">
      ${Array.from({ length: 7 }, (_, index) => DIAS[(weekStartDay() + index) % 7]).map((day) => h`<span class="habit-month-weekday">${day}</span>`)}
      ${days.map((day) => {
        if (!day) return h`<span class="habit-month-empty" aria-hidden="true"></span>`;
        const scheduled = habit.days.includes(pk(day).getDay());
        const completed = habitCompletedFor(habit, day);
        const future = day > today();
        return h`<span class="habit-month-day${completed ? ' is-done' : ''}${!scheduled ? ' is-off' : ''}${future ? ' is-future' : ''}" aria-label="${longDate(day)}: ${completed ? 'concluído' : scheduled ? future ? 'programado' : 'não concluído' : 'não programado'}"><b>${pk(day).getDate()}</b>${completed ? icon('check', 12) : ''}</span>`;
      })}
    </div>
  </details>`;
}
function remainingHabitSuggestions() {
  const names = new Set(S.habits.map((habit) => norm(habit.name)));
  return SUGGESTED_HABITS.filter((suggestion) => (
    suggestion.tracking !== 'water'
    && !names.has(norm(suggestion.name))
  ));
}
function habitSuggestionSelection(suggestions) {
  if (!ui.habitSuggestions) ui.habitSuggestions = new Set(suggestions.map((suggestion) => suggestion.id));
  else {
    const available = new Set(suggestions.map((suggestion) => suggestion.id));
    ui.habitSuggestions.forEach((id) => { if (!available.has(id)) ui.habitSuggestions.delete(id); });
  }
  return ui.habitSuggestions;
}
function viewHabits() {
  if (!areaOn('habits')) return h`${pageTitle('Hábitos')}${gate('habits', 'Hábitos')}`;
  const weekStart = weekStartDay();
  const suggestions = remainingHabitSuggestions();
  const selectedSuggestions = habitSuggestionSelection(suggestions);
  const activeHabits = habitsWithWater().filter((habit) => (habit.status || 'active') !== 'archived');
  const archivedHabits = S.habits.filter((habit) => habit.status === 'archived');
  const scheduledToday = activeHabits.filter((habit) => habit.days.includes(pk(today()).getDay()));
  const completedToday = scheduledToday.filter((habit) => habitCompletedFor(habit, today()));
  const waterGoal = settingsView().prefs.waterGoalMl;
  const waterVolume = waterOn(today());
  const waterProgress = clamp(Math.round(waterVolume / waterGoal * 100), 0, 100);
  return h`${pageTitle('Hábitos')}
    <section class="habit-overview" aria-labelledby="habit-overview-title"><header class="habit-overview-head"><div><span>ROTINA DE HOJE</span><h2 id="habit-overview-title">Pequenos passos, juntos<i>.</i></h2><p>${completedToday.length} de ${scheduledToday.length} hábitos programados concluídos hoje.</p></div><button type="button" class="btn primary" data-action="habit-new">${icon('plus', 16)}Novo hábito</button></header><div class="habit-overview-stats"><div class="habit-overview-stat"><span>CHECK-INS</span><b>${completedToday.length}/${scheduledToday.length || 0}</b><small>concluídos hoje</small></div><div class="habit-overview-water"><div><span>${icon('droplet', 16)}ÁGUA TAMBÉM É HÁBITO</span><b>${waterVolume.toLocaleString('pt-BR')} <small>/ ${waterGoal.toLocaleString('pt-BR')} ml</small></b></div><span class="habit-overview-water-progress" role="progressbar" aria-label="Progresso de água de hoje" aria-valuenow="${waterProgress}" aria-valuemin="0" aria-valuemax="100"><span style="width:${waterProgress}%"></span></span><div class="habit-overview-water-actions"><button type="button" class="btn sm" data-action="add-water" data-ml="200">+200 ml</button><button type="button" class="btn sm" data-action="add-water" data-ml="300">+300 ml</button><button type="button" class="btn sm ghost" data-action="habit-water-open">Detalhes</button></div></div></div></section>
    <section class="card habit-management" aria-labelledby="habits-list-title">
      <div class="head habit-management-head"><div><h2 id="habits-list-title">Hábitos e hidratação<i>.</i></h2><p class="small muted">${activeHabits.length} ${plural(activeHabits.length, 'hábito acompanhado', 'hábitos acompanhados')} · a água acompanha sua rotina aqui</p></div><button type="button" class="btn" data-action="habit-new">${icon('plus', 16)}Novo hábito</button></div>
      <p class="notice habit-reminder-note">${icon('info', 16)}<span>Lembretes aparecem enquanto o Aurora está aberto; o navegador não envia notificações com o app fechado.</span></p>
      ${activeHabits.length ? h`<ul class="habit-record-list" aria-label="Hábitos ativos">${activeHabits.map((habit) => {
      const stats = habitStats(habit, today(), weekStart, (day) => habitCompletedFor(habit, day));
      const isActive = (habit.status || 'active') === 'active';
      const scheduledToday = isActive && habit.days.includes(pk(today()).getDay());
      const completedToday = habitCompletedFor(habit, today());
      const isWater = habit.tracking === 'water';
      const waterVolume = waterOn(today());
      const waterGoal = settingsView().prefs.waterGoalMl;
      const waterProgress = isWater ? clamp(Math.round(waterVolume / waterGoal * 100), 0, 100) : 0;
      const savedHabit = S.habits.includes(habit);
      const details = isWater && ui.openDetails.water ? raw('open') : '';
      return h`<li class="habit-record${isWater ? ' habit-water-record' : ''}" data-habit-id="${habit.id}"${isWater ? raw(' id="agua" tabindex="-1"') : ''}>
        ${isWater ? h`<button type="button" class="habit-record-icon water-icon" data-action="habit-water-open" aria-label="Abrir hidratação">${icon('droplet', 19)}</button>` : h`<span class="habit-record-icon">${icon('check', 18)}</span>`}
        <button type="button" class="habit-record-main" data-action="${isWater ? 'habit-water-open' : 'habit-edit-open'}" ${isWater ? '' : raw(`data-id="${habit.id}"`)} aria-label="${isWater ? 'Abrir hidratação' : 'Editar hábito ' + habit.name}">
          <span class="habit-record-title">${habit.name}${!isActive ? h` <span class="badge">Pausado</span>` : ''}</span>
          <span class="habit-record-meta">${habitDaysLabel(habit)}${habit.remind ? ` · lembrete ${habit.remind}` : ''}</span>
        </button>
        <span class="habit-record-summary">${isWater ? h`<span>${waterVolume.toLocaleString('pt-BR')} / ${waterGoal.toLocaleString('pt-BR')} ml hoje</span><span class="habit-water-inline-progress" role="progressbar" aria-label="Progresso diário de água" aria-valuenow="${waterProgress}" aria-valuemin="0" aria-valuemax="100"><span style="width:${waterProgress}%"></span></span>` : h`<span class="habit-week-progress" role="progressbar" aria-label="${stats.completedThisWeek} de ${stats.scheduledThisWeek} dias concluídos nesta semana" aria-valuenow="${stats.completedThisWeek}" aria-valuemin="0" aria-valuemax="${Math.max(1, stats.scheduledThisWeek)}"><span style="width:${stats.scheduledThisWeek ? Math.round(stats.completedThisWeek / stats.scheduledThisWeek * 100) : 0}%"></span></span><span>${stats.completedThisWeek} de ${stats.scheduledThisWeek} nesta semana</span><span class="habit-record-streak">${icon('sparkles', 13)}Sequência: ${stats.streak} ${plural(stats.streak, 'dia', 'dias')}</span>`}</span>
        <span class="habit-record-actions">
          ${isWater ? h`<button type="button" class="btn sm" data-action="habit-water-open">Ver hidratação</button>${savedHabit ? h`<button type="button" class="ibtn" data-action="habit-toggle-pause" data-id="${habit.id}" aria-label="${isActive ? 'Pausar' : 'Retomar'} hábito ${habit.name}" aria-pressed="${!isActive}">${icon(isActive ? 'pause' : 'play', 18)}</button><button type="button" class="ibtn" data-action="habit-edit-open" data-id="${habit.id}" aria-label="Editar hábito ${habit.name}">${icon('pencil', 18)}</button>` : ''}` : h`<button type="button" class="btn sm ${completedToday ? 'back' : 'primary'} habit-check" data-action="habit-check" data-id="${habit.id}" aria-pressed="${completedToday}" ${scheduledToday ? '' : raw('disabled')}>${icon(completedToday ? 'check' : 'plus', 16)}${!isActive ? 'Pausado' : !habit.days.includes(pk(today()).getDay()) ? 'Não programado hoje' : completedToday ? 'Concluído' : 'Marcar hoje'}</button>${savedHabit ? h`<button type="button" class="ibtn" data-action="habit-toggle-pause" data-id="${habit.id}" aria-label="${isActive ? 'Pausar' : 'Retomar'} hábito ${habit.name}" aria-pressed="${!isActive}">${icon(isActive ? 'pause' : 'play', 18)}</button><button type="button" class="ibtn" data-action="habit-edit-open" data-id="${habit.id}" aria-label="Editar hábito ${habit.name}">${icon('pencil', 18)}</button>` : ''}`}
        </span>
        ${isWater ? h`<details class="habit-water-details" id="d-water" ${details}><summary>Histórico e volume personalizado</summary><div class="habit-water-content">${habitWaterDetails()}<div class="row habit-actions">${[200, 300, 500].map((ml) => h`<button type="button" class="btn sm water-habit-add" data-action="add-water" data-ml="${ml}">${icon('plus', 15)}${ml} ml</button>`)}</div></div></details>` : ''}
      </li>`;
    })}</ul>` : empty('Nenhum hábito ativo', 'Adicione um hábito para começar a acompanhar sua rotina.', h`<button type="button" class="btn primary" data-action="habit-new">${icon('plus', 16)}Criar primeiro hábito</button>`, 'check')}
    </section>
    ${suggestions.length ? h`<details class="card habit-suggestions">
      <summary><span><b id="habit-suggestions-title">Sugestões para começar</b><small>Escolha apenas o que combina com a sua rotina.</small></span><span class="habit-suggestions-count">${suggestions.length} disponíveis</span></summary>
      <div class="habit-suggestion-list" role="group" aria-label="Sugestões de hábitos">
        ${suggestions.map((suggestion) => {
          const selected = selectedSuggestions.has(suggestion.id);
          return h`<button type="button" class="habit-suggestion${selected ? ' is-selected' : ''}" data-action="habit-suggestion-toggle" data-id="${suggestion.id}" aria-pressed="${selected}">
            <span class="habit-suggestion-check">${icon(selected ? 'check' : 'plus', 16)}</span>
            <span class="grow"><b>${suggestion.name}</b><span class="small muted">${suggestion.description}</span></span>
          </button>`;
        })}
      </div>
      <div class="habit-suggestions-actionbar"><p>${selectedSuggestions.size ? `${selectedSuggestions.size} ${plural(selectedSuggestions.size, 'hábito será adicionado', 'hábitos serão adicionados')}` : 'Selecione um ou mais hábitos para adicionar.'}</p><button type="button" class="btn primary" data-action="habit-suggestions-add" ${selectedSuggestions.size ? '' : raw('disabled')}>${icon('plus', 16)}Adicionar selecionados</button></div>
    </details>` : ''}
    ${archivedHabits.length ? h`<details class="card habit-archived"><summary>Arquivados (${archivedHabits.length})</summary><ul class="habit-record-list">${archivedHabits.map((habit) => h`<li class="habit-record"><span class="habit-record-icon">${icon('archive', 18)}</span><button type="button" class="habit-record-main" data-action="habit-edit-open" data-id="${habit.id}" aria-label="Editar hábito arquivado ${habit.name}"><span class="habit-record-title">${habit.name}</span><span class="habit-record-meta">${habitDaysLabel(habit)}</span></button><span class="habit-record-actions"><button type="button" class="btn sm" data-action="habit-restore" data-id="${habit.id}">Restaurar</button></span></li>`)}</ul></details>` : ''}`;
}

/* ---------- Foco ---------- */
const activeSubjects = () => S.subjects.filter((s) => !s.archived);
function requestStudiesTemplate() {
  if (studiesTemplate || studiesTemplatePromise) return;
  studiesTemplateError = false;
  studiesTemplatePromise = loadStudiesTemplate().then(
    (template) => {
      studiesTemplate = template;
      studiesTemplatePromise = null;
      if (ui.route === 'planejar' && ui.focusActive) render();
    },
    (error) => {
      studiesTemplatePromise = null;
      studiesTemplateError = true;
      console.error('Aurora: não foi possível carregar o template da área de Estudos.', error);
      if (ui.route === 'planejar' && ui.focusActive) render();
    },
  );
}
function focusSection() {
  const subs = activeSubjects();
  const goal = settingsView().prefs.studyGoalMin, todayMin = Math.round(studyOn(today()) / 60);
  const pc = clamp(Math.round(todayMin / goal * 100), 0, 100);
  const week = weekDays(today(), weekStartDay());
  const weekStart = week[0], weekEnd = week[week.length - 1];
  const weekSeconds = S.sessions.filter((session) => {
    const day = isoDay(session.completedAt);
    return day >= weekStart && day <= weekEnd;
  }).reduce((sum, session) => sum + session.durationSeconds, 0);
  const weekGoal = goal * 7;
  const weekMin = Math.round(weekSeconds / 60);
  const weekPc = clamp(Math.round(weekMin / weekGoal * 100), 0, 100);
  const hist = [...S.sessions].sort((a, b) => b.completedAt.localeCompare(a.completedAt)).slice(0, 15);
  if (!studiesTemplate) {
    if (!studiesTemplateError) return h`<section class="card" role="status">Carregando Estudos…</section>`;
    return h`<section class="card" role="alert"><p>Não foi possível carregar a área de Estudos.</p><button class="btn" data-action="retry-studies-template">Tentar novamente</button></section>`;
  }
  const slots = {
    'goal-label': h`${todayMin} de ${goal} min`.s,
    'goal-progress': h`${pc}`.s,
    'goal-value': h`${goal}`.s,
    'today-study-time': h`${dur(studyOn(today()))}`.s,
    'week-study-time': h`${dur(weekSeconds)}`.s,
    'week-study-progress': h`${weekPc}`.s,
    'week-study-copy': h`${weekMin} de ${weekGoal} min`.s,
    'active-subjects': h`${subs.length}`.s,
    'study-primary-action': subs.length
      ? h`<button class="btn primary" data-action="studies-open-manual">Registrar sessão</button>`.s
      : h`<button class="btn primary" data-action="studies-open-subject">${icon('plus', 18)}Criar primeira matéria</button>`.s,
    'settings-save-disabled': settingsDraftDirty() ? '' : 'disabled',
    'settings-discard-disabled': settingsDraftDirty() ? '' : 'disabled hidden',
    'study-chart': h`${barChart(last7((k) => Math.round(studyOn(k) / 60)), goal, 'min')}`.s,
    'subjects-open': ui.openDetails.subj || !S.subjects.length ? 'open' : '',
    'subjects-icon': icon('book', 18).s,
    'chevron-icon': icon('chevDown', 16, 'chev').s,
    'subjects-count': h`${S.subjects.length}`.s,
    'add-icon': icon('plus', 18).s,
    'subjects-list': S.subjects.length ? h`<ul class="list subject-progress-list">${S.subjects.map((s) => {
      const sessions = S.sessions.filter((session) => session.subjectId === s.id);
      const weeklySeconds = sessions.filter((session) => { const day = isoDay(session.completedAt); return day >= weekStart && day <= weekEnd; }).reduce((sum, session) => sum + session.durationSeconds, 0);
      const latest = [...sessions].sort((a, b) => b.completedAt.localeCompare(a.completedAt))[0];
      const subjectProgress = clamp(Math.round(weeklySeconds / (weekGoal * 60) * 100), 0, 100);
      return h`<li><div class="grow"><div class="ttl">${s.name} ${s.archived ? h`<span class="badge">Arquivada</span>` : ''}</div><span class="subject-progress-meta">${dur(weeklySeconds)} nesta semana${latest ? ` · última sessão ${shortDate(isoDay(latest.completedAt))}` : ' · sem sessões ainda'}</span><div class="bar subject-week-progress" role="progressbar" aria-valuenow="${subjectProgress}" aria-valuemin="0" aria-valuemax="100" aria-label="Contribuição de ${s.name} para a meta semanal compartilhada"><span style="width:${subjectProgress}%"></span></div></div><button class="btn sm" data-action="arch-subject" data-id="${s.id}">${s.archived ? 'Reativar' : 'Arquivar'}</button><button class="ibtn" data-action="del-subject" data-id="${s.id}" aria-label="Remover matéria ${s.name}">${icon('trash', 18)}</button></li>`;
    })}</ul>`.s : '',
    'manual-open': ui.openDetails.man ? 'open' : '',
    'manual-icon': icon('plus', 18).s,
    'manual-subject-options': h`${S.subjects.map((s) => h`<option class="user-value" value="${s.id}">${s.name}</option>`)}`.s,
    today: h`${today()}`.s,
    'manual-submit-disabled': S.subjects.length ? '' : 'disabled',
    'session-history': hist.length ? h`<ul class="list">${hist.map((s) => h`<li><div class="grow"><div class="ttl">${s.subjectName}</div><span class="small muted">${shortDate(isoDay(s.completedAt))} · ${dur(s.durationSeconds)}</span></div><button class="ibtn" data-action="edit-session" data-id="${s.id}" aria-label="Editar sessão de ${s.subjectName}">${icon('pencil', 18)}</button><button class="ibtn" data-action="del-session" data-id="${s.id}" aria-label="Excluir sessão de ${s.subjectName}">${icon('trash', 18)}</button></li>`)}</ul>`.s : empty('Nenhuma sessão ainda', S.subjects.length ? 'Registre sua primeira sessão para acompanhar seu histórico.' : 'Crie uma matéria antes de registrar sua primeira sessão.', S.subjects.length ? h`<button type="button" class="btn" data-action="studies-open-manual">${icon('plus', 16)}Registrar sessão</button>` : h`<button type="button" class="btn" data-action="studies-open-subject">${icon('plus', 16)}Criar primeira matéria</button>`, 'book').s,
  };
  return raw(renderStudiesTemplate(studiesTemplate, slots));
}

function viewPomodoro() {
  const g = gate('pomodoro', 'Pomodoro');
  if (g) return h`${areaNav('pomodoro')}${pageTitle('Pomodoro')}${g}`;
  const timer = S.pomodoro, preferences = settingsView().prefs.pomodoro;
  const pom = effectivePomodoroSettings(preferences);
  const running = timer.startedAt !== null;
  const elapsed = phaseElapsedSeconds(timer);
  const duration = phaseDurationSeconds(pom, timer.phase);
  const remaining = Math.max(0, duration - elapsed);
  const hasProgress = timer.elapsedSeconds > 0 || timer.completedPomodoros > 0 || elapsed > 0;
  const circumference = 2 * Math.PI * 50;
  const presetDisabled = running || hasProgress;
  const cyclePosition = timer.phase === 'focus' ? (timer.completedPomodoros % POMODOROS_PER_LONG_BREAK) + 1 : timer.completedPomodoros % POMODOROS_PER_LONG_BREAK || POMODOROS_PER_LONG_BREAK;
  const completedToday = timer.dailyCompletedOn === today() ? timer.dailyCompletedPomodoros : 0;
  return h`${areaNav('pomodoro')}${pageTitle('Pomodoro')}
    <section class="card focus-timer free-pomodoro" data-phase="${timer.phase}" aria-labelledby="standalone-pomodoro-title">
      <header class="focus-timer-head"><div><span class="focus-eyebrow">SEU RITMO DE FOCO</span><h2 id="standalone-pomodoro-title">Um ciclo de cada vez<i>.</i></h2><p class="free-pomodoro-subtitle">Escolha um bloco, comece e deixe o relógio cuidar das pausas.</p></div><div class="focus-timer-badges"><span class="focus-phase" id="standalone-pomo-phase">${timerPhaseName(timer.phase)}</span><span class="focus-cycle-count" id="standalone-pomo-cycles">${timerCycleLabel(timer.phase, timer.completedPomodoros)}</span><span class="focus-cycle-count" id="standalone-pomo-today">${completedToday} ${plural(completedToday, 'ciclo hoje', 'ciclos hoje')}</span></div></header>
      <div class="focus-timer-body">
        <div class="focus-dial" aria-hidden="true"><svg viewBox="0 0 112 112"><circle class="focus-dial-track" cx="56" cy="56" r="50"/><circle class="focus-dial-progress" id="standalone-pomo-progress" cx="56" cy="56" r="50" style="stroke-dasharray:314.2;stroke-dashoffset:${(circumference * (1 - Math.min(1, elapsed / duration))).toFixed(1)}"/></svg><div class="focus-clock"><div class="timer" id="standalone-pomo-clock" role="timer" aria-live="off">${clock(remaining)}</div><span class="small muted" id="standalone-pomo-state">${timerPhaseLabel(timer.phase, running, hasProgress)}</span></div></div>
        <div class="focus-timer-actions">
          <div class="pomodoro-cycle-card"><div><span>SEQUÊNCIA ATUAL</span><b>${cyclePosition}º bloco de foco</b></div><ol class="pomodoro-cycle-track" aria-label="Progresso do ciclo de quatro blocos">${Array.from({ length: POMODOROS_PER_LONG_BREAK }, (_, index) => h`<li class="${index < cyclePosition - 1 ? 'done' : index === cyclePosition - 1 ? 'current' : ''}"><span>${index + 1}</span></li>`)}</ol><small>Após o quarto bloco, você ganha uma pausa longa.</small></div>
          <form class="free-pomodoro-settings" data-form="settings-save" novalidate>
            <div class="free-pomodoro-settings-head"><div><span>CONFIGURAÇÃO</span><h3>Bloco de tempo</h3></div><b>${pom.focusMin} / ${pom.breakMin} min</b></div>
            <div class="free-pomodoro-presets" role="group" aria-label="Bloco de tempo">
              <button type="button" class="chip" data-action="set-free-pomodoro-preset" data-preset="classic" aria-pressed="${preferences.preset === 'classic' ? 'true' : 'false'}" ${presetDisabled ? raw('disabled') : ''}>Clássico · ${POMODORO_PRESETS.classic.focusMin}/${POMODORO_PRESETS.classic.breakMin} min</button>
              <button type="button" class="chip" data-action="set-free-pomodoro-preset" data-preset="custom" aria-pressed="${preferences.preset === 'custom' ? 'true' : 'false'}" ${presetDisabled ? raw('disabled') : ''}>Personalizado · ${preferences.focusMin}/${preferences.breakMin} min</button>
            </div>
            <p class="small muted free-pomodoro-hint">${presetDisabled ? 'Conclua ou descarte o Pomodoro atual para trocar o bloco ou editar os tempos.' : preferences.preset === 'custom' ? 'Edite os tempos de foco e pausa.' : 'Selecione Personalizado para definir outros tempos.'}</p>
            ${preferences.preset === 'custom' ? h`<div class="form free-pomodoro-durations">
              <label class="f">Foco (min)<input type="number" data-change="free-pomo-focus" min="5" max="120" step="1" value="${preferences.focusMin}" ${presetDisabled ? raw('disabled') : ''}></label>
              <label class="f">Pausa curta (min)<input type="number" data-change="free-pomo-break" min="1" max="60" step="1" value="${preferences.breakMin}" ${presetDisabled ? raw('disabled') : ''}></label>
            </div>` : ''}
            ${settingsSaveButton()}
          </form>
          <p class="focus-prompt" id="standalone-pomo-copy">${timerPhaseMessage(timer.phase, pom, timer.completedPomodoros, false)}</p>
          <div class="focus-controls">
          <button class="btn primary" data-action="toggle-free-timer">${icon(running ? 'pause' : 'play', 18)}${running ? 'Pausar' : hasProgress ? 'Retomar' : 'Começar Pomodoro'}</button>
          ${timer.phase !== 'focus' ? h`<button class="btn" data-action="skip-free-break">Pular pausa</button>` : ''}
          ${hasProgress || running ? h`<button class="btn" data-action="finish-free-timer">${icon('check', 18)}Concluir Pomodoro</button><button class="btn ghost" data-action="discard-free-timer">Descartar</button>` : ''}
          </div>
        </div>
      </div>
      <p class="err" id="standalone-pomo-error" role="alert"></p>
    </section>`;
}

/* ========== Páginas: Início, Planejar, Hábitos, Finanças, Ciclo, Ajustes ========== */
function areaTiles() {
  const defs = [['pomodoro', 'clock'], ['studies', 'book'], ['finances', 'wallet'], ['cycle', 'heart']]
    .filter(([a]) => !areaOn(a));
  if (!defs.length) return '';
  return h`<div class="head"><h2 id="ar">Áreas opcionais<i>.</i></h2><a class="btn ghost sm" href="#config">Gerenciar</a></div><div class="tiles">${defs.map(([a, ic]) => h`<button class="tile off" data-action="enable-area" data-area="${a}"><span class="mk" data-area="${a}">${icon(ic, 22)}</span><h3>${AREAS[a][0]}</h3><span class="v">Ativar</span><span class="s">${AREAS[a][1]}</span></button>`)}</div>`;
}

function requestWaterTemplate() {
  if (waterTemplate || waterTemplatePromise) return;
  waterTemplateError = false;
  waterTemplatePromise = loadWaterTemplate().then(
    (template) => {
      waterTemplate = template;
      waterTemplatePromise = null;
      if (ui.route === 'habitos') {
        render();
        if (location.hash.slice(1).split('?')[0] === 'agua') focusRouteTarget('agua');
      }
    },
    (error) => {
      waterTemplatePromise = null;
      waterTemplateError = true;
      console.error('Aurora: não foi possível carregar o template da área de Água.', error);
      if (ui.route === 'habitos') {
        render();
        if (location.hash.slice(1).split('?')[0] === 'agua') focusRouteTarget('agua');
      }
    },
  );
}

function habitWaterDetails() {
  if (!waterTemplate) {
    if (!waterTemplatePromise && !waterTemplateError) requestWaterTemplate();
    return waterTemplateError
      ? h`<section class="card" role="alert"><p>Não foi possível carregar o histórico de Água.</p><button class="btn" data-action="retry-water-template">Tentar novamente</button></section>`
      : h`<p class="small muted" role="status">Carregando histórico de água…</p>`;
  }
  const goal = settingsView().prefs.waterGoalMl;
  const ents = S.water.filter((w) => isoDay(w.at) === today()).sort((a, b) => b.at.localeCompare(a.at));
  const calculation = estimateWaterGoal(S.settings.profile);
  const slots = {
    'water-explanation': calculation
      ? h`<span class="water-note-icon">${icon('info', 16)}</span><span>${waterWhy(calculation)} Ajuste a meta diária abaixo.</span>`.s
      : h`<span class="water-note-icon">${icon('info', 16)}</span><span>Você pode ajustar a meta diária abaixo. Informe seu peso em ${configLink()} se quiser receber uma sugestão personalizada.</span>`.s,
    'water-goal': h`${goal}`.s,
    'settings-save-disabled': settingsDraftDirty() ? '' : 'disabled',
    'settings-discard-disabled': settingsDraftDirty() ? '' : 'disabled hidden',
    'weekly-chart': h`${barChart(last7(waterOn), goal, 'ml')}`.s,
    'water-history': ents.length
      ? h`<ul class="list">${ents.map((w) => h`<li>${icon('droplet', 18)}<div class="grow ttl">${w.ml} ml <span class="small muted">· ${new Date(w.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span></div><button class="ibtn" data-action="del-water" data-id="${w.id}" aria-label="Remover ${w.ml} ml">${icon('trash', 18)}</button></li>`)}</ul>`.s
      : empty('Nenhum registro hoje', 'Use os botões rápidos para registrar o que você bebeu.').s,
  };
  return raw(renderWaterTemplate(waterTemplate, slots));
}

/* ---------- Ciclo ---------- */
const CYC = [
  { id: 'flow', title: 'Fluxo', single: true, opts: [['spot', 'Escape'], ['light', 'Leve'], ['medium', 'Médio'], ['heavy', 'Intenso']] },
  { id: 'pain', title: 'Dor', opts: [['cramp', 'Cólica'], ['head', 'Dor de cabeça'], ['back', 'Dor nas costas'], ['breast', 'Seios sensíveis'], ['joint', 'Dor nas articulações'], ['ovary', 'Dor no ovário']] },
  { id: 'mood', title: 'Humor', opts: [['happy', 'Feliz'], ['calm', 'Em paz'], ['energized', 'Com energia'], ['sensitive', 'Sensível'], ['irritated', 'Irritação'], ['anxious', 'Ansiedade'], ['sad', 'Triste'], ['stressed', 'Estresse']] },
  { id: 'energy', title: 'Energia', single: true, opts: [['exhausted', 'Exausta'], ['low', 'Baixa'], ['normal', 'Normal'], ['high', 'Alta']] },
  { id: 'digestion', title: 'Digestão e apetite', opts: [['bloat', 'Inchaço'], ['nausea', 'Enjoo'], ['constip', 'Prisão de ventre'], ['diarrhea', 'Diarreia'], ['sweet', 'Vontade de doce'], ['salt', 'Vontade de salgado'], ['hungry', 'Muito apetite']] },
  { id: 'sleep', title: 'Sono', single: true, opts: [['great', 'Dormiu bem'], ['restless', 'Sono agitado'], ['insomnia', 'Insônia'], ['sleepy', 'Muito sono']] },
  { id: 'skin', title: 'Pele e cabelo', opts: [['acne', 'Acne'], ['oilyskin', 'Pele oleosa'], ['dryskin', 'Pele seca'], ['oilyhair', 'Cabelo oleoso']] },
  { id: 'discharge', title: 'Corrimento', single: true, opts: [['none', 'Nenhum'], ['sticky', 'Pegajoso'], ['creamy', 'Cremoso'], ['watery', 'Aquoso'], ['eggwhite', 'Clara de ovo']] },
];
const CYC_ICON = { flow: 'droplet', pain: 'activity', mood: 'heart', energy: 'sparkles', digestion: 'inbox', sleep: 'moon', skin: 'user', discharge: 'droplet' };
const cycLabel = (cat, v) => (CYC.find((c) => c.id === cat)?.opts.find((o) => o[0] === v) || [, v])[1];
const dayLog = (k) => S.cycleLog[k] || {};
const isBleeding = (l) => ['light', 'medium', 'heavy'].includes(l.flow);
const hasAnyLog = (l) => !!l && (l.flow || l.energy || l.sleep || l.discharge || l.note || ['pain', 'mood', 'digestion', 'skin'].some((c) => (l[c] || []).length));
function cycleLogDraft(log = {}) {
  return Object.fromEntries(Object.entries(log).map(([key, value]) => [key, Array.isArray(value) ? [...value] : value]));
}
function cycleLogSummary(log) {
  if (!hasAnyLog(log)) return 'Nenhum registro para este dia.';
  const symptomCount = CYC.filter(({ id }) => id !== 'flow').reduce((count, { id, single }) => {
    const value = log[id];
    return count + (single ? Number(Boolean(value)) : Array.isArray(value) ? value.length : 0);
  }, 0);
  return [
    log.flow ? `Fluxo: ${cycLabel('flow', log.flow)}` : '',
    symptomCount ? `${symptomCount} ${plural(symptomCount, 'sintoma', 'sintomas')}` : '',
    log.note ? 'com anotação' : '',
  ].filter(Boolean).join(' · ');
}
function periodDaySet() {
  const set = new Set();
  Object.entries(S.cycleLog).forEach(([k, l]) => { if (isBleeding(l)) set.add(k); });
  S.cycle.forEach((c) => { const end = c.end || c.start; for (let k = c.start, n = 0; k <= end && n < 15; k = addDays(k, 1), n++) set.add(k); });
  return set;
}
function cycleStats() {
  const set = periodDaySet(), days = [...set].sort(), starts = [];
  days.forEach((k) => { if (!set.has(addDays(k, -1))) starts.push(k); });
  const lens = [];
  for (let i = 1; i < starts.length; i++) { const d = dayDiff(starts[i], starts[i - 1]); if (d >= 15 && d <= 60) lens.push(d); }
  const avg = lens.length ? Math.round(lens.reduce((a, b) => a + b, 0) / lens.length) : null;
  return { set, starts, avg, next: avg && starts.length ? addDays(starts[starts.length - 1], avg) : null };
}
function cycleDayNumber(k, st) { const prev = [...st.starts].filter((s) => s <= k).pop(); return prev ? dayDiff(k, prev) + 1 : null; }
function cycleCalendarPhase(day, stats) {
  return estimatedCyclePhase(day, stats.starts, stats.avg, stats.set);
}
function topSymptoms() {
  const from = addDays(today(), -90), cnt = {};
  Object.entries(S.cycleLog).forEach(([k, l]) => { if (k < from) return; ['pain', 'mood', 'digestion', 'skin'].forEach((c) => (l[c] || []).forEach((v) => { const key = c + ':' + v; cnt[key] = (cnt[key] || 0) + 1; })); ['energy', 'sleep'].forEach((c) => { if (l[c]) { const key = c + ':' + l[c]; cnt[key] = (cnt[key] || 0) + 1; } }); });
  return Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([key, n]) => { const [c, v] = key.split(':'); return [cycLabel(c, v), n]; });
}
function viewCiclo() {
  const g = gate('cycle', 'Ciclo'); if (g) return h`${areaNav('ciclo')}${pageTitle('Ciclo')}${g}`;
  const st = cycleStats(), tdy = today(), sel = ui.cycDay && ui.cycDay <= tdy ? ui.cycDay : tdy, log = dayLog(sel);
  const ym = ui.calMonth, [y, m] = ym.split('-').map(Number), first = new Date(y, m - 1, 1), nDays = new Date(y, m, 0).getDate();
  const strip = Array.from({ length: 14 }, (_, i) => addDays(tdy, i - 13));
  const dn = cycleDayNumber(sel, st);
  const hasCycleHistory = st.starts.length > 0;
  const cycleMoment = st.set.has(sel)
    ? ['Período registrado', 'Este dia faz parte de um período que você registrou.']
    : st.next === sel
      ? ['Início estimado', 'Esta é uma estimativa baseada nos seus registros anteriores.']
      : dn
        ? [`Dia ${dn} do ciclo`, sel === tdy ? 'Acompanhe como você se sente hoje.' : `Registro de ${shortDate(sel)}.`]
        : hasCycleHistory
          ? ['Sem ciclo iniciado nesta data', 'Selecione uma data a partir do início registrado para ver o dia do ciclo.']
          : ['Comece pelo primeiro registro', 'Marque o primeiro dia do fluxo menstrual. Com dois inícios registrados, você poderá ver médias e estimativas.'];
  const cells = []; for (let i = 0; i < (first.getDay() + 7 - weekStartDay()) % 7; i++) cells.push('<span></span>');
  for (let d = 1; d <= nDays; d++) {
    const k = `${ym}-${pad(d)}`, fut = k > tdy, phase = cycleCalendarPhase(k, st);
    const phaseLabel = phase === 'menstruation' ? 'menstruação registrada'
      : phase === 'fertile' ? 'janela fértil estimada'
        : phase === 'ovulation' ? 'ovulação estimada' : '';
    const phaseClass = phase ? `phase-${phase}` : '';
    cells.push(`<button type="button" class="${phaseClass} ${st.set.has(k) ? 'm' : st.next === k ? 'p' : ''} ${k === tdy ? 't' : ''} ${k === sel ? 's' : ''} ${hasAnyLog(S.cycleLog[k]) ? 'l' : ''}" ${fut ? 'disabled' : ''} data-action="cyc-day" data-d="${k}" aria-label="${d} de ${MESES_L[m - 1]}${phaseLabel ? ', ' + phaseLabel : st.next === k ? ', próximo início estimado' : ''}${hasAnyLog(S.cycleLog[k]) ? ', com registro' : ''}">${d}</button>`);
  }
  const top = topSymptoms();
  const cycleProgress = st.avg && dn ? clamp(Math.round(dn / st.avg * 100), 0, 100) : 0;
  return h`${areaNav('ciclo')}${pageTitle('Ciclo')}
    <section class="cycle-overview" aria-labelledby="cycle-overview-title"><header class="cycle-overview-head"><div><span>${hasCycleHistory ? 'SEU CICLO' : 'PRIMEIROS PASSOS'}</span><h2 id="cycle-overview-title">${cycleMoment[0]}<i>.</i></h2><p>${cycleMoment[1]}</p></div><button type="button" class="btn primary" data-action="cyc-open">${icon('plus', 16)}${hasAnyLog(log) ? 'Editar registro' : hasCycleHistory ? 'Registrar este dia' : 'Registrar primeiro dia'}</button></header>${hasCycleHistory ? h`<div class="stats cycle-overview-stats">${dn ? h`<div class="cycle-day-ring ${st.avg ? '' : 'is-unestimated'}" ${st.avg ? `style="--cycle-progress:${cycleProgress}%"` : ''}><span><b>${dn}</b><small>dia do ciclo</small></span></div>` : ''}${st.avg ? h`<div class="stat"><b>${st.avg} dias</b><span>duração média do ciclo</span></div><div class="stat"><b>${shortDate(st.next)}</b><span>próximo início estimado</span></div>` : h`<p class="cycle-next-step">Registre o próximo início da menstruação para calcular a duração média e mostrar estimativas.</p>`}</div>` : ''}</section>
    <section class="card cycle-day-entry" aria-labelledby="cd"><div class="head"><div><h2 id="cd">${sel === tdy ? 'Hoje' : cap(longDate(sel))}<i>.</i></h2><p class="cycle-day-summary">${hasAnyLog(log) ? cycleLogSummary(log) : hasCycleHistory ? 'Sem registro neste dia. Se quiser, anote sintomas ou fluxo.' : 'Ainda não há registro neste dia. Escolha uma data e registre o fluxo para começar.'}</p></div>${hasAnyLog(log) ? h`<button type="button" class="btn ghost sm" data-action="cyc-clear">Limpar o dia</button>` : ''}</div>
      <div class="scroll-x" role="group" aria-label="Escolher o dia">${strip.map((k) => h`<button type="button" class="dchip ${k === sel ? 'on' : ''} ${st.set.has(k) ? 'per' : ''}" data-action="cyc-day" data-d="${k}" aria-pressed="${k === sel}" aria-label="${longDate(k)}${st.set.has(k) ? ', período' : ''}${hasAnyLog(S.cycleLog[k]) ? ', com registro' : ''}"><span>${DIAS[pk(k).getDay()]}</span><b>${pk(k).getDate()}</b><i class="${hasAnyLog(S.cycleLog[k]) ? 'on' : ''}"></i></button>`)}</div></section>
    <section class="card cycle-calendar-card"><div class="head"><button class="ibtn" data-action="cal-month" data-n="-1" aria-label="Mês anterior">${icon('chevLeft', 20)}</button><div><p class="section-kicker">CALENDÁRIO DO CICLO</p><h2>${cap(ymLabel(ym))}</h2><p class="cycle-calendar-help">Selecione um dia. As cores indicam registros ou fases estimadas.</p></div><button class="ibtn" data-action="cal-month" data-n="1" aria-label="Próximo mês">${icon('chevRight', 20)}</button></div>
      <div class="cal">${raw(DIAS.map((d) => `<b>${d}</b>`).join('') + cells.join(''))}</div>
      <div class="cycle-calendar-legend" role="group" aria-label="Legenda das fases do calendário">
        <span><i class="lg m"></i>Menstruação registrada</span>
        <span><i class="lg fertile"></i>Janela fértil estimada</span>
        <span><i class="lg ovulation"></i>Ovulação estimada</span>
        <span><i class="lg p"></i>Próximo início estimado</span>
        <span><i class="lg l"></i>Dia com registro</span>
      </div></section>
    ${top.length ? h`<section class="card"><h2>Mais frequentes nos últimos 90 dias<i>.</i></h2><ul class="list">${top.map(([l, n]) => h`<li><span class="grow ttl">${l}</span><span class="badge">${n} ${plural(n, 'dia', 'dias')}</span></li>`)}</ul></section>` : ''}
    <div class="notice">${icon('info', 18)}<span>Para quem menstrua e quer entender o próprio padrão. As estimativas usam os intervalos entre inícios registrados e não substituem orientação médica nem servem como método contraceptivo.</span></div>`;
}

/* ---------- Ajustes ---------- */
function settingsSegment(look, key, label, options, action = 'look') {
  return h`<div class="seg" role="group" aria-label="${label}">${options.map(([value, text, ic, sample]) => h`<button type="button" aria-pressed="${String(look[key]) === String(value)}" data-action="${action}" data-k="${key}" data-v="${value}">${ic ? icon(ic, 16) : ''}${sample ? h`<span class="appearance-font-sample appearance-font-sample-${value}" aria-hidden="true">Aa</span>` : ''}<span class="appearance-segment-label">${text}</span></button>`)}</div>`;
}
function aparencia(s) {
  s = settingsView();
  const L = s.look;
  const currentPalette = s.theme === 'custom' ? 'Personalizada' : PALETTES[s.theme]?.[0] || PALETTES.rose[0];
  const group = (id, title, description, content) => h`<section class="appearance-settings-group" aria-labelledby="${id}"><div class="appearance-settings-copy"><h3 id="${id}">${title}</h3><p>${description}</p></div>${content}</section>`;
  const defaultAppearance = s.theme === 'rose' && L.custom === LOOK_DEFAULT.custom
    && L.density === LOOK_DEFAULT.density && L.font === LOOK_DEFAULT.font
    && !L.contrast && !L.readable && !L.highlightLinks && !L.reduceMotion;
  return h`<form class="card appearance-settings" data-form="settings-save" aria-labelledby="appearance-settings-title">
    <div class="appearance-settings-heading"><div><h2 id="appearance-settings-title">Aparência e acessibilidade<i>.</i></h2><p>As personalizações aparecem como prévia; use Salvar para mantê-las. Alterne o modo do tema pelo cabeçalho.</p></div><button type="button" class="btn sm" data-action="appearance-reset" ${defaultAppearance ? raw('disabled') : ''}>Restaurar padrão visual</button></div>
    ${group('appearance-color-title', 'Cor de destaque', `Paleta atual: ${currentPalette}. Escolha outra ou personalize uma cor.`, h`<div class="swatches appearance-swatches" role="group" aria-label="Paletas de cor">${Object.entries(PALETTES).map(([k, [n, c]]) => h`<button type="button" class="swatch" aria-label="Cor ${n}" aria-pressed="${String(s.theme === k)}" data-action="set-theme" data-v="${k}"><i style="background:${c}" aria-hidden="true"></i>${n}</button>`) }
      <label class="swatch appearance-custom-color${s.theme === 'custom' ? ' is-selected' : ''}"><i style="background:${s.theme === 'custom' ? paletteColors('custom', L)[0] : 'conic-gradient(#e0507a,#e8a33a,#6cc070,#3fa7d6,#8a6ae0,#e0507a)'}" aria-hidden="true"></i>Escolher cor<input type="color" class="sr" data-change="look-custom" value="${L.custom}" aria-label="Escolher cor de destaque"></label></div>`)}
    ${group('appearance-reading-title', 'Leitura e espaçamento', 'Ajuste o tamanho do texto e a distância entre os elementos da tela.', h`<div class="appearance-settings-controls">
      <div class="appearance-settings-option"><span class="appearance-settings-label">Tamanho do texto</span>${settingsSegment(L, 'font', 'Tamanho do texto', [['s', 'Pequeno', '', 'sample'], ['m', 'Médio', '', 'sample'], ['l', 'Grande', '', 'sample']])}</div>
      <div class="appearance-settings-option"><span class="appearance-settings-label">Espaçamento</span>${settingsSegment(L, 'density', 'Espaçamento', [['comfy', 'Confortável'], ['compact', 'Compacto']])}</div>
    </div>`)}
    ${group('appearance-accessibility-title', 'Acessibilidade', 'Opções adicionais para melhorar a distinção visual e reduzir animações.', h`<div class="settings-options">
      <label class="setting-toggle"><input type="checkbox" data-change="look-contrast" ${L.contrast ? raw('checked') : ''}><span class="setting-toggle-copy"><b>Alto contraste</b><span>Reforça textos secundários, bordas e foco dos controles.</span></span></label>
      <label class="setting-toggle"><input type="checkbox" data-change="look-readable" ${L.readable ? raw('checked') : ''}><span class="setting-toggle-copy"><b>Legibilidade aprimorada</b><span>Usa fonte simples e aumenta o espaçamento entre linhas.</span></span></label>
      <label class="setting-toggle"><input type="checkbox" data-change="look-highlight-links" ${L.highlightLinks ? raw('checked') : ''}><span class="setting-toggle-copy"><b>Destacar links</b><span>Sublinha os links para identificá-los com mais facilidade.</span></span></label>
      <label class="setting-toggle"><input type="checkbox" data-change="look-motion" ${L.reduceMotion ? raw('checked') : ''}><span class="setting-toggle-copy"><b>Reduzir movimento</b><span>Remove transições e animações da interface.</span></span></label>
    </div>`)}
    ${settingsSaveButton()}
  </form>`;
}
function profileSettings(s) {
  s = settingsView();
  const p = ui.profileDraft || {
    name: s.profile.name,
    age: s.profile.age == null ? '' : String(s.profile.age),
    weightKg: s.profile.weightKg == null ? '' : String(s.profile.weightKg),
  };
  const wc = estimateWaterGoal(s.profile);
  const profileDirty = profileDraftHasChanges(p, s.profile);
  return h`<div class="profile-settings-container">
    <form id="profile-settings-form" class="card profile-settings" aria-labelledby="settings-profile-title" data-form="settings-profile" novalidate>
    <div class="profile-settings-heading"><h2 id="settings-profile-title">Seu perfil<i>.</i></h2><p>Personalize sua saudação e, se quiser, receba uma sugestão de meta de água. Os campos são opcionais.</p></div>
    <div class="profile-greeting-preview" aria-live="polite"><span class="profile-greeting-avatar" aria-hidden="true">${icon('user', 22)}</span><span class="profile-greeting-copy"><span>PRÉVIA NA TELA INICIAL</span><b>${greet().toLowerCase()}, <span id="profile-preview-name">${p.name.trim() || 'seu nome'}</span>.</b></span></div>
    <section class="profile-settings-group" aria-labelledby="profile-name-title">
      <div><h3 id="profile-name-title">Nome para a saudação</h3><p>Aparece na tela inicial. É opcional.</p></div>
      <label class="f" for="pname">Como quer ser chamada(o)?<input type="text" id="pname" data-profile-field="name" value="${p.name}" maxlength="50" autocomplete="given-name"></label>
    </section>
    <section class="profile-settings-group" aria-labelledby="profile-water-title">
      <div><h3 id="profile-water-title">Sugestão de hidratação</h3><p>Idade e peso podem ajudar a estimar uma meta diária de água. Informe apenas o que quiser.</p></div>
      <div class="form profile-settings-fields"><label class="f" for="pa">Idade<input type="number" id="pa" data-profile-field="age" min="5" max="120" aria-describedby="profile-age-help" value="${p.age}"><span class="profile-field-help" id="profile-age-help">De 5 a 120 anos.</span></label><label class="f" for="pk">Peso (kg)<input type="text" id="pk" data-profile-field="weightKg" inputmode="decimal" aria-describedby="profile-weight-help" value="${p.weightKg}"><span class="profile-field-help" id="profile-weight-help">De 20 a 400 kg. Você pode usar vírgula ou ponto.</span></label></div>
      ${wc ? h`<div class="profile-water-suggestion"><div class="notice">${icon('droplet', 18)}<div class="grow"><b>Meta sugerida: ${wc.ml.toLocaleString('pt-BR')} ml por dia</b><br><span class="small">${waterWhy(wc)} É uma referência geral para adultos saudáveis. Em calor, treino intenso, gravidez ou amamentação costuma precisar de mais. Com doença renal, cardíaca ou orientação médica de limitar líquidos, siga seu médico.</span></div></div><div class="row"><button type="button" class="btn sm" data-action="suggest-water" ${wc.ml === s.prefs.waterGoalMl || profileDirty ? raw('disabled') : ''}>${wc.ml === s.prefs.waterGoalMl ? 'Meta já aplicada' : 'Usar esta meta'}</button></div></div>` : ''}
    </section>
      <div class="row profile-settings-actions"><button class="btn primary" type="submit" ${profileDirty ? '' : raw('disabled')}>Salvar</button></div>
      </form>
  </div>`;
}
function profileDraftHasChanges(draft, profile) {
  return draft.name !== (profile.name || '')
    || draft.age !== (profile.age == null ? '' : String(profile.age))
    || draft.weightKg !== (profile.weightKg == null ? '' : String(profile.weightKg));
}

const SETTINGS_SECTIONS = [
  ['profile', 'Seu perfil', 'user', 'Nome e informações opcionais'],
  ['appearance', 'Aparência', 'sun', 'Cor, leitura e acessibilidade'],
  ['areas-navigation', 'Áreas e navegação', 'grid', 'Ativar áreas e organizar os menus'],
  ['preferences', 'Calendário', 'calendar', 'Início da semana'],
  ['account', 'Conta e sincronização', 'cloud', 'Acesso online e Google Calendar'],
  ['data', 'Dados e backup', 'archive', 'Importação e cópias de segurança'],
];
function homeLayoutSettings(s) {
  const layout = s.prefs.homeLayout;
  const ordered = layout.order.map((id) => HOME_BLOCKS.find(([blockId]) => blockId === id)).filter(Boolean);
  return h`<section class="home-layout-settings" aria-labelledby="home-layout-title">
    <div class="settings-section-heading"><h3 id="home-layout-title">Tela inicial<i>.</i></h3><p>Escolha os blocos que aparecem na Home e deixe os mais importantes no topo.</p></div>
    <ol class="home-layout-list" aria-label="Blocos da tela inicial">${ordered.map(([id, label, description], index) => h`<li class="home-layout-item">
      <label class="home-layout-toggle"><input type="checkbox" data-change="home-block-visible" data-home-block="${id}" aria-label="${layout.visible.includes(id) ? 'Ocultar' : 'Mostrar'} ${label} na tela inicial" ${layout.visible.includes(id) ? raw('checked') : ''}><span><b>${label}</b><small>${description}</small></span></label>
      <span class="home-layout-controls"><span>${index + 1}º</span><button type="button" class="ibtn" data-action="home-block-move" data-home-block="${id}" data-direction="-1" aria-label="Mover ${label} para cima" ${index === 0 ? raw('disabled') : ''}>${icon('arrowUp', 16)}</button><button type="button" class="ibtn" data-action="home-block-move" data-home-block="${id}" data-direction="1" aria-label="Mover ${label} para baixo" ${index === ordered.length - 1 ? raw('disabled') : ''}>${icon('arrowDown', 16)}</button></span>
    </li>`)}</ol>
  </section>`;
}
function areasNavigationSettings(s) {
  s = settingsView();
  const items = normalizeMenuOrder(s.prefs.menuOrder)
    .map((id) => MENU_ITEMS.find((item) => item.id === id))
    .filter((item) => item && !HIDDEN_MENU_IDS.includes(item.id));
  const orderedItems = items;
  const defaultPreferences = defaultMenuPreferences();
  const isDefaultMenuSettings = isDefaultMenuPreferences(s.prefs);
  return h`<form class="card areas-navigation-settings" data-form="settings-save">
    <div class="head areas-navigation-head"><h2>Áreas e navegação<i>.</i></h2><button type="button" class="btn sm" data-action="menu-reset" ${isDefaultMenuSettings ? raw('disabled') : ''}>Restaurar padrão</button></div>
    <p class="small muted">Ative ou desative as áreas e organize os menus no mesmo lugar. Desativar uma área ou ocultar seu menu não apaga os dados. Início permanece sempre primeiro; Água fica dentro de Hábitos. Restaurar padrão volta à ordem inicial e marca todos os menus opcionais como visíveis, sem ativar áreas nem alterar dados.</p>
    <ol class="areas-navigation-list" aria-label="Áreas e menus principais">${items.map((item) => {
      const areaName = item.area ? AREAS[item.area]?.[0] || item.label : item.label;
      const areaDescription = item.area ? AREAS[item.area]?.[1] || '' : item.id === 'inicio' ? 'Página inicial do Aurora' : 'Tarefas, prazos e planejamento';
      const orderIndex = orderedItems.findIndex(({ id }) => id === item.id);
      const orderLabel = item.id === 'inicio' ? 'Sempre primeiro' : item.id === 'planejar' ? 'Sempre visível' : item.id === 'agua' ? 'Acessada dentro de Hábitos' : '';
      const areaEnabled = item.area ? s.areas[item.area] === true : false;
      return h`<li class="areas-navigation-item">
        <span class="areas-navigation-icon">${icon(item.icon, 20)}</span>
        ${item.area ? h`<label class="areas-navigation-toggle"><input type="checkbox" data-change="area" data-area="${item.area}" aria-label="${areaEnabled ? 'Desativar' : 'Ativar'} área ${areaName}" ${areaEnabled ? raw('checked') : ''}><span class="setting-toggle-copy"><span class="areas-navigation-name"><b>${areaName}</b><small class="area-status${areaEnabled ? ' is-active' : ''}">${areaEnabled ? 'Ativa' : 'Desativada'}</small></span><span>${areaDescription}</span></span></label>`
          : h`<span class="areas-navigation-copy"><b>${areaName}</b><span>${areaDescription}</span></span>`}
        <span class="areas-navigation-controls">
          ${item.area && !HIDDEN_MENU_IDS.includes(item.id)
            ? h`<label class="menu-visibility"><input type="checkbox" id="menu-visible-${item.id}" data-keep data-change="menu-visible" data-menu-id="${item.id}" aria-label="${s.prefs.visibleMenuItems.includes(item.id) ? 'Ocultar' : 'Mostrar'} ${item.label} no menu" ${s.prefs.visibleMenuItems.includes(item.id) ? raw('checked') : ''}><span>Mostrar no menu</span></label>`
            : h`<span class="menu-always-visible">${orderLabel}</span>`}
          ${HIDDEN_MENU_IDS.includes(item.id)
            ? ''
            : h`<span class="areas-navigation-order"><span class="areas-navigation-position">${item.id === 'inicio' ? '1º' : item.id === 'planejar' ? 'Fixo' : `${orderIndex + 1}º`}</span>
              <button type="button" class="ibtn" id="menu-move-up-${item.id}" data-action="menu-move" data-menu-id="${item.id}" data-direction="-1" aria-label="Mover ${item.label} para cima" ${orderIndex <= 1 ? raw('disabled') : ''}>${icon('arrowUp', 18)}</button>
              <button type="button" class="ibtn" id="menu-move-down-${item.id}" data-action="menu-move" data-menu-id="${item.id}" data-direction="1" aria-label="Mover ${item.label} para baixo" ${item.id === 'inicio' || orderIndex === orderedItems.length - 1 ? raw('disabled') : ''}>${icon('arrowDown', 18)}</button>
            </span>`}
        </span>
      </li>`;
    })}</ol>
    ${homeLayoutSettings(s)}
    ${settingsSaveButton()}
  </form>`;
}
function preferencesSettings(s) {
  s = settingsView();
  return h`<form class="card week-start-settings settings-section-card" aria-labelledby="week-start-title" data-form="settings-save">
    <div class="settings-section-heading"><h2 id="week-start-title">Calendário<i>.</i></h2><p>Escolha o dia em que a semana começa nas visualizações do Aurora.</p></div>
    <div class="appearance-settings-option"><span class="appearance-settings-label">A semana começa na</span>${settingsSegment(s.look, 'weekStart', 'Primeiro dia da semana', [[1, 'Segunda'], [0, 'Domingo']], 'preferences-week-start')}</div>
    ${settingsSaveButton()}
  </form>`;
}
function dataSettings(p) {
  const synced = ui.account.ready && Boolean(ui.account.user);
  const storageDescription = synced
    ? 'Os dados ficam neste navegador e também são sincronizados com sua Conta Aurora.'
    : ui.account.status === 'loading'
      ? 'Os dados ficam salvos neste navegador enquanto a conexão com a conta é verificada.'
      : 'Os dados são salvos automaticamente apenas neste navegador; não há sincronização com uma conta ativa.';
  const integritySlices = Object.keys(ui.integrityIssues);
  const failedSlices = [...ui.persistFailed];
  return h`<section class="card settings-section-card"><div class="settings-section-heading"><h2>Backup<i>.</i></h2><p>Baixe uma cópia dos seus dados para guardar ou levar para outro navegador.</p></div>
    <div class="notice data-location" role="status">${icon(synced ? 'cloud' : 'archive', 18)}<span>${storageDescription}</span></div>
    <p class="small muted">${p.lastBackup ? 'Último backup exportado neste navegador: ' + shortDate(isoDay(p.lastBackup)) + '.' : 'Você ainda não exportou um backup neste navegador.'}</p>
    ${integritySlices.length ? h`<div class="notice warn" role="alert"><span>Há dados locais inválidos em ${integritySlices.join(', ')}. Os valores originais continuam preservados e não serão sobrescritos. Importe um backup confiável para recuperar os dados; também baixe uma cópia bruta antes de substituir.</span></div><button class="btn" data-action="recovery-export">${icon('download', 18)}Baixar cópia de recuperação</button>` : ''}
    ${failedSlices.length && !integritySlices.length ? h`<div class="notice warn" role="alert"><span>Não foi possível ler ou salvar: ${failedSlices.join(', ')}. Alterações nessas áreas podem não estar gravadas; confira o espaço do navegador e faça um backup dos dados disponíveis.</span></div>` : ''}
    <div class="row"><button class="btn" data-action="export">${icon('download', 18)}Exportar backup</button></div></section>
    <section class="card settings-section-card"><div class="settings-section-heading"><h2>Restaurar<i>.</i></h2><p>Escolha um backup para conferir o conteúdo antes da confirmação. A restauração substitui os dados atuais; não combina registros.</p></div>
    <div class="row"><label class="btn backup-file-label">${icon('upload', 18)}Escolher backup<input type="file" accept="application/json,.json" data-change="import" class="sr"></label></div>
    <p class="err" id="imperr" role="alert"></p>
    <p class="small muted">São aceitos backups do Aurora nas versões 1 e 2.</p></section>
    <section class="card settings-section-card"><div class="settings-section-heading"><h2>Zona de cuidado<i>.</i></h2><p>Experimente a plataforma com exemplos ou apague os dados deste navegador.</p></div>
    <div class="row"><button class="btn" data-action="load-sample">Explorar com exemplos</button>
    <button class="btn danger" data-action="wipe-ask">${icon('trash', 18)}Apagar todos os dados</button></div></section>`;
}
function settingsStorageNotice(selectedTab) {
  if (selectedTab === 'data') return '';
  const integritySlices = Object.keys(ui.integrityIssues);
  if (integritySlices.length) {
    return h`<div class="notice warn settings-storage-notice" role="alert"><span>Há dados locais inválidos em ${integritySlices.join(', ')}. Os originais foram preservados; revise Dados e backup antes de continuar.</span><button type="button" class="btn sm" data-action="settings-section" data-settings-tab="data">Revisar dados</button></div>`;
  }
  const failedSlices = [...ui.persistFailed];
  if (failedSlices.length) {
    return h`<div class="notice warn settings-storage-notice" role="alert"><span>Não foi possível ler ou salvar: ${failedSlices.join(', ')}. Algumas alterações podem não estar gravadas.</span><button type="button" class="btn sm" data-action="settings-section" data-settings-tab="data">Ver opções de backup</button></div>`;
  }
  return '';
}
function accountFailure(error, context) {
  console.error(`Aurora: ${context}.`, error);
  ui.account.error = error instanceof Error ? error.message : String(error);
  ui.account.status = 'error';
  ui.account.ready = false;
  ui.account.busy = false;
  render();
  toast(ui.account.error);
}
async function refreshAccount() {
  ui.account.status = 'loading';
  ui.account.busy = true;
  ui.account.error = '';
  ui.account.ready = false;
  ui.account.lastSyncedAt = null;
  render();
  try {
    const options = await getAccountOptions();
    ui.account.options = options;
    if (!options.google) {
     ui.account.status = 'unconfigured';
     ui.account.user = null;
     ui.account.remote = null;
     return;
    }
    const user = await getCurrentAccount();
    if (!user) {
     ui.account.status = 'signed-out';
     ui.account.user = null;
     ui.account.remote = null;
     ui.account.revision = 0;
     return;
    }
    const remote = await getAccountState();
    ui.account.status = 'authenticated';
    ui.account.user = user;
    ui.account.remote = remote.slices;
    ui.account.revision = remote.revision;
    ui.account.calendar = null;
  } catch (error) {
    accountFailure(error, 'não foi possível verificar a conta');
    return;
  } finally {
    ui.account.busy = false;
    if (ui.settingsTab === 'account') render();
  }
}
function applyRemoteAccountState(snapshot) {
  if (Object.keys(ui.integrityIssues).length) {
    throw new Error('Recupere os dados locais inválidos antes de carregar a conta.');
  }
  const values = readAccountSnapshot(snapshot, defaults());
  const normalized = {};
  for (const slice of ACCOUNT_SLICES) {
    const result = normalizeSlice(slice, values[slice]);
    if (result.invalidCount) throw new Error(`O estado remoto contém dados inválidos em ${slice}; nada foi substituído.`);
    normalized[slice] = result.value;
  }
  const previous = Object.fromEntries(ACCOUNT_SLICES.map((slice) => [slice, S[slice]]));
  const previousStamps = Object.fromEntries(ACCOUNT_SLICES.map((slice) => [slice, stamps[slice]]));
  const failedBefore = new Set(ui.persistFailed);
  const blockedBefore = new Set(ui.persistBlocked);
  for (const slice of ACCOUNT_SLICES) {
    S[slice] = normalized[slice];
    ui.persistBlocked.delete(slice);
  }
  const result = runStorageTransaction({
    keys: ACCOUNT_SLICES,
    readRaw: (key) => window.localStorage.getItem(Persist.lsKey(key)),
    writeRaw: (key, value) => window.localStorage.setItem(Persist.lsKey(key), value),
    removeRaw: (key) => window.localStorage.removeItem(Persist.lsKey(key)),
    persist: (key) => Persist.save(key),
  });
  if (!result.ok) {
    ACCOUNT_SLICES.forEach((slice) => {
     S[slice] = previous[slice];
     if (previousStamps[slice] === undefined) delete stamps[slice];
     else stamps[slice] = previousStamps[slice];
    });
    ui.persistFailed.clear();
    failedBefore.forEach((slice) => ui.persistFailed.add(slice));
    ui.persistBlocked.clear();
    blockedBefore.forEach((slice) => ui.persistBlocked.add(slice));
    if (result.rollbackFailed) {
     ACCOUNT_SLICES.forEach((slice) => {
       ui.persistBlocked.add(slice);
       ui.persistFailed.add(slice);
       ui.integrityIssues[slice] = 1;
     });
     throw new Error('Falhou a gravação e a recuperação local. Não recarregue a página; exporte uma cópia de recuperação.');
    }
    throw new Error('Não foi possível salvar o estado da conta no navegador. Os dados locais anteriores foram preservados.');
  }
  ui.settingsDraft = null;
  ui.settingsDraftBase = null;
  return true;
}
async function importLocalAccountState(replaceExisting = false) {
  if (ui.account.busy || !ui.account.user) return;
  if (Object.keys(ui.integrityIssues).length) return toast('Recupere os dados locais inválidos antes de enviar a conta.');
  if (replaceExisting ? ui.account.revision === 0 : ui.account.revision !== 0) {
    return toast('O estado da conta mudou. Atualize a conexão antes de continuar.');
  }
  ui.account.busy = true;
  ui.account.error = '';
  render();
  try {
    const snapshot = createAccountSnapshot(S, stamps);
    const result = replaceExisting
     ? await replaceAccountState(snapshot, ui.account.revision)
     : await importAccountState(snapshot);
    ui.account.revision = result.revision;
    ui.account.remote = snapshot;
    ui.account.ready = true;
    ui.account.status = 'authenticated';
    ui.account.error = '';
    toast(replaceExisting ? 'Dados da conta substituídos.' : 'Dados locais enviados para a conta.');
  } catch (error) {
    accountFailure(error, 'não foi possível enviar os dados da conta');
    return;
  } finally {
    ui.account.busy = false;
    render();
    if (accountSyncPending) {
      accountSyncPending = false;
      queueAccountSync();
    }
  }
}
async function loadAccountState() {
  if (ui.account.busy || !ui.account.user) return;
  if (Object.keys(ui.integrityIssues).length) return toast('Recupere os dados locais inválidos antes de carregar a conta.');
  ui.account.busy = true;
  ui.account.lockUi = true;
  ui.account.error = '';
  render();
  try {
    const remote = await getAccountState();
    if (remote.revision === 0) throw new Error('A conta ainda não tem dados para carregar.');
    downloadFile(`aurora-backup-antes-da-conta-${today()}.json`, buildBackup(), 'application/json;charset=utf-8');
    applyRemoteAccountState(remote.slices);
    ui.account.remote = remote.slices;
    ui.account.revision = remote.revision;
    ui.account.ready = true;
    ui.account.status = 'authenticated';
    toast('Dados da conta carregados. O backup local anterior foi baixado.');
  } catch (error) {
    accountFailure(error, 'não foi possível carregar os dados da conta');
    return;
  } finally {
    ui.account.busy = false;
    ui.account.lockUi = false;
    render();
  }
}
let accountSyncTimer = null;
let accountSyncPending = false;
function queueAccountSync() {
  if (!ui.account.ready || !ui.account.user) return;
  if (ui.account.busy) {
    accountSyncPending = true;
    return;
  }
  clearTimeout(accountSyncTimer);
  accountSyncTimer = setTimeout(() => { syncAccountState(false); }, 900);
}
async function syncAccountState(showToast = true) {
  if (!ui.account.ready || !ui.account.user || ui.account.busy) return false;
  ui.account.busy = true;
  try {
    const snapshot = createAccountSnapshot(S, stamps);
    const result = await replaceAccountState(snapshot, ui.account.revision);
    ui.account.revision = result.revision;
    ui.account.remote = snapshot;
    ui.account.error = '';
    ui.account.status = 'authenticated';
    ui.account.ready = true;
    ui.account.lastSyncedAt = new Date().toISOString();
    if (showToast) toast('Dados sincronizados com a conta.');
    return true;
  } catch (error) {
    accountFailure(error, 'a sincronização da conta falhou');
    return false;
  } finally {
    ui.account.busy = false;
    if (ui.settingsTab === 'account') render();
    if (accountSyncPending) {
      accountSyncPending = false;
      queueAccountSync();
    }
  }
}
async function syncAccountCalendar() {
  if (!ui.account.ready || !ui.account.user || ui.account.busy) return;
  if (!await syncAccountState(false)) return;
  ui.account.busy = true;
  try {
    ui.account.calendar = await getCalendarStatus();
    const result = await syncCalendar();
    ui.account.calendar = { connected: true, calendarId: result.calendarId };
    toast(`${result.syncedEvents} eventos sincronizados com o calendário Aurora.`);
  } catch (error) {
    accountFailure(error, 'a sincronização do calendário falhou');
    return;
  } finally {
    ui.account.busy = false;
    render();
    if (accountSyncPending) {
      accountSyncPending = false;
      queueAccountSync();
    }
  }
}
function accountSettings() {
  const account = ui.account;
  const busy = account.busy || account.status === 'loading';
  const accountStatus = account.status === 'idle'
    ? 'Conecte o backend Aurora para consultar o acesso online.'
    : account.status === 'loading'
     ? 'Verificando a conta…'
     : account.status === 'unconfigured'
       ? 'O login Google ainda não está configurado no servidor.'
       : account.status === 'signed-out'
         ? 'Nenhuma conta está conectada neste navegador.'
         : account.user
           ? `Conectado como ${account.user.name || account.user.email}.`
           : 'Não foi possível conectar ao serviço da conta.';
  return h`<section class="card account-settings settings-section-card">
    <div class="settings-section-heading"><h2>Conta e sincronização<i>.</i></h2><p>A sincronização do Aurora é opcional; seus dados locais continuam disponíveis neste navegador.</p></div>
    <div class="account-status" data-status="${account.status}" role="status" aria-live="polite" ${busy ? raw('aria-busy="true"') : ''}><span class="account-status-icon">${icon(account.user ? 'cloud' : 'info', 19)}</span><p>${accountStatus}</p></div>
    ${account.error ? h`<p class="notice warn" role="alert">${account.error}</p>` : ''}
    ${account.user ? h`<p class="small muted">A revisão remota atual é ${account.revision}. Seus dados locais só são enviados depois de uma escolha explícita.</p>` : ''}
    ${account.user ? h`<p class="small muted">${account.lastSyncedAt ? `Última sincronização nesta sessão: ${new Date(account.lastSyncedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}.` : 'Ainda não houve sincronização de dados nesta sessão.'}</p>` : ''}
    ${account.status === 'idle' || account.status === 'error' || account.status === 'unconfigured'
     ? h`<button type="button" class="btn" data-action="account-refresh" ${busy ? raw('disabled') : ''}>Verificar conexão</button>`
     : ''}
    ${account.status === 'signed-out' && account.options?.google
     ? h`<a class="btn primary" href="/api/auth/google">Entrar com Google</a>`
     : ''}
    ${account.user ? h`<div class="account-actions">
     ${account.revision === 0
       ? h`<p class="small">A conta ainda não tem dados. Escolha importar o estado deste navegador para começar.</p><button type="button" class="btn primary" data-action="account-import-local" ${busy || Object.keys(ui.integrityIssues).length ? raw('disabled') : ''}>Importar dados deste navegador</button>`
       : h`<p class="small">Esta conta já tem dados. Carregar cria um backup local antes de substituir os dados compartilhados entre áreas.</p>
         <button type="button" class="btn" data-action="account-load-remote" ${busy || Object.keys(ui.integrityIssues).length ? raw('disabled') : ''}>Carregar dados da conta</button>
         <button type="button" class="btn danger" data-action="account-replace-open" ${busy || Object.keys(ui.integrityIssues).length ? raw('disabled') : ''}>Substituir dados da conta pelos deste navegador</button>`
     }
     ${account.ready ? h`<button type="button" class="btn" data-action="account-sync" ${busy ? raw('disabled') : ''}>Sincronizar agora</button>` : ''}
     ${account.ready ? h`<div class="account-calendar"><h3>Google Calendar</h3><p class="small">${account.calendar?.connected ? 'Calendário Aurora conectado.' : 'A autorização do Calendar será verificada ao sincronizar.'}</p><button type="button" class="btn sm" data-action="account-calendar-sync" ${busy ? raw('disabled') : ''}>Sincronizar tarefas e sessões</button></div>` : ''}
     <button type="button" class="btn back" data-action="account-logout" ${busy ? raw('disabled') : ''}>Sair da conta</button>
    </div>` : ''}
  </section>`;
}
function settingsSectionContent(s, p, selectedTab) {
  switch (selectedTab) {
    case 'appearance': return aparencia(s);
    case 'areas-navigation': return areasNavigationSettings(s);
    case 'preferences': return preferencesSettings(s);
    case 'account': return accountSettings();
    case 'data': return dataSettings(p);
    default: return profileSettings(s);
  }
}
function viewConfig() {
  const s = S.settings, p = s.prefs;
  const requestedTab = ui.settingsTab === 'areas' || ui.settingsTab === 'navigation' ? 'areas-navigation' : ui.settingsTab;
  const selected = SETTINGS_SECTIONS.some(([id]) => id === requestedTab) ? requestedTab : 'profile';
  const content = settingsSectionContent(s, p, selected);
  return h`${pageTitle('Ajustes')}${settingsStorageNotice(selected)}
    <div class="settings-layout">
      <nav class="settings-menu" aria-label="Opções de Ajustes"><span class="settings-menu-heading">PREFERÊNCIAS</span>${SETTINGS_SECTIONS.map(([id, label, ic, description]) => h`<button type="button" class="settings-link" data-action="settings-section" data-settings-tab="${id}" ${selected === id ? raw('aria-current="page"') : ''}><span class="settings-link-icon">${icon(ic, 19)}</span><span class="settings-link-copy"><b>${tabLabel(label)}</b><small>${description}</small></span>${icon('chevRight', 16, 'settings-link-arrow')}</button>`)}</nav>
      <div class="settings-content">${content}</div>
    </div>`;
}

const ROUTES = { inicio: viewInicio, planejar: viewPlanejar, pomodoro: viewPomodoro, financas: viewFinancas, ciclo: viewCiclo, habitos: viewHabits, config: viewConfig };

/* ========== Diálogos ========== */
function profileSetupDraft() {
  const p = S.settings.profile;
  return { step: 0, name: p.name || '', sex: p.sex || '', age: p.age || '', kg: p.weightKg || '', height: p.heightCm || '', theme: S.settings.theme, areas: { ...S.settings.areas } };
}
function openProfileSetup() {
  if (S.settings.onboardingComplete || ui.dlg?.type === 'onboard') return;
  S.settings.introSeen = true;
  ui.exploreNoticeDismissed = true;
  ui.returnDialog = ui.dlg;
  ui.dlg = createDialog('onboard', profileSetupDraft());
  commit('settings');
}
function closeProfileSetup() {
  if (ui.dlg?.type !== 'onboard') return;
  ui.dlg = ui.returnDialog;
  ui.returnDialog = null;
  render();
}
function createDialog(type, d) {
  return { type, d, dirty: false, initial: JSON.stringify(d) };
}
function dialogDraftSnapshot(draft) {
  const value = { ...draft };
  ['confirm', 'confirmClear', 'confirmDel', 'error', 'step'].forEach((key) => { delete value[key]; });
  return JSON.stringify(value);
}
function askDiscardDialog(next = null, onDiscard = null) {
  const previous = ui.dlg;
  ui.dlgPending = { previous, next, onDiscard };
  ui.dlg = createDialog('discard', {});
  render();
}
const dlgOpen = (type, d = {}) => {
  const next = createDialog(type, d);
  if (ui.dlg?.dirty) { askDiscardDialog(next); return; }
  ui.dlg = next;
  render();
};
const CONFIRMABLE_ACTIONS = new Set([
  'appearance-reset',
  'clear-sample',
  'del-plan',
  'del-session',
  'del-subject',
  'del-task',
  'del-water',
  'cyc-clear',
  'goal-del',
  'habit-delete',
  'menu-reset',
]);
function requestActionConfirmation(action, data, title, message, confirmLabel = 'Confirmar') {
  if (!CONFIRMABLE_ACTIONS.has(action)) {
    console.error('Aurora: ação sem confirmação configurada.', action);
    toast('Não foi possível confirmar esta ação.');
    return;
  }
  ui.confirmPrevious = ui.dlg && !ui.dlg.dirty ? ui.dlg : null;
  dlgOpen('action-confirm', { action, data, title, message, confirmLabel });
}
const dlgKeepEditing = () => {
  if (ui.dlg?.type !== 'discard' || !ui.dlgPending) return;
  ui.dlg = ui.dlgPending.previous;
  ui.dlgPending = null;
  render();
};
const dlgDiscardChanges = () => {
  if (ui.dlg?.type !== 'discard') return;
  const pending = ui.dlgPending;
  ui.dlg = pending?.next || null;
  if (pending?.previous?.type === 'onboard') ui.returnDialog = null;
  ui.dlgPending = null;
  render();
  if (pending?.onDiscard) pending.onDiscard();
}
const dlgClose = () => {
  if (ui.dlg?.type === 'action-confirm') {
    ui.dlg = ui.confirmPrevious;
    ui.confirmPrevious = null;
    render();
    return;
  }
  if (ui.dlg?.type === 'onboard') {
    if (ui.dlg.dirty) { askDiscardDialog(ui.returnDialog); return; }
    closeProfileSetup();
    return;
  }
  if (ui.dlg?.type === 'discard') { dlgKeepEditing(); return; }
  if (ui.dlg?.type === 'taskplan' && ui.dlg.d.confirm) { ui.dlg = null; render(); return; }
  if (ui.dlg?.type === 'taskplan' && taskPlanDirty()) { ui.dlg.d.confirm = true; render(); return; }
  if (ui.dlg?.dirty) { askDiscardDialog(); return; }
  ui.dlg = null;
  ui.dlgPending = null;
  render();
};
const setPath = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); const t = ks.reduce((a, k) => a[k], o); t[last] = v; };
const dlgField = (label, inner, cls = '') => h`<label class="f ${cls}"><span class="f-label">${label}</span>${inner}</label>`;
const dlgWrap = (body, foot, bodyClass = '') => h`<div class="dlg-body ${bodyClass}">${body}</div><div class="dlg-foot">${foot}</div>`;
const closeBtn = h`<button type="button" class="ibtn" data-action="dlg-close" aria-label="Fechar" style="margin:-8px -8px 0 0">${icon('close', 20)}</button>`;

function planTitles(d) {
  const lines = d.steps.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 12).map((x) => x.slice(0, 120));
  return lines.length ? lines : [d.goal.trim().slice(0, 120)];
}
function dlgActionConfirm() {
  const d = ui.dlg.d;
  return dlgWrap(h`<div class="head"><div><h2 id="dt">${d.title}<i>.</i></h2><p class="small">${d.message}</p></div>${closeBtn}</div>
    <p class="notice warn" role="alert">A ação só será executada depois que você confirmar.</p>`,
    h`<button type="button" class="btn back" data-action="action-confirm-cancel">Cancelar</button><button type="button" class="btn danger" data-action="action-confirm-accept">${d.confirmLabel}</button>`);
}
function dlgTaskPlan() {
  const d = ui.dlg.d, titles = planTitles(d);
  if (d.confirm) return dlgWrap(h`<div class="wiz-h"><h2 id="dt">Descartar o que você escreveu?</h2><p>Seu objetivo e suas etapas ainda não foram salvos. Se fechar agora, o texto será descartado.</p></div>`,
    h`<button class="btn" data-action="plan-discard">Descartar</button><button class="btn primary" data-action="plan-keep">Continuar planejando</button>`);
  const prompts = ['O que você precisa realizar? Conte do seu jeito.', 'Quais passos pequenos levam até lá? Escreva um por linha.', 'Quando você quer começar?', 'Confira o plano. Ao confirmar, as tarefas entram na sua lista.'];
  const body = d.step === 0 ? dlgField('Seu objetivo', h`<textarea id="f0" data-dlg="goal" maxlength="240" rows="3" placeholder="Ex.: me preparar para a prova de biologia">${d.goal}</textarea>`)
    : d.step === 1 ? h`${dlgField('Etapas (uma por linha)', h`<textarea id="f0" data-dlg="steps" maxlength="1000" rows="5" placeholder="Revisar os capítulos 1 e 2&#10;Fazer exercícios de genética">${d.steps}</textarea>`)}<p class="fine">Sem etapas? Deixe vazio para criar uma tarefa só com o objetivo.</p>`
    : d.step === 2 ? h`<div class="form">${dlgField('Começar em', h`<input id="f0" type="date" data-dlg="start" value="${d.start}">`, 'full')}${dlgField('Prioridade', h`<select data-dlg="priority">${prioOptions(d.priority)}</select>`)}</div><label class="row" style="gap:12px"><input type="checkbox" data-dlg="spread" ${d.spread ? raw('checked') : ''}><span class="small">Distribuir uma etapa por dia, a partir da data escolhida</span></label>`
    : h`<div class="card flat"><b>${d.goal.trim()}</b><ul class="list">${titles.map((t, i) => h`<li>${icon('check', 16)}<span class="grow">${t}</span>${d.start ? h`<span class="badge">${shortDate(d.spread ? addDays(d.start, i) : d.start)}</span>` : ''}</li>`)}</ul><p class="fine">Prioridade ${PRIO[d.priority].toLowerCase()}${d.start ? '' : ' · sem data (vai para a caixa de entrada)'}</p></div>`;
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap;align-items:flex-start"><div class="wiz-h"><h2 id="dt">Plano por etapas<i>.</i></h2><p>${prompts[d.step]}</p></div>${closeBtn}</div>
    <div class="steps" aria-label="Etapa ${d.step + 1} de 4">${[0, 1, 2, 3].map((i) => h`<i class="${i <= d.step ? 'on' : ''}"></i>`)}</div>${body}${d.error ? h`<p class="err" role="alert">${d.error}</p>` : ''}
    <p class="fine">Você pode revisar tudo antes de adicionar as tarefas.</p>`,
    h`${d.step > 0 ? h`<button class="btn back" data-action="plan-back">Voltar</button>` : ''}${d.step < 3 ? h`<button class="btn primary" data-action="plan-next">Continuar</button>` : h`<button class="btn primary" data-action="plan-create">Adicionar ${titles.length} ${plural(titles.length, 'tarefa', 'tarefas')}</button>`}`);
}
function dlgTask() {
  const d = ui.dlg.d, subs = d.subs || [], creating = d.create === true;
  return dlgWrap(h`<div class="head task-dialog-head"><span class="task-dialog-mark" aria-hidden="true">${icon(creating ? 'plus' : 'check', 20)}</span><div><p class="task-dialog-eyebrow">${creating ? 'planejamento rápido' : 'organize os detalhes'}</p><h2 id="dt">${creating ? 'Nova tarefa' : 'Editar tarefa'}<i>.</i></h2></div>${closeBtn}</div>
    <form id="dlgform" class="form task-form" data-form="dlg-task">${dlgField('Título', h`<input id="f0" type="text" data-dlg="title" value="${d.title}" maxlength="120" required placeholder="O que você precisa fazer?">`, 'full task-title-field')}
      ${dlgField('Prazo', h`<input type="date" data-dlg="due" value="${d.due}">`)}${dlgField('Hora', h`<input type="time" data-dlg="time" value="${d.time || ''}">`)}
      ${dlgField('Repetir', h`<select data-dlg="repeat">${Object.entries(REPEATS).map(([k, v]) => h`<option value="${k}" ${k === (d.repeat || 'none') ? raw('selected') : ''}>${v}</option>`)}</select>`)}
      ${dlgField('Lembrete', h`<select data-dlg="remind" ${d.time ? '' : raw('disabled')}>${REMINDS.map(([k, v]) => h`<option value="${k}" ${String(d.remind == null ? '' : d.remind) === k ? raw('selected') : ''}>${v}</option>`)}</select>${d.time ? '' : h`<span class="task-field-help">Escolha uma hora para ativar.</span>`}`)}
      ${dlgField('Prioridade', h`<select data-dlg="priority">${prioOptions(d.priority)}</select>`)}
      <details class="task-notes full" ${d.notes ? raw('open') : ''}><summary>Adicionar notas <span>opcional</span></summary><textarea data-dlg="notes" rows="3" maxlength="2000" placeholder="Detalhes, links, o que lembrar…">${d.notes || ''}</textarea></details></form>
    <div class="f"><span class="lbl">Etiquetas</span>
      ${(d.tags || []).length ? h`<div class="chips">${d.tags.map((g, i) => h`<span class="chip on tgchip">#${g}<button type="button" class="ibtn" data-action="tg-del" data-i="${i}" aria-label="Remover etiqueta ${g}">${icon('close', 14)}</button></span>`)}</div>` : ''}
      <form class="aibar" data-form="tg-add" style="border-radius:14px"><label class="sr" for="tgn">Nova etiqueta</label><input type="text" id="tgn" name="tg" maxlength="24" placeholder="Adicionar etiqueta" autocomplete="off"><button class="btn sm" type="submit">${icon('plus', 16)}Adicionar</button></form>
      ${allTags().filter((g) => !(d.tags || []).includes(g)).length ? h`<div class="chips">${allTags().filter((g) => !(d.tags || []).includes(g)).slice(0, 8).map((g) => h`<button type="button" class="chip" data-action="tg-pick" data-v="${g}">#${g}</button>`)}</div>` : ''}</div>
    <div class="f"><span class="lbl">Subtarefas${subs.length ? ` (${subs.filter((x) => x.done).length}/${subs.length})` : ''}</span>
      ${subs.length ? h`<ul class="list tight subl">${subs.map((x, i) => h`<li><button type="button" class="chk" role="checkbox" aria-checked="${!!x.done}" aria-label="${x.done ? 'Reabrir' : 'Concluir'}: ${x.title}" data-action="st-toggle" data-i="${i}"><span>${icon('check', 15)}</span></button><span class="grow ${x.done ? 'st-done' : ''}">${x.title}</span><button type="button" class="ibtn" data-action="st-del" data-i="${i}" aria-label="Remover ${x.title}">${icon('close', 18)}</button></li>`)}</ul>` : ''}
      <form class="aibar" data-form="st-add" style="border-radius:14px"><label class="sr" for="stn">Nova subtarefa</label><input type="text" id="stn" name="st" maxlength="100" placeholder="Adicionar subtarefa" autocomplete="off"><button class="btn sm" type="submit">${icon('plus', 16)}Adicionar</button></form></div>`,
    creating
      ? h`<button type="button" class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary" type="submit" form="dlgform">Adicionar tarefa</button>`
      : h`<button type="button" class="btn danger back" data-action="del-task-dlg" aria-label="Excluir tarefa">${icon('trash', 18)}</button><button type="button" class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary" type="submit" form="dlgform">Salvar</button>`,
    'task-dialog');
}
function dlgCycleLog() {
  const { day, log } = ui.dlg.d;
  const flow = CYC.find(({ id }) => id === 'flow');
  const groups = CYC.filter(({ id }) => id !== 'flow');
  const choiceStatus = (count, single) => count
    ? `${count} selecionado${count === 1 ? '' : 's'}`
    : `Opcional · ${single ? 'escolha 1' : 'várias opções'}`;
  const choiceButton = (category, value, label, selected, id = '') => h`<button type="button" ${id ? raw(`id="${id}"`) : ''} class="chip" aria-pressed="${selected}" data-action="cyc-opt" data-c="${category}" data-v="${value}"><span class="cycle-choice-mark" aria-hidden="true">${icon('check', 14)}</span>${label}</button>`;
  return dlgWrap(h`<form id="dlgform" class="cycle-log-form" data-form="cycle-log">
    <div class="cycle-log-heading"><div><span class="cycle-log-eyebrow">Registro do ciclo</span><h2 id="dt">${longDate(day)}</h2><p>Marque o que se aplica a este dia. O preenchimento é opcional.</p></div>${closeBtn}</div>
    <section class="cycle-flow-group" role="group" aria-labelledby="cycle-flow-title">
      <div class="cycle-group-heading"><div><h3 id="cycle-flow-title">${icon(CYC_ICON.flow, 16)}Fluxo menstrual</h3><p>Escolha uma opção. Leve, médio ou intenso inicia a contagem; escape fica fora das estimativas.</p></div><span class="cycle-group-mode">${log.flow ? `Selecionado: ${cycLabel('flow', log.flow)}` : 'Opcional · escolha 1'}</span></div>
      <div class="chips" role="group" aria-label="Intensidade do fluxo">${flow.opts.map(([value, label], index) => choiceButton('flow', value, label, log.flow === value, index === 0 ? 'f0' : ''))}</div>
    </section>
    <div class="cycle-symptoms-heading"><h3 id="cycle-symptoms-title">Sintomas e sinais</h3><p>Marque todos os que se aplicam. Em energia, sono e corrimento, escolha apenas uma opção.</p></div>
    <div class="cycle-symptom-grid" role="group" aria-labelledby="cycle-symptoms-title">${groups.map((group) => {
      const current = group.single ? (log[group.id] ? [log[group.id]] : []) : (log[group.id] || []);
      return h`<section class="sym cycle-symptom-group" role="group" aria-labelledby="cycle-group-${group.id}">
        <div class="cycle-group-heading"><h3 id="cycle-group-${group.id}">${icon(CYC_ICON[group.id], 16)}${group.title}</h3><span class="cycle-group-mode">${choiceStatus(current.length, group.single)}</span></div>
        <div class="chips">${group.opts.map(([value, label]) => choiceButton(group.id, value, label, current.includes(value)))}</div>
      </section>`;
    })}</div>
    ${dlgField('Anotações do dia', h`<textarea data-dlg="log.note" maxlength="500" rows="3" placeholder="Algo que você queira lembrar…">${log.note || ''}</textarea>`, 'full')}
  </form>`,
  h`<button type="button" class="btn back" data-action="dlg-close">Cancelar</button><button type="submit" class="btn primary" form="dlgform">Salvar registro</button>`);
}
function dlgSession() {
  const d = ui.dlg.d;
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Editar sessão<i>.</i></h2>${closeBtn}</div>
    <form id="dlgform" class="form" data-form="dlg-session">${dlgField('Minutos', h`<input id="f0" type="number" min="1" max="1440" data-dlg="min" value="${d.min}" required>`)}${dlgField('Data', h`<input type="date" data-dlg="date" value="${d.date}" max="${today()}">`)}</form>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary" type="submit" form="dlgform">Salvar</button>`);
}
function dlgHabitEdit() {
  const d = ui.dlg.d, edit = Boolean(d.id), habit = edit ? S.habits.find((item) => item.id === d.id) : null;
  return dlgWrap(h`<div class="head"><div><h2 id="dt">${edit ? 'Editar hábito' : 'Novo hábito'}<i>.</i></h2><p class="small muted">${edit ? 'Ajuste os dias e o lembrete deste hábito.' : 'Escolha um nome e os dias em que quer acompanhar.'}</p></div>${closeBtn}</div>
    <form id="dlgform" class="form" data-form="habit-edit">
      <label class="f full">Nome<input id="f0" name="name" type="text" data-dlg="name" value="${d.name}" maxlength="60" required autocomplete="off" placeholder="Ex.: Ler por 10 minutos"></label>
      <fieldset class="habit-schedule full"><legend>Em quais dias?</legend><div class="habit-weekday-picker">${DIAS.map((day, index) => h`<label class="${index === pk(today()).getDay() ? 'is-today' : ''}"><input type="checkbox" name="days" value="${index}" ${d.days.includes(index) ? raw('checked') : ''}><span>${day}</span></label>`)}</div></fieldset>
      <label class="f full">Lembrete no app (opcional)<input type="time" name="remind" data-dlg="remind" value="${d.remind || ''}"><span class="small muted">Só aparece enquanto o Aurora estiver aberto.</span></label>
    </form>
    ${habit ? h`<div class="habit-edit-history">${habitMonthlyHistory(habit)}</div>` : ''}`,
    h`${edit ? h`<button type="button" class="btn danger back" data-action="habit-delete-dialog">${icon('trash', 18)}Excluir</button><button type="button" class="btn back" data-action="${habit?.status === 'archived' ? 'habit-restore' : 'habit-archive'}" data-id="${d.id}">${habit?.status === 'archived' ? 'Restaurar' : 'Arquivar'}</button>` : h`<button class="btn back" data-action="dlg-close">Cancelar</button>`}<button class="btn primary" type="submit" form="dlgform">${edit ? 'Salvar alterações' : 'Adicionar hábito'}</button>`);
}
function globalSearchResults(query) {
  const searchableCycleLogs = areaOn('cycle')
    ? Object.fromEntries(Object.entries(S.cycleLog).map(([date, value]) => {
      const log = value && typeof value === 'object' ? value : {};
      const searchText = CYC.flatMap(({ id, title }) => {
        const rawValue = log[id];
        const values = Array.isArray(rawValue) ? rawValue : rawValue ? [rawValue] : [];
        return [title, ...values.map((entry) => cycLabel(id, entry))];
      }).join(' ');
      return [date, { ...log, searchText: `${searchText}${isBleeding(log) ? ' menstruação fluxo menstrual' : ''}` }];
    }))
    : {};
  const results = searchRecords({
    tasks: S.tasks,
    transactions: S.finance.tx,
    accounts: S.finance.accounts,
    habits: areaOn('habits') ? S.habits : [],
    water: areaOn('water') ? S.water : [],
    subjects: areaOn('studies') ? S.subjects : [],
    sessions: areaOn('studies') ? S.sessions : [],
    cycleLogs: searchableCycleLogs,
  }, query);
  if (String(query).trim().length < 2) return h`<p class="small muted">Digite pelo menos duas letras para buscar em Planejar, Estudos, Hábitos, Finanças e Ciclo.</p>`;
  if (!results.length) return empty('Nenhum resultado', 'Tente outro nome, categoria ou descrição.', '', 'search');
  const resultIcons = { task: 'check', transaction: 'wallet', habit: 'sparkles', water: 'droplet', subject: 'book', session: 'book', cycle: 'heart' };
  const groups = [...results.reduce((map, item) => {
    if (!map.has(item.area)) map.set(item.area, []);
    map.get(item.area).push(item);
    return map;
  }, new Map())];
  return h`<div class="global-search-results">${groups.map(([area, items]) => h`<section class="global-search-group" aria-label="Resultados em ${area}"><h3>${area}<span>${items.length}</span></h3><ul class="list">${items.map((item) => h`<li><button type="button" class="global-search-result" data-action="search-result" data-kind="${item.kind}" data-id="${item.id}"><span class="global-search-kind">${icon(resultIcons[item.kind] || 'search', 16)}</span><span class="grow"><b class="ttl">${item.title}</b><small class="small muted">${item.detail || item.kind}</small></span>${icon('chevRight', 16)}</button></li>`)}</ul></section>`)}</div>`;
}
function dlgSearch() {
  const query = ui.dlg.d.query || '';
  return dlgWrap(h`<div class="head global-search-head"><div><h2 id="dt">Buscar no Aurora<i>.</i></h2><p class="small muted">Planejar, Estudos, Hábitos, Finanças e Ciclo</p></div>${closeBtn}</div>
    <label class="search global-search-input"><span class="sr">Buscar em todas as áreas</span>${icon('search', 18)}<input id="f0" type="search" data-dlg="query" value="${query}" placeholder="Nome, matéria, categoria ou descrição" autocomplete="off"></label>
    <div id="global-search-results" aria-live="polite">${globalSearchResults(query)}</div>`,
    h`    <span class="small muted">Atalho: Ctrl+K ou ⌘K · Esc para fechar</span><button class="btn back" data-action="dlg-close">Fechar</button>`);
}
function dlgQuickCreate() {
  const option = (kind, iconName, title, description, tone = '') => h`<button type="button" class="quick-create-option ${tone}" data-action="quick-create" data-kind="${kind}"><span class="quick-create-icon">${icon(iconName, 20)}</span><span><b>${title}</b><small>${description}</small></span>${icon('chevRight', 16)}</button>`;
  const hasAccounts = S.finance.accounts.length > 0;
  return dlgWrap(h`<div class="quick-create-head"><span class="quick-create-brand" aria-hidden="true">${icon('plus', 20)}</span><div><p>ATENÇÃO AO AGORA</p><h2 id="dt">O que você quer criar<i>?</i></h2><span>Escolha um registro e continue no contexto certo.</span></div>${closeBtn}</div><div class="quick-create-list">
    ${option('task', 'check', 'Tarefa', 'Algo que você precisa fazer hoje.', 'accent')}
    ${option('expense', 'wallet', hasAccounts ? 'Despesa' : 'Conta financeira', hasAccounts ? 'Registre uma saída ou compromisso.' : 'Cadastre onde seu dinheiro fica primeiro.', 'finance')}
    ${option('habit', 'check', 'Hábito', 'Um pequeno passo para repetir na rotina.', 'habit')}
    ${areaOn('studies') ? option('subject', 'book', 'Matéria', 'Comece a acompanhar seus estudos.', 'study') : ''}
    ${areaOn('cycle') ? option('cycle', 'heart', 'Registro do ciclo', 'Registre como você está hoje.', 'cycle') : ''}
  </div>`, h`<button class="btn back" data-action="dlg-close">Cancelar</button>`, 'quick-create-dialog');
}
function dlgAccountReplace() {
  return dlgWrap(h`<div class="head"><h2 id="dt">Substituir os dados da conta?<i>.</i></h2>${closeBtn}</div>
    <p>Os dados deste navegador serão enviados e passarão a substituir o estado remoto. O navegador não será apagado. Faça um backup antes se quiser guardar a versão atual da conta.</p>
    <p class="notice warn" role="alert">Esta ação substitui tarefas, hábitos, estudos, Finanças, Água, Ciclo e Ajustes da conta. Ela não pode ser desfeita pelo servidor.</p>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn danger" data-action="account-replace-do">Substituir dados remotos</button>`);
}
function dlgWipe() {
  return dlgWrap(h`<div class="head destructive-heading"><span class="destructive-mark" aria-hidden="true">${icon('trash', 20)}</span><div><p class="destructive-eyebrow">Ação permanente</p><h2 id="dt">Apagar todos os dados?</h2></div>${closeBtn}</div>
    <div class="destructive-summary"><p class="destructive-copy">Isso remove todas as informações salvas neste navegador. Depois da confirmação, não será possível recuperar os dados.</p>
    <aside class="destructive-note" role="alert">${icon('alert', 18)}<span><b>Faça um backup antes</b><small>Exporte uma cópia agora se quiser guardar seus dados.</small></span></aside></div>`,
    h`<button type="button" class="btn back" data-action="dlg-close">Cancelar e manter dados</button><button type="button" class="btn danger" data-action="wipe">Apagar permanentemente</button>`,
    'destructive-dialog');
}
function dlgWipeComplete() {
  return dlgWrap(h`<div class="wipe-complete"><span class="wipe-complete-mark" aria-hidden="true">${icon('check', 24)}</span><div class="wiz-h"><span class="eyebrow">Tudo pronto</span><h2 id="dt">Seus dados foram apagados<i>.</i></h2><p>O Aurora está limpo neste navegador. Escolha como prefere recomeçar.</p></div><div class="wipe-complete-options"><div>${icon('calendarCheck', 18)}<span><b>Começar do zero</b><small>Crie suas próprias tarefas e personalize aos poucos.</small></span></div><div>${icon('sparkles', 18)}<span><b>Explorar com exemplos</b><small>Veja a plataforma preenchida com dados de demonstração.</small></span></div></div></div>`,
    h`<button type="button" class="btn back" data-action="wipe-sample">Ver exemplos</button><button type="button" class="btn primary" data-action="wipe-restart">Começar do zero</button>`,
    'wipe-complete-dialog');
}

/* ---- Introdução rápida ---- */
const INTRO_AREAS = [['pomodoro', 'clock'], ['finances', 'wallet'], ['studies', 'book'], ['cycle', 'heart'], ['habits', 'check']];
function dlgIntro() {
  const body = h`<div class="quick-intro"><div class="quick-intro-copy"><span class="quick-intro-brand" aria-hidden="true">${brandIcon(52)}</span><div class="wiz-h"><span class="eyebrow">Bem-vinda(o) ao Aurora</span><h2 id="dt">Comece pelo seu dia<i>.</i></h2><p>Crie tarefas e organize o que importa agora. Perfil, aparência e áreas extras ficam disponíveis quando você quiser.</p></div><p class="fine">Seus dados permanecem neste navegador.</p></div><ul class="quick-intro-points"><li>${icon('calendarCheck', 18)}<span><b>Planeje em poucos segundos</b><small>Adicione uma tarefa ou monte um plano por etapas.</small></span></li><li>${icon('grid', 18)}<span><b>Personalize depois</b><small>Ative Estudos, Finanças, Hábitos e outras áreas em Ajustes.</small></span></li></ul></div>`;
  const foot = h`<button class="btn ghost" data-action="ob-sample">Ver um exemplo</button><button class="btn primary" data-action="intro-skip">Começar a planejar</button>`;
  return dlgWrap(body, foot, 'quick-intro-dialog');
}

/* ---- Boas-vindas em 3 passos ---- */
const OB_AREAS = [['finances', 'wallet'], ['cycle', 'heart'], ['habits', 'check']];
function dlgOnboard() {
  const d = ui.dlg.d, st = d.step;
  const dots = h`<div class="steps" aria-label="Passo ${st + 1} de 3">${[0, 1, 2].map((i) => h`<i class="${i <= st ? 'on' : ''}"></i>`)}</div>`;
  let body, foot;
  if (st === 0) {
    body = h`${dots}<div class="wiz-h">${brandIcon(52)}<h2 id="dt">Oi! Vamos deixar o <span class="brand-name">Aurora</span> com a sua cara<i>.</i></h2><p>Seu perfil é opcional para criar tarefas. Para iniciar seus Estudos, o app solicitará as informações necessárias. Você pode cancelar e continuar explorando.</p></div>
      ${dlgField('Como você quer ser chamada(o)?', h`<input id="f0" type="text" data-dlg="name" value="${d.name}" maxlength="50" autocomplete="given-name" placeholder="Seu nome ou apelido">`)}
      <div class="f" role="group" aria-label="Cor do app"><span style="font-size:.8125rem;font-weight:600;color:var(--muted)">Escolha uma cor</span><div class="swatches">${Object.entries(PALETTES).map(([k, [n, c]]) => h`<button type="button" class="swatch" aria-pressed="${d.theme === k}" data-action="ob-theme" data-v="${k}"><i style="background:${c}"></i>${n}</button>`)}</div></div>
      <button class="btn ghost sm" data-action="ob-sample">Explorar com exemplos</button>`;
    foot = h`<button class="btn back" data-action="ob-skip">Agora não</button><button class="btn primary" data-action="ob-next">Continuar</button>`;
  } else if (st === 1) {
    body = h`${dots}<div class="wiz-h"><h2 id="dt">Conte um pouco sobre você<i>.</i></h2><p>Opcional. Idade e peso só ajudam a sugerir uma meta de água. Você pode deixar tudo em branco e alterar depois em Ajustes.</p></div>
      <div class="trio">${dlgField('Idade', h`<input id="f0" type="number" data-dlg="age" value="${d.age}" min="5" max="120" inputmode="numeric" placeholder="anos">`)}${dlgField('Peso', h`<input type="text" data-dlg="kg" value="${d.kg}" inputmode="decimal" placeholder="kg">`)}</div>
      ${hasKg ? h`<div class="notice">${icon('droplet', 18)}<span>Com esse peso, sua meta de água sugerida será <b>${estimateWaterGoal({ weightKg: num(d.kg), age: Math.round(num(d.age)) || null }).ml.toLocaleString('pt-BR')} ml</b> por dia.</span></div>` : ''}`;
    foot = h`<button class="btn back" data-action="ob-back">Voltar</button><button class="btn primary" data-action="ob-next">Continuar</button>`;
  } else {
    body = h`${dots}<div class="wiz-h"><h2 id="dt">O que você quer acompanhar<i>.</i></h2><p>Ative só o que fizer sentido. Dá para mudar depois.</p></div>
      <div style="display:flex;flex-direction:column;gap:10px">${OB_AREAS.map(([a, ic]) => h`<button type="button" class="opt" aria-pressed="${!!d.areas[a]}" data-action="ob-area" data-v="${a}"><span class="mk" data-area="${a}">${icon(ic, 22)}</span><span class="tx"><b>${AREAS[a][0]}</b><span>${AREAS[a][1]}</span></span><span class="tick">${icon('check', 15)}</span></button>`)}</div>`;
    foot = h`<button class="btn back" data-action="ob-back">Voltar</button><button class="btn primary" data-action="ob-finish">Começar</button>`;
  }
  return dlgWrap(body, foot);
}
function dlgExport() {
  if (Object.keys(ui.integrityIssues).length) {
    return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Backup indisponível<i>.</i></h2>${closeBtn}</div><p class="notice warn" role="alert">Há fatias locais inválidas. Baixe uma cópia bruta ou importe um backup confiável antes de criar um backup normalizado.</p>`,
      h`<button class="btn" data-action="recovery-export">Baixar cópia de recuperação</button><button class="btn back" data-action="dlg-close">Fechar</button>`);
  }
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">${ui.dlg.d.kind === 'csv' ? 'Seus lançamentos' : 'Seu backup'}<i>.</i></h2>${closeBtn}</div>
    <p class="small muted">O download direto não está disponível aqui. Copie o texto e salve em um arquivo <b>${ui.dlg.d.kind === 'csv' ? '.csv' : '.json'}</b>${ui.dlg.d.kind === 'csv' ? '.' : '; depois dá para importá-lo.'}</p>
    <textarea id="exp" readonly rows="8" style="font-family:ui-monospace,monospace;font-size:.75rem">${ui.dlg.d.json}</textarea>`,
    h`<button class="btn back" data-action="dlg-close">Fechar</button><button class="btn primary" data-action="copy-export">Copiar</button>`);
}
function dlgImport() {
  const p = ui.dlg.d.parsed;
  return dlgWrap(h`<h2 id="dt">Importar este backup?</h2>
    <p>Prévia do conteúdo validado deste arquivo:</p>
    <ul class="backup-preview">
      <li><span>Tarefas</span><b>${p.tasks.length}</b></li>
      <li><span>Matérias e sessões de estudo</span><b>${p.subjects.length} · ${p.sessions.length}</b></li>
      <li><span>Hábitos e contas financeiras</span><b>${p.habits.length} · ${p.finance.accounts.length}</b></li>
      <li><span>Lançamentos financeiros</span><b>${p.finance.tx.length}</b></li>
      <li><span>Registros de hidratação e dias de ciclo</span><b>${p.water.length} · ${Object.keys(p.cycleLog).length}</b></li>
    </ul>
    <div class="notice warn" role="alert">${icon('alert', 18)}<span>Ao confirmar, todos os dados atuais deste navegador serão substituídos pelo conteúdo do backup. Para manter os dados atuais, exporte um backup antes.</span></div>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary" data-action="import-apply">Substituir meus dados</button>`);
}
function listArr(g) { return S.settings.cats[g]; }
function addItem(g, name) {
  const arr = listArr(g), ex = arr.find((x) => norm(x.name) === norm(name)); if (ex) return ex.name;
  arr.push({ name, color: LIST_COLORS[arr.length % LIST_COLORS.length], icon: 'tag' }); return name;
}
function resolveNew(g, d, key) {
  if (d[key] !== '__new') return true;
  const n = String(d.newName || '').trim().slice(0, 30);
  if (!n) { toast('Dê um nome para a nova opção.'); return false; }
  d[key] = addItem(g, n); d.newName = ''; commit('settings'); return true;
}
const DLG = { taskplan: dlgTaskPlan, task: dlgTask, 'cycle-log': dlgCycleLog, session: dlgSession, 'habit-edit': dlgHabitEdit, search: dlgSearch, 'quick-create': dlgQuickCreate, 'account-replace': dlgAccountReplace, 'action-confirm': dlgActionConfirm, wipe: dlgWipe, 'wipe-complete': dlgWipeComplete, intro: dlgIntro, onboard: dlgOnboard, export: dlgExport, import: dlgImport };
DLG.discard = () => dlgWrap(h`<div class="head"><div><h2 id="dt">Descartar alterações?<i>.</i></h2><p class="small muted">Há alterações que ainda não foram salvas. Se sair agora, elas serão perdidas.</p></div></div>`,
  h`<button type="button" class="btn" data-action="dlg-keep">Continuar editando</button><button type="button" class="btn danger" data-action="dlg-discard">Descartar alterações</button>`);

function fitDlg() {
  const el = $('#dlg'), v = window.visualViewport; if (!el || !v) return;
  Object.assign(el.style, { inset: 'auto', left: v.offsetLeft + 'px', top: v.offsetTop + 'px', width: v.width + 'px', height: v.height + 'px' });
}
if (window.visualViewport) { visualViewport.addEventListener('resize', fitDlg); visualViewport.addEventListener('scroll', fitDlg); }
window.addEventListener('resize', fitDlg);
function renderDialog() {
  let el = $('#dlg');
  if (ui.dlg && ui.dlg.type === 'onboard' && S.settings.onboardingComplete) ui.dlg = null;
  if (ui.dlg && ui.dlg.type === 'intro' && S.settings.introSeen) ui.dlg = null;
  if (!ui.dlg) { if (el) { el.remove(); document.documentElement.style.overflow = ''; $('#app').inert = false; const lf = ui.lastFocus; ui.lastFocus = null; if (lf && lf.isConnected) lf.focus(); } return; }
  const isIntro = ui.dlg.type === 'intro', isCycleLog = ui.dlg.type === 'cycle-log';
  const opening = !el, af = !opening && document.activeElement && document.activeElement.closest('#dlg') ? document.activeElement : null;
  const afSel = af ? { id: af.id, data: af.dataset.dlg, action: af.dataset.action, v: af.dataset.v, c: af.dataset.c } : null;
  const prevScroll = !opening ? (el.querySelector('.dlg-body') || {}).scrollTop : 0;
  if (opening) { ui.lastFocus = document.activeElement; el = document.createElement('div'); el.id = 'dlg'; el.className = 'dlg-back'; document.body.appendChild(el); document.documentElement.style.overflow = 'hidden'; }
  el.classList.toggle('is-intro', isIntro);
  fitDlg();
  el.innerHTML = `<div class="dlg${isIntro ? ' intro-dialog' : ''}${isCycleLog ? ' cycle-log-dialog' : ''}" role="dialog" aria-modal="true" aria-labelledby="dt">${DLG[ui.dlg.type]().s}</div>`;
  $('#app').inert = true;
  const body = el.querySelector('.dlg-body'); if (body && prevScroll) body.scrollTop = prevScroll;
  applyTheme(ui.dlg.type === 'onboard' ? ui.dlg.d.theme : undefined);
  let target = null;
  if (afSel) target = (afSel.id && document.getElementById(afSel.id)) || (afSel.data && el.querySelector(`[data-dlg="${afSel.data}"]`)) || (afSel.action && el.querySelector(`[data-action="${afSel.action}"]${afSel.v ? `[data-v="${afSel.v}"]` : ''}${afSel.c ? `[data-c="${afSel.c}"]` : ''}`));
  if (!target) target = (afSel && afSel.action && el.querySelector(`[data-action="${afSel.action}"]${afSel.v ? `[data-v="${afSel.v}"]` : ''}${afSel.c ? `[data-c="${afSel.c}"]` : ''}`)) || el.querySelector('#f0') || el.querySelector('input,textarea,select,button');
  if (target) target.focus({ preventScroll: true });
}

/* ========== Ações, formulários, importação/exportação e arranque ========== */
const findTask = (id) => S.tasks.find((t) => t.id === id);
const mkTask = (o) => ({ id: newId(), title: '', done: false, tag: 'Pessoal', dueDate: null, priority: 'normal', createdAt: Date.now(), ...o });
const taskDraft = (due = '') => ({ create: true, title: '', due, time: '', repeat: 'none', remind: '', priority: 'normal', tags: [], notes: '', subs: [] });
const openTaskDialog = (due = '') => dlgOpen('task', taskDraft(due));
const toast = setToast;

/* ---- Exemplos ---- */
function loadSample() {
  // Exemplos são uma demonstração única: recarregá-los atualiza o conjunto, nunca duplica dados.
  if (S.settings.prefs.sample) removeSampleData();
  const t = today(), sm = { sample: true };
  const sub = [{ id: newId(), name: 'Biologia', ...sm }, { id: newId(), name: 'Matemática', ...sm }];
  S.subjects.push(...sub);
  S.tasks.push(
    mkTask({ title: 'Revisar capítulo 3 de Biologia', dueDate: t, priority: 'high', ...sm }),
    mkTask({ title: 'Lista de exercícios de Matemática', dueDate: addDays(t, 2), ...sm }),
    mkTask({ title: 'Marcar consulta de rotina', dueDate: addDays(t, -1), ...sm }),
    mkTask({ title: 'Comprar um caderno novo', ...sm }),
    mkTask({ title: 'Arrumar a mesa de estudos', done: true, doneAt: new Date().toISOString(), dueDate: t, priority: 'low', ...sm }));
  for (let i = 1; i <= 5; i++) S.sessions.push({ id: newId(), subjectId: sub[i % 2].id, subjectName: sub[i % 2].name, durationSeconds: (25 + i * 9) * 60, completedAt: new Date(pk(addDays(t, -i)).getTime() + 15 * 36e5).toISOString(), ...sm });
  for (let i = 0; i < 4; i++) S.water.push({ id: newId(), ml: [300, 500, 200, 300][i], at: new Date(Date.now() - i * 36e5).toISOString(), ...sm });
  const acc = { id: newId(), name: 'Conta principal', type: 'checking', initialCents: 150000, ...sm }, cash = { id: newId(), name: 'Carteira', type: 'cash', initialCents: 12000, ...sm }, card = { id: newId(), name: 'Cartão', type: 'credit', initialCents: 0, limitCents: 300000, closingDay: 20, dueDay: 28, ...sm };
  S.finance.accounts.push(acc, cash, card);
  const mo = (n, day) => { const ym = shiftMonth(t.slice(0, 7), n); return `${ym}-${pad(day)}`; }, tt = (type, accountId, cents, category, desc, date, paid = true) => ({ id: newId(), type, accountId, cents, category, desc, date, paid, createdAt: Date.now(), ...sm });
  S.finance.tx.push(
    tt('in', acc.id, 320000, 'Salário', 'Salário', mo(0, 5)), tt('out', acc.id, 95000, 'Moradia', 'Aluguel', mo(0, 8)), tt('out', acc.id, 28990, 'Assinaturas', 'Internet', mo(0, 12)),
    tt('out', card.id, 32050, 'Alimentação', 'Mercado', addDays(t, -1)), tt('out', card.id, 8900, 'Lazer', 'Cinema', addDays(t, -3)), tt('out', cash.id, 2500, 'Transporte', 'Ônibus', addDays(t, -2)),
    tt('out', acc.id, 18000, 'Saúde', 'Farmácia', addDays(t, 3), false), tt('in', acc.id, 45000, 'Renda extra', 'Freelance', addDays(t, 6), false),
    tt('in', acc.id, 320000, 'Salário', 'Salário', mo(-1, 5)), tt('out', acc.id, 95000, 'Moradia', 'Aluguel', mo(-1, 8)), tt('out', card.id, 61000, 'Compras', 'Roupas', mo(-1, 14)), tt('out', acc.id, 54000, 'Alimentação', 'Mercado do mês', mo(-1, 20)),
    tt('in', acc.id, 320000, 'Salário', 'Salário', mo(-2, 5)), tt('out', acc.id, 95000, 'Moradia', 'Aluguel', mo(-2, 8)), tt('out', acc.id, 47000, 'Alimentação', 'Mercado do mês', mo(-2, 21)));
  S.finance.budgets = { ...S.finance.budgets, 'Alimentação': { cents: 80000, sample: true }, 'Lazer': { cents: 30000, sample: true } };
  S.finance.goals.push({ id: newId(), name: 'Viagem de férias', targetCents: 400000, savedCents: 120000, deadline: addDays(t, 150), ...sm });
  [-57, -29, -1].forEach((off, i) => { const st0 = addDays(t, off); for (let d = 0; d < (i < 2 ? 5 : 1); d++) { const k = addDays(st0, d); if (k > t) break; S.cycleLog[k] = { flow: d === 0 ? 'medium' : d < 3 ? 'heavy' : 'light', pain: d < 2 ? ['cramp'] : [], mood: d === 0 ? ['sensitive'] : [], energy: d < 2 ? 'low' : '', sample: true }; } });
  Object.assign(S.settings.areas, { studies: true, water: true, finances: true, cycle: true });
  S.settings.prefs.sample = true;
  S.settings.areas.cycle = true;
  commit(...SLICES);
}
const keepNonSample = (a) => a.filter((x) => !x.sample);
function removeSampleData() {
  S.tasks = keepNonSample(S.tasks); S.subjects = keepNonSample(S.subjects); S.sessions = keepNonSample(S.sessions); S.water = keepNonSample(S.water);
  S.gym = { templates: keepNonSample(S.gym.templates), logs: keepNonSample(S.gym.logs) };
  const accs = keepNonSample(S.finance.accounts);
  S.finance = { accounts: accs, tx: S.finance.tx.filter((x) => !x.sample && accs.some((a) => a.id === x.accountId)), budgets: Object.fromEntries(Object.entries(S.finance.budgets || {}).filter(([, b]) => !b.sample)), goals: keepNonSample(S.finance.goals || []), recurring: (S.finance.recurring || []).filter((r) => accs.some((a) => a.id === r.accountId)) };
  S.cycle = keepNonSample(S.cycle); S.cycleLog = Object.fromEntries(Object.entries(S.cycleLog).filter(([, l]) => !l.sample)); S.weight = keepNonSample(S.weight);
  if (!S.subjects.some((s) => s.id === S.timer.subjectId)) S.timer = timerReset();
  S.settings.prefs.sample = false;
}
function clearSample() {
  removeSampleData();
  commit(...SLICES); toast('Exemplos removidos.');
}

/* ---- Backup ---- */
function buildBackup() {
  const s = S.settings;
  return JSON.stringify({ app: 'aurora', version: 2, exportedAt: new Date().toISOString(), data: {
    profile: { name: s.profile.name.slice(0, 50) },
    tasks: S.tasks.map((t) => ({ id: t.id, title: t.title, done: t.done, tag: t.tag, dueDate: t.dueDate, priority: t.priority, groupId: t.groupId, groupTitle: t.groupTitle, doneAt: t.doneAt, createdAt: t.createdAt, repeat: t.repeat, time: t.time, remind: t.remind, subtasks: t.subtasks, tags: t.tags, notes: t.notes, order: t.order })),
    subjects: S.subjects.map((x) => ({ id: x.id, name: x.name, archived: !!x.archived })),
    studySessions: S.sessions.map((x) => ({ id: x.id, subjectId: x.subjectId, subjectName: x.subjectName, durationSeconds: x.durationSeconds, completedAt: x.completedAt })),
    studyTimer: S.timer, areas: s.areas, theme: s.theme === 'custom' ? 'rose' : s.theme, weightTracking: s.weightTracking, accountTypes: s.accountTypes, onboardingComplete: s.onboardingComplete, introSeen: s.introSeen },
    extras: { themeFull: s.theme, look: s.look, lists: s.lists, cats: s.cats, water: S.water, gym: S.gym, finance: S.finance, cycle: S.cycle, cycleLog: S.cycleLog, weight: S.weight, habits: S.habits, pomodoroTimer: S.pomodoro, prefs: s.prefs, about: { sex: s.profile.sex, age: s.profile.age, weightKg: s.profile.weightKg, heightCm: s.profile.heightCm } } }, null, 2);
}
async function doExport() {
  if (Object.keys(ui.integrityIssues).length) {
    toast('O backup normal não foi criado para evitar omitir dados locais inválidos. Baixe a cópia de recuperação ou importe um backup confiável.');
    return;
  }
  const json = buildBackup(), name = `aurora-backup-${today()}.json`;
  downloadFile(name, json, 'application/json;charset=utf-8');
  S.settings.prefs.lastBackup = new Date().toISOString(); commit('settings'); toast('Backup baixado.');
}
function downloadFile(name, contents, type) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement('a');
  link.href = url; link.download = name; link.hidden = true;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportRecoveryData() {
  const rawStorage = {};
  for (const slice of Object.keys(ui.integrityIssues)) {
    try {
      const value = window.localStorage.getItem(Persist.lsKey(slice));
      if (value === null) throw new Error(`A chave local de ${slice} não foi encontrada.`);
      rawStorage[slice] = value;
    } catch (error) {
      console.error(`Aurora: não foi possível ler a cópia bruta de ${slice}.`, error);
      toast(`Não foi possível baixar a cópia de recuperação de ${slice}.`);
      return;
    }
  }
  if (!Object.keys(rawStorage).length) {
    toast('Não há dados locais bloqueados para exportar.');
    return;
  }
  const recovery = JSON.stringify({
    app: 'aurora-recovery',
    version: 1,
    exportedAt: new Date().toISOString(),
    rawStorage,
  }, null, 2);
  downloadFile(`aurora-recovery-${today()}.json`, recovery, 'application/json;charset=utf-8');
  toast('Cópia bruta de recuperação baixada. Ela não altera nem substitui os dados atuais.');
}
const arr = (v) => Array.isArray(v) ? v : [];
function backupRecords(value, validator, label) {
  if (value == null) return [];
  const result = filterValidRecords(value, validator);
  if (result.rejectedCount) {
    throw new Error(`O backup contém ${result.rejectedCount} registro(s) inválido(s) em ${label}; nada foi importado.`);
  }
  return result.records;
}
function validatedBackupSlice(key, value) {
  const result = normalizeSlice(key, value);
  if (result.invalidCount) {
    throw new Error(`O backup contém dados inválidos em ${key}; nada foi importado.`);
  }
  return result.value;
}
function parseBackup(text) {
  if (text.length > 5 * 1024 * 1024) throw new Error('O arquivo excede o limite de 5 MB.');
  let j; try { j = JSON.parse(text); } catch (e) { throw new Error('O arquivo não é um JSON válido.'); }
  if (!isPlainObject(j) || j.app !== 'aurora' || ![1, 2].includes(j.version) || !isPlainObject(j.data)
    || (j.extras !== undefined && !isPlainObject(j.extras))) throw new Error('Este arquivo não é um backup compatível do Aurora.');
  const d = j.data, ex = j.extras || {};
  if (d.introSeen !== undefined && typeof d.introSeen !== 'boolean') throw new Error('O indicador da introdução no backup está inválido.');
  if (d.profile !== undefined && (!isPlainObject(d.profile)
    || (d.profile.name !== undefined && !isText(d.profile.name)))) throw new Error('O perfil do backup está inválido.');
  const sourceTasks = backupRecords(d.tasks, (task) => isPlainObject(task) && isText(task.title)
    && isValidTask({ ...task, id: isNonEmptyText(task.id) ? task.id : 'backup-task' }), 'tarefas');
  const sourceSubjects = backupRecords(d.subjects, (subject) => isPlainObject(subject) && isText(subject.name), 'matérias');
  const sourceSessions = backupRecords(d.studySessions, (session) => isPlainObject(session)
    && isFiniteValue(session.durationSeconds) && session.durationSeconds >= 0
    && isIsoTimestamp(session.completedAt), 'sessões de estudo');
  const ids = new Set(), uniq = (x) => { if (typeof x.id !== 'string' || !x.id || ids.has(x.id)) x.id = newId(); ids.add(x.id); return x; };
  const tasks = sourceTasks.map((t) => uniq({ id: t.id, title: t.title.slice(0, 120), done: !!t.done, tag: typeof t.tag === 'string' ? t.tag : 'Pessoal', dueDate: isDay(t.dueDate) ? t.dueDate : null, priority: ['low', 'normal', 'high'].includes(t.priority) ? t.priority : 'normal', ...(t.groupId !== undefined ? { groupId: t.groupId } : {}), ...(t.groupTitle !== undefined ? { groupTitle: t.groupTitle } : {}), ...(t.doneAt !== undefined ? { doneAt: t.doneAt } : {}), createdAt: t.createdAt || Date.now(), ...(REPEATS[t.repeat] && t.repeat !== 'none' ? { repeat: t.repeat } : {}), ...(isTime(t.time) ? { time: t.time } : {}), ...(Number.isFinite(Number(t.remind)) && t.remind !== null && isTime(t.time) ? { remind: Number(t.remind) } : {}), ...(Array.isArray(t.tags) && t.tags.length ? { tags: t.tags.slice(0, 12).map((g) => g.slice(0, 24)) } : {}), ...(typeof t.notes === 'string' && t.notes ? { notes: t.notes.slice(0, 2000) } : {}), ...(Number.isFinite(t.order) ? { order: t.order } : {}), ...(Array.isArray(t.subtasks) && t.subtasks.length ? { subtasks: t.subtasks.slice(0, 40).map((x) => ({ id: x.id || newId(), title: x.title.slice(0, 100), done: !!x.done })) } : {}) }));
  const subjects = sourceSubjects.map((x) => uniq({ id: x.id, name: x.name, archived: !!x.archived }));
  const sessions = sourceSessions.map((x) => uniq({ id: x.id, subjectId: String(x.subjectId || ''), subjectName: String(x.subjectName || 'Matéria'), durationSeconds: x.durationSeconds, completedAt: x.completedAt }));
  const t0 = d.studyTimer || {};
  if (d.studyTimer !== undefined && !isPlainObject(d.studyTimer)) throw new Error('O cronômetro do backup está inválido.');
  const onboardingComplete = typeof d.onboardingComplete === 'boolean' ? d.onboardingComplete : true;
  const settingsResult = normalizeSlice('settings', { profile: { name: String(d.profile?.name || '').slice(0, 50) }, areas: d.areas, theme: ex.themeFull !== undefined ? ex.themeFull : d.theme, look: ex.look, lists: ex.lists, cats: ex.cats, weightTracking: d.weightTracking, accountTypes: d.accountTypes, onboardingComplete, introSeen: typeof d.introSeen === 'boolean' ? d.introSeen : onboardingComplete, prefs: ex.prefs });
  if (settingsResult.invalidCount) throw new Error('As configurações do backup contêm dados inválidos; nada foi importado.');
  const settings = settingsResult.value;
  if (ex.about !== undefined && !isPlainObject(ex.about)) throw new Error('Os dados do perfil no backup estão inválidos.');
  if (ex.about && typeof ex.about === 'object') {
    const a = ex.about;
    if ((a.sex !== undefined && a.sex !== '' && !Object.hasOwn(SEX, a.sex))
      || (a.age !== undefined && a.age !== null && !(Number.isInteger(a.age) && a.age >= 5 && a.age <= 120))
      || (a.weightKg !== undefined && a.weightKg !== null && !(isFiniteValue(a.weightKg) && a.weightKg >= 20 && a.weightKg <= 400))
      || (a.heightCm !== undefined && a.heightCm !== null && !(Number.isInteger(a.heightCm) && a.heightCm >= 80 && a.heightCm <= 250))) throw new Error('Os dados do perfil no backup estão inválidos.');
    Object.assign(settings.profile, { sex: SEX[a.sex] ? a.sex : '', age: Number.isFinite(a.age) ? a.age : null, weightKg: Number.isFinite(a.weightKg) ? a.weightKg : null, heightCm: Number.isFinite(a.heightCm) ? a.heightCm : null });
  }
  settings.prefs.sample = false;
  const timer = validatedBackupSlice('timer', d.studyTimer || timerReset());
  const pomodoro = validatedBackupSlice('pomodoro', Object.hasOwn(ex, 'pomodoroTimer') ? ex.pomodoroTimer : standaloneTimerReset());
  const habits = backupRecords(ex.habits, isValidHabit, 'hábitos');
  return {
    tasks: validatedBackupSlice('tasks', tasks),
    subjects: validatedBackupSlice('subjects', subjects),
    sessions: validatedBackupSlice('sessions', sessions),
    timer,
    pomodoro,
    habits: validatedBackupSlice('habits', habits),
    settings,
    water: validatedBackupSlice('water', ex.water),
    gym: validatedBackupSlice('gym', ex.gym),
    finance: validatedBackupSlice('finance', ex.finance),
    cycle: validatedBackupSlice('cycle', ex.cycle),
    cycleLog: validatedBackupSlice('cycleLog', ex.cycleLog),
    weight: validatedBackupSlice('weight', ex.weight),
  };
}
function importFile(file) {
  const err = (m) => { const e = $('#imperr'); if (e) e.textContent = m; else toast(m); };
  if (!file) return;
  const fr = new FileReader();
  fr.onerror = () => err('Não consegui ler o arquivo.');
  fr.onload = () => { try { const parsed = parseBackup(String(fr.result)); ui.dlg = null; dlgOpen('import', { parsed }); } catch (e) { err(e.message); } };
  fr.readAsText(file);
}

/* ---- Ações por clique ---- */
const ACTIONS = {
  'nav-more-toggle': () => { ui.navigationOpen = !ui.navigationOpen; render(); },
  'discard-settings': () => {
    ui.settingsDraft = null;
    ui.settingsDraftBase = null;
    render();
    toast('Alterações descartadas.');
  },
  'focus-quick-task': () => openTaskDialog(today()),
  'focus-task-title': () => openTaskDialog(),
  'home-quick-focus': () => {
    const input = $('#home-quick-title-input');
    if (!input) return;
    input.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => input.focus(), 250);
  },
  'task-new': (el) => openTaskDialog(isDay(el.dataset.due) ? el.dataset.due : ''),
  'toggle': (el) => { const t = findTask(el.dataset.id); if (!t) return; t.done = !t.done; t.doneAt = t.done ? new Date().toISOString() : undefined;
    if (t.done && t.repeat && t.repeat !== 'none' && t.dueDate) {
      let nd = nextDue(t.dueDate, t.repeat), n = 0; while (nd < today() && n++ < 800) nd = nextDue(nd, t.repeat);
      const nx = { ...t, id: newId(), done: false, doneAt: undefined, dueDate: nd, createdAt: Date.now(), subtasks: (t.subtasks || []).map((x) => ({ ...x, done: false })) }; delete nx.sample; S.tasks.push(nx); commit('tasks');
      toast(`Concluída. Próxima: ${shortDate(nd)}.`, () => { t.done = false; t.doneAt = undefined; S.tasks = S.tasks.filter((x) => x.id !== nx.id); commit('tasks'); }); return;
    }
    commit('tasks'); if (t.done) completionFeedback(`.task[data-k="${t.id}"]`); },
  'tg-del': (el) => { ui.dlg.d.tags.splice(Number(el.dataset.i), 1); render(); },
  'tg-pick': (el) => { const a = ui.dlg.d.tags = ui.dlg.d.tags || []; if (!a.includes(el.dataset.v)) a.push(el.dataset.v); render(); },
  'mv-up': (el) => moveTask(el.dataset.id, -1),
  'mv-down': (el) => moveTask(el.dataset.id, 1),
  'st-toggle': (el) => { const x = (ui.dlg.d.subs || [])[Number(el.dataset.i)]; if (x) { x.done = !x.done; render(); } },
  'st-del': (el) => { const a = ui.dlg.d.subs || []; a.splice(Number(el.dataset.i), 1); render(); },
  'rem-done': (el) => { delete ui.alerts[el.dataset.k]; ACTIONS['toggle']({ dataset: { id: el.dataset.id } }); },
  'habit-reminder-done': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    delete ui.alerts[el.dataset.k];
    if (!habit || (habit.status || 'active') !== 'active' || !habit.days.includes(pk(today()).getDay())) return render();
    if (habit.tracking === 'water') {
      ui.notificationsOpen = false;
      return nav('agua');
    }
    const day = today();
    if (!habit.completions.includes(day)) habit.completions = [...habit.completions, day];
    ui.notificationsOpen = false;
    nav('habitos');
    commit('habits');
  },
  'rem-snooze': (el) => { const a = ui.alerts[el.dataset.k]; if (a) { ui.snooze[el.dataset.k] = Date.now() + 10 * 60000; delete ui.alerts[el.dataset.k]; delete ui.fired[el.dataset.k]; render(); } },
  'rem-dismiss': (el) => { delete ui.alerts[el.dataset.k]; render(); },
  'toggle-notifications': (el) => { ui.notificationsOpen = !ui.notificationsOpen; render(); const trigger = document.getElementById(el.id); if (trigger) trigger.focus(); },
  'close-notifications': () => closeNotifications(),
  'accessibility-toggle': () => { ui.accessibilityOpen = !ui.accessibilityOpen; render(); $('#accessibility-trigger')?.focus(); },
  'accessibility-close': () => closeAccessibility(),
  'accessibility-font': (el) => {
    const fonts = ['s', 'm', 'l'];
    const current = fonts.indexOf(settingsView().look.font);
    const next = Math.max(0, Math.min(fonts.length - 1, current + Number(el.dataset.step)));
    const focusId = fonts[next] === 's' ? 'accessibility-font-up'
      : fonts[next] === 'l' ? 'accessibility-font-down' : el.id;
    updateAccessibilityLook({ font: fonts[next] }, focusId);
  },
  'accessibility-font-reset': () => updateAccessibilityLook({ font: 'm' }, 'accessibility-font-up'),
  'accessibility-dark': (el) => {
    const look = settingsView().look;
    const isDark = look.mode === 'dark' || (look.mode === 'auto' && systemThemeQuery?.matches);
    updateAccessibilityLook({ mode: isDark ? 'light' : 'dark' }, el.id);
  },
  'accessibility-contrast': (el) => updateAccessibilityLook({ contrast: !settingsView().look.contrast }, el.id),
  'accessibility-readable': (el) => updateAccessibilityLook({ readable: !settingsView().look.readable }, el.id),
  'accessibility-links': (el) => updateAccessibilityLook({ highlightLinks: !settingsView().look.highlightLinks }, el.id),
  'accessibility-spacing': (el) => updateAccessibilityLook({ density: settingsView().look.density === 'comfy' ? 'compact' : 'comfy' }, el.id),
  'accessibility-reset': () => { ui.accessibilityOpen = false; ACTIONS['appearance-reset'](); },
  'search-open': () => dlgOpen('search', { query: '' }),
  'quick-create-open': () => dlgOpen('quick-create'),
  'quick-create': (el) => {
    const kind = el.dataset.kind;
    ui.dlg = null;
    if (kind === 'task') return openTaskDialog(today());
    if (kind === 'expense') return S.finance.accounts.length ? newTxDlg('out') : dlgOpen('account', { name: '', bank: '', type: (S.settings.accountTypes[0] || 'checking'), balance: '', limit: '', closing: '', due: '' });
    if (kind === 'habit') return dlgOpen('habit-edit', { name: '', days: [0, 1, 2, 3, 4, 5, 6], remind: '' });
    if (kind === 'subject') { ui.openDetails.subj = true; nav('estudos'); return; }
    if (kind === 'cycle') { nav('ciclo'); requestAnimationFrame(() => ACTIONS['cyc-open']()); }
  },
  'account-refresh': () => refreshAccount(),
  'account-import-local': () => importLocalAccountState(false),
  'account-load-remote': () => loadAccountState(),
  'account-replace-open': () => dlgOpen('account-replace'),
  'account-replace-do': () => { ui.dlg = null; importLocalAccountState(true); },
  'account-sync': () => syncAccountState(),
  'account-calendar-sync': () => syncAccountCalendar(),
  'account-logout': async () => {
    if (ui.account.busy) return;
    ui.account.busy = true;
    try {
      await logoutAccount();
      clearTimeout(accountSyncTimer);
      accountSyncPending = false;
      ui.account = { status: 'signed-out', options: ui.account.options, user: null, remote: null, revision: 0, ready: false, busy: false, lockUi: false, error: '', calendar: null, lastSyncedAt: null };
      toast('Você saiu da conta. Os dados locais foram mantidos.');
    } catch (error) {
      accountFailure(error, 'não foi possível sair da conta');
    } finally {
      ui.account.busy = false;
      render();
    }
  },
  'search-result': (el) => {
    const query = ui.dlg?.d.query || '';
    ui.dlg = null;
    if (el.dataset.kind === 'task') {
      const task = findTask(el.dataset.id);
      if (!task) return toast('Esta tarefa não está mais disponível.');
      ui.focusActive = false;
      ui.planView = 'lista';
      ui.filters.f = 'todas';
      ui.filters.q = task.title || query;
      nav('planejar');
      return;
    }
    if (el.dataset.kind === 'habit') {
      if (!S.habits.some((habit) => habit.id === el.dataset.id)) return toast('Este hábito não está mais disponível.');
      nav('habitos');
      return;
    }
    if (el.dataset.kind === 'water') {
      if (!S.water.some((entry) => entry.id === el.dataset.id)) return toast('Este registro de hidratação não está mais disponível.');
      nav('agua');
      return;
    }
    if (el.dataset.kind === 'subject') {
      if (!S.subjects.some((subject) => subject.id === el.dataset.id)) return toast('Esta matéria não está mais disponível.');
      ui.openDetails.subj = true;
      nav('estudos');
      return;
    }
    if (el.dataset.kind === 'session') {
      if (!S.sessions.some((session) => session.id === el.dataset.id)) return toast('Esta sessão de estudos não está mais disponível.');
      nav('estudos');
      return;
    }
    if (el.dataset.kind === 'cycle') {
      if (!S.cycleLog[el.dataset.id]) return toast('Este registro do ciclo não está mais disponível.');
      ui.cycDay = el.dataset.id;
      ui.calMonth = el.dataset.id.slice(0, 7);
      nav('ciclo');
      return;
    }
    const transaction = S.finance.tx.find((item) => item.id === el.dataset.id);
    if (!transaction) return toast('Este lançamento não está mais disponível.');
    ui.finMonth = transaction.date.slice(0, 7);
    ui.finTab = 'lancamentos';
    ui.finFilter = 'todos';
    ui.finQ = transaction.desc || transaction.category || query;
    nav('financas');
  },
  'pomo-pause': (el) => {
    const alert = ui.alerts[el.dataset.k];
    if (!alert || alert.kind !== 'pomodoro') return;
    delete ui.alerts[el.dataset.k];
    togglePomodoroTimer(alert.timerSlice === 'pomodoro' ? 'pomodoro' : 'timer');
  },
  'plan-view': (el) => { if (['lista', 'calendario', 'semana', 'revisao'].includes(el.dataset.v)) ui.planView = el.dataset.v; render(); },
  'weekly-open-overdue': () => { ui.planView = 'lista'; ui.filters.f = 'atrasadas'; nav('planejar'); },
  'weekly-open-finances': () => { ui.finTab = 'resumo'; nav('financas'); },
  'weekly-open-studies': () => { ui.openDetails.man = true; nav('estudos'); },
  'weekly-open-habits': () => nav('habitos'),
  'intro-area': (el) => {
    const area = el.dataset.v;
    if (!Object.hasOwn(S.settings.areas, area) || area === 'gym') return;
    ui.dlg.d.areas[area] = !ui.dlg.d.areas[area];
    render();
  },
  'intro-skip': () => finishIntro(false),
  'intro-finish': () => finishIntro(true),
  'habit-suggestion-toggle': (el) => {
    const suggestions = remainingHabitSuggestions();
    const suggestion = suggestions.find((item) => item.id === el.dataset.id);
    if (!suggestion) return;
    const selected = habitSuggestionSelection(suggestions);
    if (selected.has(suggestion.id)) selected.delete(suggestion.id);
    else selected.add(suggestion.id);
    render();
  },
  'habit-suggestions-add': () => {
    const selected = habitSuggestionSelection(remainingHabitSuggestions());
    if (!selected.size) return toast('Selecione pelo menos uma sugestão.');
    const selectedIds = new Set(selected);
    const additions = createSuggestedHabits([...selectedIds], S.habits, newId);
    if (!additions.length) return toast('Os hábitos selecionados já estão na sua lista.');
    S.habits.push(...additions);
    const saved = saveSlices('habits');
    ui.habitSuggestions = saved
      ? new Set([...selectedIds].filter((id) => {
        const suggestion = SUGGESTED_HABITS.find((item) => item.id === id);
        return suggestion && !additions.some((habit) => norm(habit.name) === norm(suggestion.name));
      }))
      : selectedIds;
    render();
    if (saved) toast(`${additions.length} ${plural(additions.length, 'hábito adicionado', 'hábitos adicionados')}.`);
  },
  'tcal-month': (el) => { ui.taskCal = shiftMonth(ui.taskCal, Number(el.dataset.n)); render(); },
  'tcal-day': (el) => { ui.taskDay = el.dataset.d; render(); },
  'tweek-nav': (el) => { ui.taskWeek = addDays(ui.taskWeek, Number(el.dataset.n) * 7); render(); },
  'tweek-today': () => { ui.taskWeek = today(); render(); },
  'week-add': (el) => {
    if (!isDay(el.dataset.d)) return;
    openTaskDialog(el.dataset.d);
  },
  'habit-check': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    if (habit?.tracking === 'water') return nav('agua');
    if (!habit || (habit.status || 'active') !== 'active' || !habit.days.includes(pk(today()).getDay())) return;
    const day = today();
    const completing = !habit.completions.includes(day);
    habit.completions = habit.completions.includes(day)
      ? habit.completions.filter((completed) => completed !== day)
      : [...habit.completions, day];
    commit('habits');
    if (completing) completionFeedback(`[data-habit-id="${habit.id}"]`);
  },
  'habit-new': () => dlgOpen('habit-edit', { name: '', days: [0, 1, 2, 3, 4, 5, 6], remind: '' }),
  'habit-water-open': () => {
    ui.openDetails.water = true;
    if (ui.route !== 'habitos') return nav('habitos');
    render();
    requestAnimationFrame(() => {
      const target = $('#agua');
      if (target) { target.focus({ preventScroll: true }); target.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    });
  },
  'habit-delete': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    if (!habit) return;
    if (ui.confirmedAction !== 'habit-delete') return requestActionConfirmation('habit-delete', { id: habit.id }, 'Excluir hábito?', `O hábito "${habit.name}" e os dados de acompanhamento associados serão excluídos.`, 'Excluir hábito');
    const index = S.habits.findIndex((item) => item.id === habit.id);
    if (index < 0) return;
    const [removed] = S.habits.splice(index, 1);
    commit('habits');
    toast('Hábito excluído.', () => { S.habits.splice(index, 0, removed); commit('habits'); });
  },
  'habit-delete-dialog': () => {
    const id = ui.dlg?.d?.id;
    if (!id) return;
    if (ui.dlg.dirty) { askDiscardDialog(null, () => requestActionConfirmation('habit-delete', { id }, 'Excluir hábito?', `O hábito "${S.habits.find((item) => item.id === id)?.name || 'selecionado'}" e os dados de acompanhamento associados serão excluídos.`, 'Excluir hábito')); return; }
    requestActionConfirmation('habit-delete', { id }, 'Excluir hábito?', `O hábito "${S.habits.find((item) => item.id === id)?.name || 'selecionado'}" e os dados de acompanhamento associados serão excluídos.`, 'Excluir hábito');
  },
  'habit-edit-open': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    if (habit) dlgOpen('habit-edit', { id: habit.id, name: habit.name, days: [...habit.days], remind: habit.remind || '' });
  },
  'habit-toggle-pause': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    if (!habit || habit.status === 'archived') return;
    if (ui.dlg?.d?.id === habit.id && ui.dlg.dirty) { const id = habit.id; askDiscardDialog(null, () => ACTIONS['habit-toggle-pause']({ dataset: { id } })); return; }
    habit.status = (habit.status || 'active') === 'active' ? 'paused' : 'active';
    if (ui.dlg?.d?.id === habit.id) ui.dlg = null;
    commit('habits');
    toast(habit.status === 'paused' ? 'Hábito pausado.' : 'Hábito retomado.');
  },
  'habit-archive': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    if (!habit || habit.status === 'archived') return;
    if (ui.dlg?.d?.id === habit.id && ui.dlg.dirty) { const id = habit.id; askDiscardDialog(null, () => ACTIONS['habit-archive']({ dataset: { id } })); return; }
    const previousStatus = habit.status || 'active';
    habit.status = 'archived';
    if (ui.dlg?.d?.id === habit.id) ui.dlg = null;
    commit('habits');
    toast('Hábito arquivado. O histórico foi preservado.', () => {
      habit.status = previousStatus;
      commit('habits');
    });
  },
  'habit-restore': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    if (!habit || habit.status !== 'archived') return;
    if (ui.dlg?.d?.id === habit.id && ui.dlg.dirty) { const id = habit.id; askDiscardDialog(null, () => ACTIONS['habit-restore']({ dataset: { id } })); return; }
    habit.status = 'active';
    if (ui.dlg?.d?.id === habit.id) ui.dlg = null;
    commit('habits');
    toast('Hábito restaurado.');
  },
  'habit-month': (el) => {
    const next = shiftMonth(ui.habitMonth, Number(el.dataset.n));
    if (next > today().slice(0, 7)) return;
    ui.habitMonth = next;
    render();
  },
  'del-task': (el) => {
    const task = findTask(el.dataset.id);
    if (!task) return;
    if (ui.confirmedAction !== 'del-task') return requestActionConfirmation('del-task', { id: task.id }, 'Excluir tarefa?', `A tarefa "${task.title}" será excluída.`, 'Excluir tarefa');
    const i = S.tasks.findIndex((item) => item.id === task.id);
    if (i < 0) return;
    const [removed] = S.tasks.splice(i, 1);
    commit('tasks');
    toast('Tarefa excluída.', () => { S.tasks.splice(i, 0, removed); commit('tasks'); });
  },
  'edit-task': (el) => { const t = findTask(el.dataset.id); if (t) dlgOpen('task', { tags: [...(t.tags || [])], notes: t.notes || '', id: t.id, title: t.title, due: t.dueDate || '', time: t.time || '', repeat: t.repeat || 'none', remind: t.remind == null ? '' : String(t.remind), subs: (t.subtasks || []).map((x) => ({ ...x })), priority: t.priority }); },
  'del-plan': (el) => {
    const planTasks = S.tasks.filter((task) => task.groupId === el.dataset.id);
    if (!planTasks.length) return;
    const title = planTasks[0].groupTitle || planTasks[0].title;
    if (ui.confirmedAction !== 'del-plan') return requestActionConfirmation('del-plan', { id: el.dataset.id }, 'Excluir plano?', `O plano "${title}" e suas ${planTasks.length} ${plural(planTasks.length, 'tarefa associada', 'tarefas associadas')} serão excluídos.`, 'Excluir plano');
    const before = S.tasks.slice();
    S.tasks = S.tasks.filter((task) => task.groupId !== el.dataset.id);
    commit('tasks');
    toast(`Plano excluído (${planTasks.length} ${plural(planTasks.length, 'tarefa', 'tarefas')}).`, () => { S.tasks = before; commit('tasks'); });
  },
  'del-task-dlg': () => {
    const id = ui.dlg?.d?.id;
    const task = findTask(id);
    if (!task) return dlgClose();
    if (ui.dlg.dirty) { askDiscardDialog(null, () => requestActionConfirmation('del-task', { id }, 'Excluir tarefa?', `A tarefa "${task.title}" será excluída.`, 'Excluir tarefa')); return; }
    requestActionConfirmation('del-task', { id }, 'Excluir tarefa?', `A tarefa "${task.title}" será excluída.`, 'Excluir tarefa');
  },
  'set-filter': (el) => { ui.filters.f = el.dataset.f; render(); },
  'focus-go': () => { ui.focusActive = true; if (ui.route === 'planejar') { if (location.hash.slice(1) !== 'estudos') nav('estudos'); else render(); $('#tm')?.scrollIntoView({ block: 'start' }); } else nav('estudos'); },
  'studies-open-manual': () => { ui.openDetails.man = true; render(); requestAnimationFrame(() => document.querySelector('#d-man select')?.focus()); },
  'studies-open-subject': () => { ui.openDetails.subj = true; render(); requestAnimationFrame(() => document.querySelector('#sn')?.focus()); },
  'settings-section': (el) => {
    const tab = el.dataset.settingsTab;
    if (!SETTINGS_SECTIONS.some(([id]) => id === tab)) return;
    ui.settingsTab = tab;
    history.replaceState(null, '', `${location.pathname}${location.search}#config?section=${encodeURIComponent(tab)}`);
    render();
    if (window.matchMedia('(max-width: 760px)').matches) {
      const heading = $('.settings-content h2');
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
        heading.scrollIntoView({ block: 'start' });
      }
    } else {
      $(`[data-settings-tab="${tab}"]`)?.focus();
    }
  },
  'menu-move': (el) => {
    const direction = Number(el.dataset.direction);
    const id = el.dataset.menuId;
    if (![-1, 1].includes(direction) || !MENU_ITEMS.some((item) => item.id === id)) return;
    const current = settingsView().prefs.menuOrder;
    const order = moveMenuItem(current, id, direction, HIDDEN_MENU_IDS);
    if (order.every((item, index) => item === current[index])) return;
    updateSettingsDraft((settings) => { settings.prefs.menuOrder = order; });
    const focusDirection = direction < 0 ? 'down' : 'up';
    document.getElementById(`menu-move-${focusDirection}-${id}`)?.focus();
  },
  'menu-reset': () => {
    const defaults = defaultMenuPreferences();
    const currentSettings = settingsView();
    const current = {
      menuOrder: [...currentSettings.prefs.menuOrder],
      visibleMenuItems: [...currentSettings.prefs.visibleMenuItems],
    };
    if (isDefaultMenuPreferences(current)) return;
    if (ui.confirmedAction !== 'menu-reset') return requestActionConfirmation(
      'menu-reset',
      {},
      'Restaurar menus padrão?',
      'A ordem personalizada será substituída pela ordem inicial e todos os menus opcionais voltarão a ficar visíveis. A ativação das áreas e seus dados não serão alterados.',
      'Restaurar menus',
    );
    updateSettingsDraft((settings) => Object.assign(settings.prefs, defaults));
    document.querySelector('[data-settings-tab="areas-navigation"]')?.focus();
    toast('Padrão dos menus selecionado. Salve para aplicar permanentemente.');
  },
  'home-block-move': (el) => {
    const id = el.dataset.homeBlock, direction = Number(el.dataset.direction);
    if (!HOME_BLOCK_IDS.includes(id) || ![-1, 1].includes(direction)) return;
    const current = settingsView().prefs.homeLayout.order;
    const index = current.indexOf(id), target = index + direction;
    if (index < 0 || target < 0 || target >= current.length) return;
    const order = [...current]; [order[index], order[target]] = [order[target], order[index]];
    updateSettingsDraft((settings) => { settings.prefs.homeLayout.order = order; });
  },
  'retry-studies-template': () => { requestStudiesTemplate(); render(); },
  'retry-water-template': () => { requestWaterTemplate(); render(); },
  'set-free-pomodoro-preset': (el) => {
    const preset = el.dataset.preset, timer = S.pomodoro;
    if (!['classic', 'custom'].includes(preset)) return;
    if (timer.startedAt !== null || timer.elapsedSeconds > 0 || timer.completedPomodoros > 0 || phaseElapsedSeconds(timer) > 0) {
      return toast('Conclua ou descarte o Pomodoro atual para trocar o bloco.');
    }
    updateSettingsDraft((settings) => { settings.prefs.pomodoro.preset = preset; });
  },
  'toggle-free-timer': () => togglePomodoroTimer('pomodoro'),
  'skip-free-break': () => skipPomodoroBreak('pomodoro'),
  'finish-free-timer': () => finishPomodoro('pomodoro'),
  'discard-free-timer': () => discardPomodoro('pomodoro'),
  'plan-home': () => { if (!ui.focusActive) return; ui.focusActive = false; if (ui.route === 'planejar') { if (location.hash.slice(1) === 'estudos') nav('planejar'); else render(); } },
  'open-profile-setup': () => openProfileSetup(),
  'explore-dismiss': () => {
    S.settings.introSeen = true;
    ui.exploreNoticeDismissed = true;
    commit('settings');
  },
  'filter-inbox': () => { ui.filters.f = 'caixa'; },
  'plan-open': () => dlgOpen('taskplan', { step: 0, goal: '', steps: '', start: '', spread: false, priority: 'normal', error: '', confirm: false }),
  'enable-area': (el) => { S.settings.areas[el.dataset.area] = true; commit('settings'); },
  'clear-sample': () => {
    if (ui.confirmedAction !== 'clear-sample') return requestActionConfirmation('clear-sample', {}, 'Remover dados de exemplo?', 'Somente os registros identificados como exemplos serão removidos. Seus dados pessoais serão mantidos.', 'Remover exemplos');
    clearSample();
  },
  'load-sample': () => { loadSample(); toast('Dados de exemplo adicionados.'); },
  'undo': () => { const u = ui.toast && ui.toast.undo; ui.toast = null; if (u) u(); renderToast(); },
  'action-confirm-cancel': () => dlgClose(),
  'action-confirm-accept': () => {
    const d = ui.dlg?.type === 'action-confirm' ? ui.dlg.d : null;
    if (!d || !CONFIRMABLE_ACTIONS.has(d.action) || !ACTIONS[d.action]) {
      console.error('Aurora: confirmação de ação inválida.');
      ui.confirmPrevious = null;
      ui.dlg = null;
      render();
      toast('Não foi possível concluir esta ação.');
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
  'skip': (el, e) => { e.preventDefault(); const m = $('#main'); if (m) { m.focus(); m.scrollIntoView(); } },
  'plan-keep': () => { ui.dlg.d.confirm = false; render(); },
  'plan-discard': () => { ui.dlg = null; render(); },
  'plan-back': () => { ui.dlg.d.step--; ui.dlg.d.error = ''; render(); },
  'plan-next': () => { const d = ui.dlg.d; if (d.step === 0 && !d.goal.trim()) { d.error = 'Escreva o objetivo para continuar.'; render(); return; } d.error = ''; d.step++; render(); },
  'plan-create': () => {
    const d = ui.dlg.d, titles = planTitles(d), gid = newId(), now = Date.now();
    titles.forEach((title, i) => S.tasks.push(mkTask({ title, priority: d.priority, dueDate: d.start ? (d.spread ? addDays(d.start, i) : d.start) : null, groupId: gid, groupTitle: d.goal.trim().slice(0, 60), createdAt: now + i })));
    ui.dlg = null; commit('tasks'); toast(`${titles.length} ${plural(titles.length, 'tarefa adicionada', 'tarefas adicionadas')}.`);
  },
  'toggle-timer': () => togglePomodoroTimer('timer'),
  'skip-break': () => skipPomodoroBreak('timer'),
  'finish-timer': () => finishPomodoro('timer'),
  'discard-timer': () => discardPomodoro('timer'),
  'arch-subject': (el) => { const s = S.subjects.find((x) => x.id === el.dataset.id); if (!s) return; if (!s.archived && S.timer.startedAt !== null && S.timer.subjectId === s.id) return toast('Pause ou conclua a sessão antes de arquivar.'); s.archived = !s.archived; if (s.archived && S.timer.subjectId === s.id) S.timer.subjectId = ''; commit('subjects', 'timer'); },
  'del-subject': (el) => {
    const subject = S.subjects.find((item) => item.id === el.dataset.id);
    if (!subject) return;
    if (S.timer.startedAt !== null && S.timer.subjectId === subject.id) return toast('Pause ou conclua a sessão antes de remover.');
    if (ui.confirmedAction !== 'del-subject') return requestActionConfirmation('del-subject', { id: subject.id }, 'Remover matéria?', `A matéria "${subject.name}" será removida. O histórico de sessões será mantido.`, 'Remover matéria');
    const i = S.subjects.findIndex((item) => item.id === subject.id);
    if (i < 0) return;
    const [removed] = S.subjects.splice(i, 1), prevT = S.timer;
    if (S.timer.subjectId === removed.id) S.timer = { ...S.timer, subjectId: '' };
    commit('subjects', 'timer');
    toast('Matéria removida. O histórico foi mantido.', () => { S.subjects.splice(i, 0, removed); S.timer = prevT; commit('subjects', 'timer'); });
  },
  'edit-session': (el) => { const s = S.sessions.find((x) => x.id === el.dataset.id); if (s) dlgOpen('session', { id: s.id, min: Math.max(1, Math.round(s.durationSeconds / 60)), date: isoDay(s.completedAt) }); },
  'del-session': (el) => {
    const session = S.sessions.find((item) => item.id === el.dataset.id);
    if (!session) return;
    if (ui.confirmedAction !== 'del-session') return requestActionConfirmation('del-session', { id: session.id }, 'Excluir sessão?', `A sessão de "${session.subjectName}" será excluída.`, 'Excluir sessão');
    const i = S.sessions.findIndex((item) => item.id === session.id);
    if (i < 0) return;
    const [removed] = S.sessions.splice(i, 1);
    commit('sessions');
    toast('Sessão excluída.', () => { S.sessions.splice(i, 0, removed); commit('sessions'); });
  },
  'add-water': (el) => { S.water.push({ id: newId(), ml: Number(el.dataset.ml), at: new Date().toISOString() }); commit('water'); completionFeedback('.habit-overview-water, .habit-water-record'); },
  'del-water': (el) => {
    const entry = S.water.find((item) => item.id === el.dataset.id);
    if (!entry) return;
    if (ui.confirmedAction !== 'del-water') return requestActionConfirmation('del-water', { id: entry.id }, 'Remover registro de água?', `O registro de ${entry.ml} ml será removido.`, 'Remover registro');
    const i = S.water.findIndex((item) => item.id === entry.id);
    if (i < 0) return;
    const [removed] = S.water.splice(i, 1);
    commit('water');
    toast('Registro removido.', () => { S.water.splice(i, 0, removed); commit('water'); });
  },
  'cal-month': (el) => { ui.calMonth = shiftMonth(ui.calMonth, Number(el.dataset.n)); render(); },
  'cyc-day': (el) => { ui.cycDay = el.dataset.d; ui.calMonth = el.dataset.d.slice(0, 7); render(); },
  'cyc-open': () => {
    const day = ui.cycDay && ui.cycDay <= today() ? ui.cycDay : today();
    dlgOpen('cycle-log', { day, log: cycleLogDraft(dayLog(day)) });
  },
  'cyc-opt': (el) => {
    if (ui.dlg?.type !== 'cycle-log') return;
    const c = CYC.find((x) => x.id === el.dataset.c), v = el.dataset.v, l = ui.dlg.d.log;
    if (!c || !c.opts.some(([value]) => value === v)) return;
    if (c.single) l[c.id] = l[c.id] === v ? '' : v; else { const a = l[c.id] || []; l[c.id] = a.includes(v) ? a.filter((x) => x !== v) : [...a, v]; }
    render();
  },
  'cyc-clear': (el) => {
    const k = ui.confirmedAction === 'cyc-clear'
      ? el.dataset.day
      : ui.cycDay && ui.cycDay <= today() ? ui.cycDay : today();
    if (!isDay(k)) return;
    const previous = S.cycleLog[k];
    if (!previous) return;
    if (ui.confirmedAction !== 'cyc-clear') return requestActionConfirmation('cyc-clear', { day: k }, 'Remover registro do ciclo?', `O registro de ${longDate(k)} será removido.`, 'Remover registro');
    delete S.cycleLog[k];
    commit('cycleLog');
    toast('Registro do dia removido.', () => { S.cycleLog[k] = previous; commit('cycleLog'); });
  },
  'set-theme': (el) => updateSettingsDraft((settings) => { settings.theme = el.dataset.v; }),
  'preferences-week-start': (el) => {
    const weekStart = Number(el.dataset.v);
    if (![0, 1].includes(weekStart)) return;
    updateSettingsDraft((settings) => { settings.look.weekStart = weekStart; });
  },
  'appearance-reset': () => {
    if (ui.confirmedAction !== 'appearance-reset') return requestActionConfirmation(
      'appearance-reset',
      {},
      'Restaurar aparência padrão?',
      'Cores, tipografia, espaçamento e opções de acessibilidade voltarão aos valores padrão. O modo do tema escolhido no cabeçalho será mantido.',
      'Restaurar padrão',
    );
    updateSettingsDraft((settings) => {
      settings.theme = 'rose';
      settings.look = {
        ...settings.look,
        custom: LOOK_DEFAULT.custom,
        density: LOOK_DEFAULT.density,
        font: LOOK_DEFAULT.font,
        contrast: LOOK_DEFAULT.contrast,
        readable: LOOK_DEFAULT.readable,
        highlightLinks: LOOK_DEFAULT.highlightLinks,
        reduceMotion: LOOK_DEFAULT.reduceMotion,
      };
    });
    toast('Padrão visual selecionado. Salve para aplicar permanentemente.');
  },
  'look': (el) => {
    const k = el.dataset.k, v = k === 'weekStart' ? Number(el.dataset.v) : el.dataset.v;
    updateSettingsDraft((settings) => {
      settings.look = normalizeSettings({ look: { ...settings.look, [k]: v } }).look;
    });
  },
  'look-cycle': cycleThemeMode,
  'suggest-water': () => {
    const c = estimateWaterGoal(S.settings.profile);
    if (!c) return;
    updateSettingsDraft((settings) => { settings.prefs.waterGoalMl = c.ml; });
    toast(`Meta de água sugerida: ${settingsView().prefs.waterGoalMl} ml. Salve para aplicá-la.`);
  },
  'toggle-acc': (el) => updateSettingsDraft((settings) => {
    const k = el.dataset.v, types = settings.accountTypes;
    settings.accountTypes = types.includes(k) ? types.filter((x) => x !== k) : [...types, k];
  }),
  'export': () => doExport(),
  'recovery-export': () => exportRecoveryData(),
  'copy-export': async () => { if (Object.keys(ui.integrityIssues).length) return toast('O backup normal não foi copiado para evitar omitir dados locais inválidos.'); const ta = $('#exp'); try { await navigator.clipboard.writeText(ta.value); toast('Copiado.'); } catch (e) { ta.focus(); ta.select(); toast('Selecionei o texto: copie manualmente.'); } S.settings.prefs.lastBackup = new Date().toISOString(); saveSlices('settings'); },
  'import-apply': () => {
    const p = ui.dlg && ui.dlg.d && ui.dlg.d.parsed;
    if (!p) {
      toast('Não foi possível localizar os dados do backup.');
      return;
    }

    const previousState = Object.fromEntries(SLICES.map((k) => [k, S[k]]));
    const previousStamps = Object.fromEntries(SLICES.map((k) => [k, stamps[k]]));
    const blockedBefore = new Set(ui.persistBlocked);
    const failedBefore = new Set(ui.persistFailed);
    const issuesBefore = { ...ui.integrityIssues };

    const restoreSet = (target, snapshot) => {
      target.clear();
      for (const value of snapshot) target.add(value);
    };

    const restoreMetadata = () => {
      for (const k of SLICES) {
        S[k] = previousState[k];

        if (previousStamps[k] === undefined) {
          delete stamps[k];
        } else {
          stamps[k] = previousStamps[k];
        }
      }

      restoreSet(ui.persistBlocked, blockedBefore);
      restoreSet(ui.persistFailed, failedBefore);
      ui.integrityIssues = { ...issuesBefore };
    };

    for (const k of SLICES) {
      S[k] = p[k];
      ui.persistBlocked.delete(k);
    }

    const result = runStorageTransaction({
      keys: SLICES,
      readRaw: (k) => window.localStorage.getItem(Persist.lsKey(k)),
      writeRaw: (k, value) => window.localStorage.setItem(Persist.lsKey(k), value),
      removeRaw: (k) => window.localStorage.removeItem(Persist.lsKey(k)),
      persist: (k) => Persist.save(k),
    });

    if (!result.ok) {
      restoreMetadata();

      if (result.rollbackFailed) {
        ui.persistBlocked.clear();
        ui.persistFailed.clear();

        for (const k of SLICES) {
          ui.persistBlocked.add(k);
          ui.persistFailed.add(k);
        }

        ui.integrityIssues = Object.fromEntries(SLICES.map((k) => [k, 1]));
        render();
        toast('Falha ao salvar e restaurar todos os dados. Não recarregue a página; o armazenamento precisa ser recuperado.');
        return;
      }

      render();

      toast(
        result.stage === 'snapshot'
          ? 'Não foi possível ler o armazenamento antes da importação. Nenhum dado foi substituído.'
          : 'A gravação do backup falhou. Os dados anteriores foram restaurados.'
      );
      return;
    }

    ui.persistBlocked.clear();
    ui.persistFailed.clear();
    ui.integrityIssues = {};
    ui.settingsDraft = null;
    ui.settingsDraftBase = null;
    ui.dlg = null;
    render();
    toast('Backup importado.');
  },
  'wipe-ask': () => dlgOpen('wipe'),
  'wipe': () => { S = defaults(); ui.settingsDraft = null; ui.settingsDraftBase = null; ui.dlg = createDialog('wipe-complete', {}); ui.dlgPending = null; ui.persistBlocked.clear(); ui.integrityIssues = {}; location.hash = 'inicio'; commit(...SLICES); },
  'wipe-restart': () => { ui.dlg = createDialog('intro', { step: 0, goals: [], habits: [], areas: Object.fromEntries(INTRO_AREAS.map(([area]) => [area, false])) }); render(); },
  'wipe-sample': () => { S.settings.introSeen = true; ui.exploreNoticeDismissed = true; loadSample(); ui.dlg = null; render(); toast('Dados de exemplo adicionados.'); },
  'ob-theme': (el) => { ui.dlg.d.theme = el.dataset.v; render(); },
  'ob-next': () => { ui.dlg.d.step++; render(); },
  'ob-back': () => { ui.dlg.d.step--; render(); },
  'ob-area': (el) => { const a = el.dataset.v, ar = ui.dlg.d.areas; ui.dlg.d.touched = true; ar[a] = !ar[a]; render(); },
  'ob-finish': () => finishOnboard(),
  'ob-sample': () => {
    const fromIntro = ui.dlg?.type === 'intro';
    ui.exploreNoticeDismissed = true;
    loadSample();
    if (fromIntro) finishIntro(false); else closeProfileSetup();
    toast('Dados de exemplo adicionados.');
  },
  'ob-skip': () => closeProfileSetup(),
};
function finishOnboard() {
  const d = ui.dlg.d; Object.assign(S.settings, { onboardingComplete: true, theme: d.theme }); S.settings.profile.name = d.name.trim().slice(0, 50); applyAbout(d); S.settings.areas = { ...S.settings.areas, ...d.areas };
  ui.dlg = ui.returnDialog; ui.returnDialog = null; commit('settings');
}
function finishIntro(applyAreas) {
  if (ui.dlg?.type !== 'intro') return;
  if (applyAreas) {
    Object.entries(ui.dlg.d.areas).forEach(([area, enabled]) => {
      if (enabled) S.settings.areas[area] = true;
    });
  }
  S.settings.introSeen = true;
  ui.exploreNoticeDismissed = true;
  ui.dlg = null;
  commit('settings');
}

/* ---- Sobre você ---- */
function applyAbout(d) {
  const p = S.settings.profile, age = Math.round(num(d.age)), kg = num(d.kg);
  p.age = age >= 5 && age <= 120 ? age : null; p.weightKg = kg >= 20 && kg <= 400 ? Math.round(kg * 10) / 10 : null;
  if (p.weightKg) { S.settings.prefs.waterGoalMl = estimateWaterGoal(p).ml; S.settings.weightTracking = true; S.weight.push({ id: newId(), kg: p.weightKg, date: today() }); saveSlices('weight', 'settings'); }
}

/* ---- Formulários ---- */
const num = (v) => Number(String(v).replace(',', '.'));
const FORMS = {
  'home-quick-task': (f, d) => {
    const title = String(d.get('title') || '').trim();
    if (!title) return toast('Escreva uma tarefa para hoje.');
    const parsed = parseTags(title);
    S.tasks.push(mkTask({ title: parsed.title, dueDate: today(), ...(parsed.tags.length ? { tags: parsed.tags } : {}) }));
    const saved = saveSlices('tasks');
    render();
    if (saved) toast('Tarefa adicionada para hoje.');
  },
  'settings-save': saveSettingsDraft,
  'settings-profile': () => {
    const draft = ui.profileDraft || {
      name: S.settings.profile.name || '',
      age: S.settings.profile.age == null ? '' : String(S.settings.profile.age),
      weightKg: S.settings.profile.weightKg == null ? '' : String(S.settings.profile.weightKg),
    };
    const ageInput = draft.age.trim(), weightInput = draft.weightKg.trim();
    const age = ageInput ? Math.round(num(ageInput)) : null;
    const weightKg = weightInput ? num(weightInput) : null;
    if (ageInput && (!Number.isFinite(age) || age < 5 || age > 120)) return toast('A idade deve estar entre 5 e 120 anos.');
    if (weightInput && (!Number.isFinite(weightKg) || weightKg < 20 || weightKg > 400)) return toast('O peso deve estar entre 20 e 400 kg.');
    const previousProfile = { ...S.settings.profile };
    Object.assign(S.settings.profile, { name: draft.name.trim().slice(0, 50), age, weightKg: weightKg == null ? null : Math.round(weightKg * 10) / 10 });
    if (!saveSlices('settings')) {
      S.settings.profile = previousProfile;
      render();
      return;
    }
    ui.profileDraft = null;
    render();
    toast('Perfil salvo.');
  },
  'habit': (f, d) => {
    const name = String(d.get('name') || '').trim();
    const days = [...new Set(d.getAll('days').map(Number))].sort((a, b) => a - b);
    const remind = String(d.get('remind') || '');
    if (!name) return toast('Dê um nome ao hábito.');
    if (!days.length || days.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) return toast('Selecione pelo menos um dia válido.');
    if (remind && !isTime(remind)) return toast('Informe um horário válido para o lembrete.');
    if (S.habits.some((habit) => norm(habit.name) === norm(name))) return toast('Você já acompanha um hábito com esse nome.');
    S.habits.push({ id: newId(), name: name.slice(0, 60), days, completions: [], status: 'active', ...(remind ? { remind } : {}) });
    f.reset();
    f.querySelectorAll('input[name="days"]').forEach((input) => { input.checked = true; });
    const saved = saveSlices('habits');
    render();
    if (saved) toast('Hábito adicionado.');
  },
  'habit-edit': (f, d) => {
    const draft = ui.dlg?.d;
    const habit = S.habits.find((item) => item.id === draft?.id);
    const name = String(d.get('name') || '').trim();
    const days = [...new Set(d.getAll('days').map(Number))].sort((a, b) => a - b);
    const remind = String(d.get('remind') || '');
    if (!name) return toast('Dê um nome ao hábito.');
    if (!days.length || days.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) return toast('Selecione pelo menos um dia válido.');
    if (remind && !isTime(remind)) return toast('Informe um horário válido para o lembrete.');
    if (habitsWithWater().some((item) => item.id !== draft?.id && norm(item.name) === norm(name))) return toast('Você já acompanha um hábito com esse nome.');
    if (draft?.id && !habit) return dlgClose();
    if (habit) {
      Object.assign(habit, { name: name.slice(0, 60), days });
      if (remind) habit.remind = remind;
      else delete habit.remind;
    } else {
      S.habits.push({ id: newId(), name: name.slice(0, 60), days, completions: [], status: 'active', ...(remind ? { remind } : {}) });
    }
    ui.dlg = null;
    const saved = saveSlices('habits');
    render();
    if (saved) toast(habit ? 'Hábito atualizado.' : 'Hábito adicionado.');
  },
  'tg-add': (f, d) => { const v = String(d.get('tg') || '').trim().replace(/^#/, '').toLowerCase().replace(/[^\p{L}\d_-]/gu, '').slice(0, 24); if (!v) return; const a = ui.dlg.d.tags = ui.dlg.d.tags || []; if (!a.includes(v)) a.push(v); render(); const i = $('#tgn'); if (i) i.focus(); },
  'st-add': (f, d) => { const v = String(d.get('st') || '').trim().slice(0, 100); if (!v) return; (ui.dlg.d.subs = ui.dlg.d.subs || []).push({ id: newId(), title: v, done: false }); render(); const i = $('#stn'); if (i) i.focus(); },
  'subject': (f, d) => { const name = String(d.get('name')).trim(); if (!name) return; if (S.subjects.some((s) => norm(s.name) === norm(name))) return toast('Você já cadastrou uma matéria com esse nome.'); const s = { id: newId(), name: name.slice(0, 60) }; S.subjects.push(s); if (!S.timer.subjectId) S.timer.subjectId = s.id; ui.openDetails.subj = true; f.reset(); commit('subjects', 'timer'); },
  'manual-session': (f, d) => { const min = Math.round(num(d.get('min'))), sub = S.subjects.find((s) => s.id === d.get('subjectId')); if (!sub || !(min >= 1 && min <= 1440)) return toast('Informe matéria e minutos (1 a 1440).'); const day = isDay(d.get('date')) ? d.get('date') : today(); S.sessions.push({ id: newId(), subjectId: sub.id, subjectName: sub.name, durationSeconds: min * 60, completedAt: new Date(pk(day).getTime() + 12 * 36e5).toISOString() }); ui.openDetails.man = false; f.reset(); commit('sessions'); toast('Sessão registrada.'); },
  'water': (f, d) => { const ml = Math.round(num(d.get('ml'))); if (!(ml >= 10 && ml <= 3000)) return toast('Informe entre 10 e 3000 ml.'); S.water.push({ id: newId(), ml, at: new Date().toISOString() }); f.reset(); commit('water'); },
  'dlg-task': () => {
    const d = ui.dlg.d, title = String(d.title || '').trim();
    if (!title) return toast('Escreva um título.');
    const parsed = parseTags(title), repeat = REPEATS[d.repeat] && d.repeat !== 'none' ? d.repeat : null;
    const time = isTime(d.time) ? d.time : null;
    const remind = time && REMINDS.some(([value]) => value === String(d.remind)) && d.remind !== '' ? Number(d.remind) : null;
    const dueDate = isDay(d.due) ? d.due : (repeat || time) ? today() : null;
    const priority = ['high', 'normal', 'low'].includes(d.priority) ? d.priority : 'normal';
    if (d.create) {
      const tags = [...new Set([...(Array.isArray(d.tags) ? d.tags : []), ...parsed.tags])];
      S.tasks.push(mkTask({
        title: parsed.title,
        dueDate,
        priority,
        ...(repeat ? { repeat } : {}),
        ...(time ? { time } : {}),
        ...(remind == null ? {} : { remind }),
        ...(tags.length ? { tags } : {}),
        ...(Array.isArray(d.subs) && d.subs.length ? { subtasks: d.subs.map((item) => ({ ...item })) } : {}),
        ...(String(d.notes || '').trim() ? { notes: String(d.notes).trim().slice(0, 2000) } : {}),
      }));
      ui.dlg = null;
      const saved = saveSlices('tasks');
      render();
      if (saved) toast('Tarefa adicionada.');
      return;
    }
    const t = findTask(d.id);
    if (!t) return dlgClose();
    Object.assign(t, { title, dueDate, priority, repeat: repeat || undefined, time: time || undefined, remind: remind == null ? undefined : remind, subtasks: (d.subs || []).length ? d.subs : undefined, tags: (d.tags || []).length ? d.tags : undefined, notes: (d.notes || '').trim().slice(0, 2000) || undefined });
    ui.dlg = null;
    commit('tasks');
  },
  'cycle-log': () => {
    const { day, log: draft } = ui.dlg.d;
    if (!isDay(day) || day > today() || !isValidCycleLog(draft)) return toast('Revise o registro do ciclo.');
    const log = cycleLogDraft(draft);
    if (typeof log.note === 'string') {
      log.note = log.note.trim().slice(0, 500);
      if (!log.note) delete log.note;
    }
    if (hasAnyLog(log)) S.cycleLog[day] = log;
    else delete S.cycleLog[day];
    ui.cycDay = day;
    ui.dlg = null;
    const saved = saveSlices('cycleLog');
    render();
    if (saved) toast('Registro do dia atualizado.');
  },
  'dlg-session': () => { const d = ui.dlg.d, s = S.sessions.find((x) => x.id === d.id), min = Math.round(num(d.min)); if (!s) return dlgClose(); if (!(min >= 1 && min <= 1440)) return toast('Informe de 1 a 1440 minutos.'); const day = isDay(d.date) ? d.date : isoDay(s.completedAt); s.durationSeconds = min * 60; if (day !== isoDay(s.completedAt)) s.completedAt = new Date(pk(day).getTime() + 12 * 36e5).toISOString(); ui.dlg = null; commit('sessions'); },
};
const CHANGES = {
  'sort': (el) => { ui.filters.sort = el.value; render(); },
  'timer-subject': (el) => { S.timer.subjectId = el.value; commit('timer'); },
  'area': (el) => updateSettingsDraft((settings) => { settings.areas[el.dataset.area] = el.checked; }),
  'menu-visible': (el) => {
    const id = el.dataset.menuId;
    if (!MENU_ITEMS.some((item) => item.id === id && item.area)) return;
    const visible = new Set(settingsView().prefs.visibleMenuItems);
    if (el.checked) visible.add(id);
    else visible.delete(id);
    updateSettingsDraft((settings) => {
      settings.prefs.visibleMenuItems = normalizeVisibleMenuItems([...visible]);
    });
  },
  'home-block-visible': (el) => {
    const id = el.dataset.homeBlock;
    if (!HOME_BLOCK_IDS.includes(id)) return;
    updateSettingsDraft((settings) => {
      const visible = new Set(settings.prefs.homeLayout.visible);
      if (el.checked) visible.add(id); else visible.delete(id);
      settings.prefs.homeLayout.visible = HOME_BLOCK_IDS.filter((blockId) => visible.has(blockId));
    });
  },
  'look-custom': (el) => { if (hexOk(el.value)) updateSettingsDraft((settings) => { settings.look.custom = el.value; settings.theme = 'custom'; }); },
  'look-contrast': (el) => updateSettingsDraft((settings) => { settings.look.contrast = el.checked; }),
  'look-readable': (el) => updateSettingsDraft((settings) => { settings.look.readable = el.checked; }),
  'look-highlight-links': (el) => updateSettingsDraft((settings) => { settings.look.highlightLinks = el.checked; }),
  'look-motion': (el) => updateSettingsDraft((settings) => { settings.look.reduceMotion = el.checked; }),
  'goal-study': (el) => updateSettingsDraft((settings) => {
    settings.prefs.studyGoalMin = clamp(Math.round(num(el.value)) || 120, 10, 1440);
  }, false),
  'goal-water': (el) => updateSettingsDraft((settings) => {
    settings.prefs.waterGoalMl = clamp(Math.round(num(el.value) / 50) * 50 || 2000, 500, 10000);
  }, false),
  'free-pomo-focus': (el) => {
    const timer = S.pomodoro;
    if (timer.startedAt !== null || timer.elapsedSeconds > 0 || timer.completedPomodoros > 0 || phaseElapsedSeconds(timer) > 0) {
      return toast('Conclua ou descarte o Pomodoro atual para editar os tempos.');
    }
    updateSettingsDraft((settings) => {
      settings.prefs.pomodoro.focusMin = clamp(Math.round(num(el.value)) || 25, 5, 120);
      settings.prefs.pomodoro.preset = 'custom';
    }, false);
  },
  'free-pomo-break': (el) => {
    const timer = S.pomodoro;
    if (timer.startedAt !== null || timer.elapsedSeconds > 0 || timer.completedPomodoros > 0 || phaseElapsedSeconds(timer) > 0) {
      return toast('Conclua ou descarte o Pomodoro atual para editar os tempos.');
    }
    updateSettingsDraft((settings) => {
      settings.prefs.pomodoro.breakMin = clamp(Math.round(num(el.value)) || 5, 1, 60);
      settings.prefs.pomodoro.preset = 'custom';
    }, false);
  },
  'import': (el) => { const f = el.files && el.files[0]; importFile(f); el.value = ''; },
};
const SETTINGS_INPUT_CHANGES = new Set(['goal-study', 'goal-water', 'free-pomo-focus', 'free-pomo-break']);

/* ---- Salvar sem trocar a tela debaixo do dedo (campos de texto salvam ao sair do campo) ---- */
const flushDirty = () => { if (ui.dirty) { ui.dirty = false; clearTimeout(ui.dirtyT); render(); } };
function commitSoft(...ks) { saveSlices(...ks); ui.dirty = true; clearTimeout(ui.dirtyT); ui.dirtyT = setTimeout(flushDirty, 700); }
document.addEventListener('click', () => setTimeout(flushDirty, 0));

/* ---- Relógio ---- */
let lastDay = today();
function renumberTasks() { [...S.tasks].sort((a, b) => orderOf(a) - orderOf(b)).forEach((t, i) => { t.order = (i + 1) * 1000; }); }
function moveTask(id, dir) {
  const list = filteredTasks().filter((t) => !t.done), i = list.findIndex((t) => t.id === id), j = i + dir; if (i < 0 || j < 0 || j >= list.length) return;
  renumberTasks(); const a = list[i], b = list[j], o = a.order; a.order = b.order; b.order = o; commit('tasks');
  requestAnimationFrame(() => { const el = $(`[data-action="${dir < 0 ? 'mv-up' : 'mv-down'}"][data-id="${id}"]`); if (el) el.focus(); });
}
document.addEventListener('dragstart', (e) => { const li = e.target.closest && e.target.closest('.task[draggable]'); if (li) { ui.dragId = li.dataset.k; try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', li.dataset.k); } catch (x) { /* ok */ } } });
document.addEventListener('dragover', (e) => { if (ui.dragId && e.target.closest && e.target.closest('.task[draggable]')) e.preventDefault(); });
document.addEventListener('drop', (e) => { const li = e.target.closest && e.target.closest('.task[draggable]'); if (!li || !ui.dragId) return; e.preventDefault(); const d = findTask(ui.dragId), t = findTask(li.dataset.k); ui.dragId = null; if (!d || !t || d === t) return; if (!requireProfileSetup()) return; renumberTasks(); d.order = t.order - 500; commit('tasks'); });
document.addEventListener('dragend', () => { ui.dragId = null; });
let tickN = 0;
function checkReminders() {
  const now = Date.now(), currentTime = new Date(now).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); let changed = false, triggered = false;
  S.tasks.forEach((t) => {
    if (t.done || !t.dueDate || !t.time || t.remind == null) return;
    const due = new Date(`${t.dueDate}T${t.time}:00`).getTime(), fire = due - Number(t.remind) * 60000, key = `${t.id}|${t.dueDate}|${t.time}|${t.remind}`;
    if (now >= fire && now <= due + 2 * 3600000 && !ui.fired[key] && now >= (ui.snooze[key] || 0)) { ui.fired[key] = true; ui.alerts[key] = { id: t.id, title: t.title, time: t.time, due }; triggered = true; changed = true; }
  });
  const day = today();
  S.habits.forEach((habit) => {
    if ((habit.status || 'active') !== 'active' || !habit.remind
      || !habit.days.includes(pk(day).getDay()) || habitCompletedFor(habit, day)) return;
    const key = `habit:${habit.id}:${day}`;
    if (currentTime !== habit.remind || ui.fired[key]) return;
    ui.fired[key] = true;
    ui.alerts[key] = { id: habit.id, kind: 'habit', title: habit.name, time: habit.remind, detail: 'Sua rotina programada para hoje está esperando.' };
    triggered = true;
    changed = true;
  });
  Object.keys(ui.alerts).forEach((k) => {
    const alert = ui.alerts[k];
    if (alert.kind === 'pomodoro') return;
    if (alert.kind === 'habit') {
      const habit = S.habits.find((item) => item.id === alert.id);
      if (!habit || (habit.status || 'active') !== 'active' || habitCompletedFor(habit, day)) {
        delete ui.alerts[k];
        changed = true;
      }
      return;
    }
    const t = findTask(alert.id);
    if (!t || t.done) { delete ui.alerts[k]; changed = true; }
  });
  if (changed) { if (triggered) ui.notificationsOpen = true; render(); }
}
function notifyPomodoroPhase(phase, timer = S.timer, slice = 'timer') {
  playPomodoroSound();
  clearPomodoroNotifications(slice);
  const pom = pomodoroSettingsForTimer(slice);
  const key = `pomodoro:${slice}:${timer.completedPomodoros}:${phase}`;
  const time = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const alert = phase === 'focus'
    ? { title: 'Hora de voltar ao foco', detail: `A pausa acabou. O próximo bloco de foco dura ${pom.focusMin} min.` }
    : phase === 'long-break'
      ? { title: 'Pausa longa', detail: `Você concluiu quatro ciclos. Descanse por ${LONG_BREAK_SECONDS / 60} min.` }
      : { title: 'Pausa curta', detail: `Bloco de foco concluído. Descanse por ${pom.breakMin} min.` };
  ui.alerts[key] = { kind: 'pomodoro', phase, timerSlice: slice, ...alert, time };
  ui.notificationsOpen = true;
}
function syncPomodoroTimer(now = Date.now()) {
  const changed = [];
  ['timer', 'pomodoro'].forEach((slice) => {
    const advanced = advancePomodoro(S[slice], pomodoroSettingsForTimer(slice), now);
    if (!advanced.transitions.length) return;
    S[slice] = advanced.timer;
    notifyPomodoroPhase(advanced.transitions[advanced.transitions.length - 1], advanced.timer, slice);
    changed.push(slice);
  });
  if (!changed.length) return false;
  commit(...changed);
  return true;
}
function tick() {
  if (tickN++ % 10 === 0) checkReminders();
  if (syncPomodoroTimer()) return;
  if (dk() !== lastDay) { lastDay = dk(); render(); return; }
  const now = Date.now();
  [['timer', '#clock', '#tstate', '#pomo-phase', '#pomo-cycles', '#pomo-copy', '.focus-dial-progress'],
    ['pomodoro', '#standalone-pomo-clock', '#standalone-pomo-state', '#standalone-pomo-phase', '#standalone-pomo-cycles', '#standalone-pomo-copy', '#standalone-pomo-progress']]
    .forEach(([slice, clockSelector, stateSelector, phaseSelector, cycleSelector, copySelector, dialSelector]) => {
      const timer = S[slice], pom = pomodoroSettingsForTimer(slice);
      const elapsed = phaseElapsedSeconds(timer, now), duration = phaseDurationSeconds(pom, timer.phase);
      const clockElement = $(clockSelector);
      if (!clockElement) return;
      clockElement.textContent = clock(Math.max(0, duration - elapsed));
      const phaseLabel = phaseSelector ? $(phaseSelector) : null, cycleLabel = cycleSelector ? $(cycleSelector) : null, copy = $(copySelector), dial = $(dialSelector);
      const hasProgress = timer.elapsedSeconds > 0 || timer.completedPomodoros > 0 || elapsed > 0;
      if (phaseLabel) phaseLabel.textContent = timerPhaseName(timer.phase);
      if (cycleLabel) cycleLabel.textContent = timerCycleLabel(timer.phase, timer.completedPomodoros);
      if (copy) copy.textContent = timerPhaseMessage(timer.phase, pom, timer.completedPomodoros, slice !== 'pomodoro');
      const state = $(stateSelector);
      if (state) state.textContent = timerPhaseLabel(timer.phase, timer.startedAt !== null, hasProgress);
      if (dial) {
        dial.style.strokeDashoffset = `${(2 * Math.PI * 50 * (1 - Math.min(1, elapsed / duration))).toFixed(1)}`;
        dial.closest('.focus-timer')?.setAttribute('data-phase', timer.phase);
      }
      if (slice === 'pomodoro') {
        const dailyCount = $('#standalone-pomo-today');
        const completedToday = timer.dailyCompletedOn === today() ? timer.dailyCompletedPomodoros : 0;
        if (dailyCount) dailyCount.textContent = `${completedToday} ${plural(completedToday, 'ciclo hoje', 'ciclos hoje')}`;
      }
    });
}

document.addEventListener('click', () => {
  if (S.timer.startedAt !== null || S.pomodoro.startedAt !== null) activatePomodoroAudio();
});

/* ---- Eventos globais ---- */
const taskPlanDirty = () => ui.dlg.type === 'taskplan' && !ui.dlg.d.confirm && (ui.dlg.d.goal.trim() || ui.dlg.d.steps.trim());
function requireProfileSetup() {
  if (S.settings.onboardingComplete) return true;
  openProfileSetup();
  return false;
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]'); if (!el || el.disabled) return;
  if (actionNeedsProfileSetup(el.dataset.action, el.dataset.g, ui.dlg?.d.g) && !requireProfileSetup()) { e.preventDefault(); return; }
  const taskToPop = el.dataset.action === 'toggle' && el.getAttribute('aria-checked') !== 'true' ? el.dataset.id : null;
  const activeDialog = ui.dlg;
  const previousDraft = activeDialog?.d ? dialogDraftSnapshot(activeDialog.d) : null;
  const fn = ACTIONS[el.dataset.action]; if (fn) fn(el, e);
  if (activeDialog && ui.dlg === activeDialog && previousDraft !== null && previousDraft !== dialogDraftSnapshot(activeDialog.d)) activeDialog.dirty = true;
  if (taskToPop) document.querySelectorAll('.chk[data-action="toggle"]').forEach((button) => {
    if (button.dataset.id === taskToPop) button.classList.add('pop');
  });
});
document.addEventListener('click', (e) => {
  const target = e.target;
  if (!ui.notificationsOpen || !(target instanceof Element) || target.closest('#notification-panel, .notification-trigger')) return;
  setTimeout(() => {
    if (ui.notificationsOpen) closeNotifications(false);
  }, 0);
});
document.addEventListener('click', (e) => {
  const target = e.target;
  if (!ui.accessibilityOpen || !(target instanceof Element) || target.closest('.accessibility-control')) return;
  ui.accessibilityOpen = false;
  const panel = $('#accessibility-panel');
  const trigger = $('#accessibility-trigger');
  if (panel) panel.hidden = true;
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest('[data-form]'); if (!f) return;
  e.preventDefault(); if (PROFILE_ACCESS_FORMS.has(f.dataset.form) && !requireProfileSetup()) return;
  const fn = FORMS[f.dataset.form]; if (fn) fn(f, new FormData(f));
});
document.addEventListener('input', (e) => {
  const el = e.target;
  const changeKey = el.dataset && el.dataset.change;
  if (SETTINGS_INPUT_CHANGES.has(changeKey) && CHANGES[changeKey]) CHANGES[changeKey](el);
  if (ui.dlg && ui.dlg.type !== 'search' && el instanceof Element && el.closest('#dlg') && el.matches('input:not([type="file"]),textarea,select')) ui.dlg.dirty = true;
  if (el.dataset.profileField && ['name', 'age', 'weightKg'].includes(el.dataset.profileField)) {
    const draft = {
      name: $('#pname')?.value || '',
      age: $('#pa')?.value || '',
      weightKg: $('#pk')?.value || '',
    };
    ui.profileDraft = profileDraftHasChanges(draft, S.settings.profile) ? draft : null;
    const saveButton = $('#profile-settings-form [type="submit"]');
    if (saveButton) saveButton.disabled = !ui.profileDraft;
    const previewName = $('#profile-preview-name');
    if (previewName) previewName.textContent = draft.name.trim() || 'seu nome';
  }
  if (el.dataset.dlg && ui.dlg) {
    setPath(ui.dlg.d, el.dataset.dlg, el.type === 'checkbox' ? el.checked : el.value);
    if (ui.dlg.type === 'search' && el.dataset.dlg === 'query') {
      const results = $('#global-search-results');
      if (results) results.innerHTML = globalSearchResults(el.value).s;
    } else if (['sex', 'accountId', 'repeat', 'type', 'tag', 'category', 'time', 'invert'].includes(el.dataset.dlg) || el.dataset.dlg.startsWith('rows.')) {
      if (ui.dlg.type === 'impfin' && (el.dataset.dlg === 'accountId' || el.dataset.dlg === 'invert')) impRecalc(ui.dlg.d, el.dataset.dlg === 'invert');
      render();
    }
  }
  if (el.dataset.input === 'fin-search') { ui.finQ = el.value; const r = $('#tx-results'); if (r) r.innerHTML = txListHtml().s; }
  if (el.dataset.input === 'search') { ui.filters.q = el.value; const r = $('#task-results'); if (r) r.innerHTML = taskListHtml().s; }
});
document.addEventListener('change', (e) => {
  const el = e.target, key = el.dataset && el.dataset.change;
  if (ui.dlg && ui.dlg.type !== 'search' && el instanceof Element && el.closest('#dlg') && el.matches('input:not([type="file"]),textarea,select')) ui.dlg.dirty = true;
  if (el.dataset && el.dataset.dlg === 'bank' && ui.dlg) setPath(ui.dlg.d, 'bank', el.value);
  if (PROFILE_ACCESS_CHANGES.has(key) && !requireProfileSetup()) { if (key === 'import') el.value = ''; return; }
  const fn = key && !SETTINGS_INPUT_CHANGES.has(key) && CHANGES[key]; if (fn) fn(el);
});
document.addEventListener('toggle', (e) => { const el = e.target; if (el.tagName === 'DETAILS' && el.id) ui.openDetails[el.id.replace('d-', '')] = el.open; }, true);
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    dlgOpen('search', { query: '' });
    return;
  }
  if (e.key === 'Escape' && ui.accessibilityOpen) { e.preventDefault(); closeAccessibility(); return; }
  if (e.key === 'Escape' && ui.notificationsOpen) { e.preventDefault(); closeNotifications(); return; }
  if (e.key === 'Escape' && ui.navigationOpen) {
    e.preventDefault();
    ui.navigationOpen = false;
    render();
    requestAnimationFrame(() => document.querySelector('[data-action="nav-more-toggle"]')?.focus());
    return;
  }
  if (!ui.dlg) return;
  if (ui.dlg.type === 'tx') {
    if (e.key === 'Escape') { e.preventDefault(); dlgClose(); }
    return;
  }
  if (e.key === 'Escape') { e.preventDefault(); if (ui.dlg.type === 'intro') finishIntro(false); else dlgClose(); return; }
  if (e.key === 'Tab') {
    const f = $$('#dlg button,#dlg input:not(.sr),#dlg select,#dlg textarea,#dlg a[href]').filter((x) => !x.disabled);
    if (!f.length) return; const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
});
document.addEventListener('mousedown', (e) => {
  if (e.target.id === 'dlg' && ui.dlg) dlgClose();
});


/* ========== Finanças (contas, cartões, lançamentos, orçamento, relatórios) ========== */
const FINANCE_TONES = [
  'var(--accent)',
  'color-mix(in srgb, var(--accent) 78%, var(--p))',
  'color-mix(in srgb, var(--accent) 62%, var(--pd))',
  'color-mix(in srgb, var(--accent) 46%, var(--ink))',
  'color-mix(in srgb, var(--accent) 66%, var(--surface))',
];
const financeTone = (name = '') => [...String(name)].reduce((total, char) => total + char.charCodeAt(0), 0) % FINANCE_TONES.length;
const catMeta = (t) => {
  if (t.type === 'tr') return { c: 'color-mix(in srgb, var(--accent) 38%, var(--muted))', i: 'transfer' };
  const meta = catInfo(t.type === 'in' ? 'in' : 'out', t.category);
  return { ...meta, c: FINANCE_TONES[financeTone(t.category)] };
};
const outMeta = (n) => catInfo('out', n);
const ACC_ICON = { checking: 'bank', savings: 'trendUp', cash: 'wallet', credit: 'card' };
const isPaid = transactionIsPaid;
const isCredit = isCreditAccount;
const accById = (id) => S.finance.accounts.find((a) => a.id === id);
const accountDisplayName = (account) => {
  const name = account?.name || '';
  const bank = Object.values(BANKS).find((item) => {
    const prefix = name.slice(0, item.name.length);
    return prefix.toLocaleLowerCase('pt-BR') === item.name.toLocaleLowerCase('pt-BR')
      && (!name[item.name.length] || /[\s\d]/.test(name[item.name.length]));
  });
  return bank
    ? bank.name + name.slice(bank.name.length)
    : name ? name[0].toLocaleUpperCase('pt-BR') + name.slice(1) : name;
};
const accName = (id) => { const account = accById(id); return account ? accountDisplayName(account) : 'Conta removida'; };
const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const ymLabel = (ym) => { const [y, m] = ym.split('-').map(Number); return `${MESES_L[m - 1]} de ${y}`; };
const addMonths = (k, n) => { const d = pk(k), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return dk(d); };
const signed = signedAmount;
const accBalance = (account) => balanceForAccount(account, S.finance.tx);
const netBalance = () => netAccountBalance(S.finance.accounts, S.finance.tx);
const monthStats = (month) => summarizeMonth(S.finance.tx, month, accById);
const byCategory = summarizeByCategory;

/* ---- fatura do cartão ---- */
const invoiceYM = (card, date) => invoiceMonth(card, date, shiftMonth, pk);
const cardInfo = (card) => calculateCardInfo(S.finance, card, today(), {
  shiftMonth,
  parseDate: pk,
  accountBalance: accBalance,
});
const cardDueLabel = (date) => {
  if (!date) return '';
  const days = dayDiff(date, today());
  if (days < 0) return h`<span class="badge bad">Vencimento passou</span>`;
  if (days === 0) return h`<span class="badge warn">Vence hoje</span>`;
  if (days <= 7) return h`<span class="badge warn">Vence em ${days} ${plural(days, 'dia', 'dias')}</span>`;
  return '';
};

/* ---- gráficos ---- */
function donut(items, total, label) {
  let off = 0;
  const segs = items.map((it) => { const p = it.v / total * 100, visible = Math.max(0, p - 1.25); const s = `<circle cx="21" cy="21" r="15.9155" fill="none" stroke="${it.c}" stroke-width="6" stroke-dasharray="${visible.toFixed(2)} ${(100 - visible).toFixed(2)}" stroke-dashoffset="${(25 - off).toFixed(2)}"/>`; off += p; return s; }).join('');
  return raw(`<svg class="donut" viewBox="0 0 42 42" role="img" aria-label="${esc(label)}"><circle cx="21" cy="21" r="15.9155" fill="none" stroke="var(--soft2)" stroke-width="6"/>${segs}</svg>`);
}
function flowChart(months) {
  const W = 320, H = 160, top = 10, bot = 24, bw = 14, n = months.length, step = W / n, max = Math.max(1, ...months.flatMap((m) => [m.i, m.o])) * 1.1, y = (v) => top + (H - top - bot) * (1 - v / max);
  const bars = months.map((m, k) => { const x = step * k + step / 2; return `<rect class="bi" x="${x - bw - 1}" y="${y(m.i)}" width="${bw}" height="${Math.max(0, H - bot - y(m.i))}" rx="4"><title>${esc(m.l)}: receitas ${esc(brl(m.i))}</title></rect><rect class="bo" x="${x + 1}" y="${y(m.o)}" width="${bw}" height="${Math.max(0, H - bot - y(m.o))}" rx="4"><title>${esc(m.l)}: despesas ${esc(brl(m.o))}</title></rect><text x="${x}" y="${H - 7}" text-anchor="middle">${esc(m.l)}</text>`; }).join('');
  return raw(`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Receitas e despesas dos últimos ${n} meses. ${esc(months.map((m) => `${m.l}: receitas ${brl(m.i)}, despesas ${brl(m.o)}`).join('; '))}">${bars}</svg>`);
}

/* ---- componentes ---- */
const catChip = (meta) => h`<span class="ci" style="--c:${meta.c}">${icon(meta.i, 18)}</span>`;
function accountChip(account) {
  const bank = account.bank !== OTHER_BANK && Object.hasOwn(BANKS, account.bank) ? BANKS[account.bank] : null;
  return bank
    ? h`<span class="bank-logo" aria-hidden="true"><img src="${bank.logo}" alt=""></span>`
    : catChip({ c: '#5fa68a', i: ACC_ICON[account.type] || 'bank' });
}
function finRow(t, { showDate = false } = {}) {
  const meta = catMeta(t), acc = accById(t.accountId), paid = isPaid(t), tr = t.type === 'tr';
  const sub = tr
    ? h`<span class="user-value">${accName(t.accountId)} → ${accName(t.toAccountId)}</span>`
    : h`<span class="expense-name">${expenseTitle(t.category)}</span> · <span class="user-value">${accName(t.accountId)}</span>`;
  const title = t.type === 'out' ? expenseTitle(t.desc || t.category) : t.desc || (tr ? 'Transferência' : t.category);
  const canToggle = !tr && !isCredit(acc);
  return h`<li class="fr ${paid ? '' : 'pend'}" data-k="${t.id}">
    <button class="fr-main" data-action="edit-tx" data-id="${t.id}" aria-label="Editar ${t.type === 'out' ? 'despesa' : t.type === 'in' ? 'receita' : 'transferência'} de ${brl(t.cents)}: ${title}">${catChip(meta)}
      <span class="grow"><span class="ttl ${t.type === 'out' ? 'expense-name' : ''}">${title}</span><span class="meta2">${showDate ? h`<span class="tx-date">${t.date === today() ? 'Hoje' : shortDate(t.date)}</span> · ` : ''}${sub}${!paid ? h` · <span class="m-warn">${t.type === 'in' ? 'A receber' : 'A pagar'}${t.date < today() ? ' · atrasado' : ''}</span>` : ''}</span></span>
      <span class="amt ${t.type}">${t.type === 'in' ? '+' : t.type === 'out' ? '−' : ''}${money(t.cents)}</span></button>
    ${canToggle ? h`<button class="pk ${paid ? 'on' : ''}" role="switch" aria-checked="${paid ? 'true' : 'false'}" data-action="tx-paid" data-id="${t.id}" aria-label="${t.type === 'in' ? 'Marcar como recebido' : 'Marcar como pago'}: ${title}" title="${paid ? (t.type === 'in' ? 'Recebido' : 'Pago') : (t.type === 'in' ? 'Marcar como recebido' : 'Marcar como pago')}">${icon('check', 16)}</button>` : h`<span class="pk-sp"></span>`}
  </li>`;
}
const monthNav = () => h`<div class="mnav"><button class="ibtn" data-action="fin-month" data-n="-1" aria-label="Mês anterior">${icon('chevLeft', 20)}</button><button class="mlabel" data-action="fin-month" data-n="0" aria-label="Voltar para o mês atual">${cap(ymLabel(ui.finMonth))}</button><button class="ibtn" data-action="fin-month" data-n="1" aria-label="Próximo mês">${icon('chevRight', 20)}</button></div>`;
const FIN_TABS = [['resumo', 'Resumo', 'home'], ['lancamentos', 'Lançamentos', 'list'], ['contas', 'Contas', 'bank'], ['orcamento', 'Orçamento', 'target'], ['relatorios', 'Relatórios', 'pie']];
const finSectionPicker = () => {
  const [key] = FIN_TABS.find(([id]) => id === ui.finTab) || FIN_TABS[0];
  return h`<div class="fin-section-menu" role="group" aria-label="Seções de Finanças">${FIN_TABS.map(([id, name, sectionIcon]) => h`<button type="button" class="fin-section-option ${id === key ? 'is-active' : ''}" data-action="fin-tab" data-t="${id}" aria-pressed="${id === key}">${icon(sectionIcon, 18)}${tabLabel(name)}</button>`)}</div>`;
};
const fab = () => S.finance.accounts.length ? h`<button class="fab finance-fab" data-action="tx-new">${icon('plus', 20)}<span>Lançamento</span></button>` : '';

/* ---- Resumo ---- */
function finRitmo(ym, st, cur) {
  if (!st.outAll && !st.inAll) return '';
  const [y, m] = ym.split('-').map(Number), dim = new Date(y, m, 0).getDate(), day = cur ? Number(today().slice(8)) : dim;
  const elapsed = cur ? today() : `${ym}-${pad(dim)}`;
  const seen = st.tx.filter((t) => t.date <= elapsed), out = seen.filter((t) => t.type === 'out').reduce((s, t) => s + t.cents, 0), income = seen.filter((t) => t.type === 'in').reduce((s, t) => s + t.cents, 0);
  const prevYM = shiftMonth(ym, -1), prev = monthStats(prevYM), prevDim = new Date(Number(prevYM.slice(0, 4)), Number(prevYM.slice(5)), 0).getDate();
  const prevDay = cur ? Math.min(day, prevDim) : prevDim, prevEnd = `${prevYM}-${pad(prevDay)}`;
  const prevOut = prev.tx.filter((t) => t.type === 'out' && t.date <= prevEnd).reduce((s, t) => s + t.cents, 0);
  const avg = Math.round(out / day), proj = cur ? Math.round(out / day * dim) : null;
  const delta = prevOut ? Math.round((out - prevOut) / prevOut * 100) : null, rate = income > 0 ? Math.round((income - out) / income * 100) : null;
  const top = byCategory(seen, 'out')[0];
  return h`<section class="card"><div class="head"><h2>Ritmo do mês<i>.</i></h2></div>
    <div class="stats3"><div><b>${money(avg)}</b><span>gasto médio por dia até ${day}</span></div>${proj !== null ? h`<div><b>${money(proj)}</b><span>projeção com base nos dias decorridos</span></div>` : h`<div><b>${money(out)}</b><span>despesas até o fim do mês</span></div>`}<div><b class="${delta !== null && delta > 0 ? 'err' : ''}">${delta === null ? '—' : (delta > 0 ? '+' : '') + delta + '%'}</b><span>vs. mesmo período anterior</span></div></div>
    <p class="small muted">${rate !== null ? (rate >= 0 ? `Você está guardando ${rate}% da receita deste mês.` : `As despesas passaram a receita em ${Math.abs(rate)}%.`) : 'Sem receitas registradas neste mês.'}${top ? h` Maior gasto: <span class="expense-name">${expenseTitle(top[0])}</span> (${money(top[1])}).` : ''}</p></section>`;
}
function balanceSparkline() {
  const days = Array.from({ length: 7 }, (_, index) => addDays(today(), index - 6));
  const current = netBalance();
  const signedOn = (transaction) => transaction.type === 'in' ? transaction.cents : transaction.type === 'out' ? -transaction.cents : 0;
  const values = days.map((day) => current - S.finance.tx.filter((transaction) => transaction.date > day).reduce((total, transaction) => total + signedOn(transaction), 0));
  const min = Math.min(...values), max = Math.max(...values), range = Math.max(1, max - min);
  const points = values.map((value, index) => `${index * (100 / (values.length - 1))},${42 - ((value - min) / range * 34)}`).join(' ');
  return raw(`<svg class="balance-sparkline" viewBox="0 0 100 48" preserveAspectRatio="none" role="img" aria-label="Variação do saldo nos últimos sete dias"><polyline points="${points}"/></svg>`);
}
function categoryBars(items, total) {
  return h`<ul class="category-bars">${items.slice(0, 5).map(([name, value]) => {
    const meta = catMeta({ type: 'out', category: name });
    const percent = total ? Math.round(value / total * 100) : 0;
    return h`<li><span class="category-bar-icon" style="--category-tone:${meta.c}">${icon(meta.i, 15)}</span><span class="category-bar-copy"><span class="expense-name">${expenseTitle(name)}</span><span class="category-bar-track"><i style="width:${percent}%;--category-tone:${meta.c}"></i></span></span><b>${money(value)}</b><small>${percent}%</small></li>`;
  })}</ul>`;
}
function finResumo() {
  const F = S.finance, ym = ui.finMonth, st = monthStats(ym), cur = ym === today().slice(0, 7), bal = netBalance();
  const forecast = bal + st.inPending - st.outPending;
  const pend = st.tx.filter((t) => !isPaid(t)).sort((a, b) => a.date.localeCompare(b.date));
  const cats = byCategory(st.tx, 'out'), totOut = st.outAll;
  const cards = F.accounts.filter(isCredit);
  const recents = [...F.tx].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 5);
  const bud = Object.entries(F.budgets).filter(([, b]) => b && b.cents > 0), budSpent = bud.reduce((s, [c]) => s + (cats.find(([n]) => n === c)?.[1] || 0), 0), budTot = bud.reduce((s, [, b]) => s + b.cents, 0);
  return h`${monthNav()}
    <section class="fin-hero" aria-label="Resumo financeiro"><div class="fin-hero-top"><div><p class="fh-l">DISPONÍVEL AGORA</p><p class="fh-v ${bal < 0 ? 'neg' : ''}">${money(bal)}</p></div><div class="fin-hero-actions"><button class="btn sm" data-action="tx-new-in">${icon('plus', 16)}Receita</button><button class="btn sm primary" data-action="tx-new">${icon('plus', 16)}Despesa</button></div></div>${balanceSparkline()}
      <p class="fh-s">${cur ? h`Projeção das contas até o fim do mês: <b>${money(forecast)}</b>` : h`${cap(ymLabel(ym))}`}</p>
      <div class="fh-row"><div><span>Receitas lançadas</span><b>${money(st.inAll)}</b><small>${money(st.inPaid)} recebidas</small></div><div><span>Despesas lançadas</span><b>${money(st.outAll)}</b><small>${money(st.outPaid)} pagas · ${money(st.outPending)} pendentes · ${money(st.cardOut)} no cartão</small></div><div><span>Resultado</span><b>${money(st.inAll - st.outAll)}</b><small>no mês</small></div></div></section>
    ${finRitmo(ym, st, cur)}
    <div class="fin-overview-grid"><div class="fin-overview-primary">${pend.length ? h`<section class="card finance-attention"><div class="head"><div><p class="section-kicker">PRÓXIMOS COMPROMISSOS</p><h2>A pagar e a receber<i>.</i></h2></div><button class="btn ghost sm" data-action="fin-go" data-t="lancamentos" data-f="pendentes">Ver todos</button></div><ul class="list">${pend.slice(0, 5).map(finRow)}</ul></section>` : ''}
      <section class="card"><div class="head"><div><p class="section-kicker">COMPOSIÇÃO DO MÊS</p><h2>Despesas por categoria<i>.</i></h2></div><button class="btn ghost sm" data-action="fin-go" data-t="relatorios">Relatórios</button></div>
        ${cats.length ? categoryBars(cats, totOut) : empty('Sem despesas neste mês', 'Registre uma despesa para ver a divisão por categoria.', h`<button class="btn" data-action="tx-new">${icon('plus', 16)}Registrar despesa</button>`, 'pie')}</section></div>
      ${(bud.length || cards.length) ? h`<aside class="fin-overview-side">${bud.length ? h`<section class="card"><div class="head"><h2>Orçamento<i>.</i></h2><button class="btn ghost sm" data-action="fin-go" data-t="orcamento">Detalhes</button></div>${budBar(budSpent, budTot)}<p class="small muted">${money(budSpent)} de ${money(budTot)} nas categorias com limite</p></section>` : ''}
        ${cards.length ? h`<section class="card"><div class="head"><h2>Cartões<i>.</i></h2><button class="btn ghost sm" data-action="fin-go" data-t="contas">Ver cartões</button></div><ul class="list">${cards.map((c) => { const i = cardInfo(c); return h`<li>${catChip({ c: '#7c8fd4', i: 'card' })}<div class="grow"><div class="ttl">${accountDisplayName(c)}</div><span class="small muted">Compras no ciclo ${MESES_L[Number(i.ym.slice(5)) - 1]}${i.due ? ' · vence ' + shortDate(i.due) : ''}</span>${cardDueLabel(i.due)}</div><b>${money(i.total)}</b></li>`; })}</ul><p class="fine">Confira o valor e a data diretamente na fatura do banco.</p></section>` : ''}</aside>` : ''}</div>
    <section class="card finance-recent"><div class="head"><div><h2>Últimos lançamentos<i>.</i></h2><p class="small muted">Os mais recentes, com data e situação.</p></div><button class="btn ghost sm" data-action="fin-go" data-t="lancamentos">Ver todos</button></div>${recents.length ? h`<ul class="list">${recents.map((t) => finRow(t, { showDate: true }))}</ul>` : empty('Nada por aqui ainda', 'Toque em Lançamento para registrar o primeiro.', h`<button class="btn" data-action="tx-new">${icon('plus', 16)}Registrar lançamento</button>`, 'list')}</section>`;
}
const budBar = (spent, lim) => { const pc = lim ? Math.min(100, Math.round(spent / lim * 100)) : 0, cls = spent > lim ? 'over' : pc >= 80 ? 'near' : ''; return h`<div class="bar ${cls}" role="progressbar" aria-valuenow="${pc}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pc}%"></span></div>`; };

/* ---- Lançamentos ---- */
const FIN_FILTERS = [['todos', 'Todos'], ['out', 'Despesas'], ['in', 'Receitas'], ['tr', 'Transferências'], ['pendentes', 'Pendentes']];
function filteredTx() {
  const ym = ui.finMonth, f = ui.finFilter, q = norm(ui.finQ.trim());
  return S.finance.tx.filter((t) => {
    if (!t.date.startsWith(ym)) return false;
    if (f === 'pendentes' ? isPaid(t) : (f !== 'todos' && t.type !== f)) return false;
    if (ui.finCat && t.category !== ui.finCat) return false;
    if (ui.finAcc && t.accountId !== ui.finAcc && t.toAccountId !== ui.finAcc) return false;
    return !q || norm(t.desc || '').includes(q) || norm(t.category || '').includes(q);
  }).sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
}
function txListHtml() {
  const r = filteredTx();
  if (!r.length) {
    const filtered = !!(ui.finQ || ui.finAcc || ui.finFilter !== 'todos');
    return empty(
      'Nenhum lançamento aqui',
      filtered ? 'Troque os filtros para ver mais.' : 'Toque em Lançamento para registrar o primeiro deste mês.',
      filtered ? '' : h`<button class="btn" data-action="tx-new">${icon('plus', 16)}Registrar lançamento</button>`,
      filtered ? 'search' : 'list',
    );
  }
  const days = []; r.forEach((t) => { const l = days[days.length - 1]; if (l && l.d === t.date) l.items.push(t); else days.push({ d: t.date, items: [t] }); });
  return raw('<div style="display:flex;flex-direction:column;gap:14px">' + days.map((g) => { const net = g.items.reduce((s, t) => s + (t.type === 'in' ? t.cents : t.type === 'out' ? -t.cents : 0), 0); return h`<section class="grp"><h3 class="gh">${g.d === today() ? 'Hoje' : cap(longDate(g.d))}<span class="grow"></span><span class="gsum">${net ? h`${net > 0 ? '+' : '−'}${money(Math.abs(net))}` : ''}</span></h3><ul class="list">${g.items.map(finRow)}</ul></section>`.s; }).join('') + '</div>');
}
function finLanc() { return ui.finView === 'cal' ? h`${monthNav()}${finTools()}${finCal()}` : finLancList(); }
function finLancList() {
  const st = monthStats(ui.finMonth);
  return h`${monthNav()}${finTools()}
    <section class="card"><div class="scroll-x" role="group" aria-label="Filtrar lançamentos">${FIN_FILTERS.map(([k, l]) => h`<button class="chip" aria-pressed="${ui.finFilter === k}" data-action="fin-filter" data-f="${k}">${l}</button>`)}</div>
      <div class="row fin-filter-row"><label class="search"><span class="sr">Buscar lançamentos</span>${icon('search', 18)}<input type="search" id="fq" data-keep value="${ui.finQ}" placeholder="Buscar" data-input="fin-search"></label>
        <label style="flex:0 0 130px"><span class="sr">Filtrar por categoria</span><select data-change="fin-cat"><option value="">Categorias</option>${[...new Set([...catNames('out'), ...catNames('in')])].map((c) => h`<option class="expense-name" value="${c}" ${ui.finCat === c ? raw('selected') : ''}>${expenseTitle(c)}</option>`)}</select></label>
        <label style="flex:0 0 130px"><span class="sr">Filtrar por conta</span><select data-change="fin-acc"><option value="">Todas as contas</option>${S.finance.accounts.map((a) => h`<option class="user-value" value="${a.id}" ${ui.finAcc === a.id ? raw('selected') : ''}>${accountDisplayName(a)}</option>`)}</select></label></div>
      <p class="small muted">Receitas <b style="color:var(--ok)">${money(st.inAll)}</b> · Despesas <b>${money(st.outAll)}</b></p>
      <div class="row" style="justify-content:space-between"><button class="btn ghost sm" data-action="fin-csv">${icon('download', 16)}Exportar CSV</button></div>
      <div id="tx-results">${txListHtml()}</div></section>`;
}

/* ---- Contas e cartões ---- */
function financeAccountTypeSettings() {
  const settings = settingsView();
  return h`<form class="card finance-account-type-settings" data-form="settings-save" aria-labelledby="finance-account-types-title">
    <div class="settings-section-heading"><h2 id="finance-account-types-title">Tipos de conta<i>.</i></h2><p>Escolha os tipos disponíveis ao cadastrar contas e cartões. Os registros existentes não serão alterados.</p></div>
    <div class="chips" role="group" aria-label="Tipos de conta disponíveis">${Object.entries(ACCOUNT_TYPES).map(([key, label]) => h`<button type="button" class="chip" aria-pressed="${settings.accountTypes.includes(key)}" data-action="toggle-acc" data-v="${key}">${label}</button>`)}</div>
    ${settingsSaveButton()}
  </form>`;
}
function finContas() {
  const F = S.finance, accs = F.accounts.filter((a) => !isCredit(a)), cards = F.accounts.filter(isCredit);
  const debt = cards.reduce((s, c) => s + cardInfo(c).used, 0);
  return h`<section class="card flat"><div class="row" style="justify-content:space-between"><div><p class="small muted">Saldo das contas (sem cartões)</p><p class="fh-v ${netBalance() < 0 ? 'neg' : ''}">${money(netBalance())}</p></div>${cards.length ? h`<div style="text-align:right"><p class="small muted">Dívida nos cartões</p><b>${money(debt)}</b></div>` : ''}</div></section>
    <div class="head"><h2>Contas<i>.</i></h2><button class="btn sm" data-action="acct-new">${icon('plus', 16)}Nova conta</button></div>
    ${financeAccountTypeSettings()}
    ${accs.length ? h`<ul class="cards">${accs.map((a) => { const balance = accBalance(a), bankName = a.bank === OTHER_BANK ? 'outro banco / não listado' : Object.hasOwn(BANKS, a.bank) ? BANKS[a.bank].name : a.bank, name = accountDisplayName(a); return h`<li><button class="acc" data-action="acct-edit" data-id="${a.id}" aria-label="Editar conta ${name}${bankName ? ', ' + bankName : ''}, ${balance < 0 ? 'saldo negativo de ' + brl(Math.abs(balance)) : 'saldo ' + brl(balance)}">${accountChip(a)}<span class="grow"><span class="ttl">${name}</span><span class="small muted">${ACCOUNT_TYPES[a.type] || a.type}${bankName ? h` · <span class="user-value">${bankName}</span>` : ''}</span></span><b class="${balance < 0 ? 'neg' : ''}">${money(balance)}</b></button></li>`; })}</ul>` : h`<div class="card">${empty('Nenhuma conta ainda', 'Cadastre uma conta, a carteira ou a poupança. O aurora não se conecta a bancos: tudo é digitado por você.', h`<button class="btn primary" data-action="acct-new">Criar conta</button>`, 'wallet')}</div>`}
    ${cards.length ? h`<div class="head"><h2>Cartões de crédito<i>.</i></h2></div><ul class="cards">${cards.map((c) => { const i = cardInfo(c), pc = c.limitCents ? Math.min(100, Math.round(i.used / c.limitCents * 100)) : 0, bankName = c.bank === OTHER_BANK ? 'outro banco / não listado' : Object.hasOwn(BANKS, c.bank) ? BANKS[c.bank].name : c.bank, name = accountDisplayName(c); return h`<li class="cc"><div class="cc-top">${c.bank ? accountChip(c) : catChip({ c: '#7c8fd4', i: 'card' })}<span class="grow"><span class="ttl">${name}</span><span class="small muted">${bankName ? h`<span class="user-value">${bankName}</span> · ` : ''}${c.closingDay ? 'Fecha dia ' + c.closingDay : ''}${c.dueDay ? ' · vence dia ' + c.dueDay : ''}</span>${cardDueLabel(i.due)}</span><button class="ibtn" data-action="acct-edit" data-id="${c.id}" aria-label="Editar cartão ${name}${bankName ? ', ' + bankName : ''}">${icon('pencil', 18)}</button></div>
        <div class="cc-inv"><span class="small muted">Compras no ciclo ${MESES_L[Number(i.ym.slice(5)) - 1]}${i.due ? ' · vence ' + shortDate(i.due) : ''}</span><b class="cc-v">${money(i.total)}</b></div>
        ${c.limitCents ? h`<div class="bar ${pc >= 100 ? 'over' : pc >= 80 ? 'near' : ''}" role="progressbar" aria-valuenow="${pc}" aria-valuemin="0" aria-valuemax="100" aria-label="Limite usado"><span style="width:${pc}%"></span></div><p class="small muted">Usado ${money(i.used)} de ${money(c.limitCents)} · disponível ${money(i.avail)}</p>` : ''}
        <button class="btn sm" data-action="pay-inv" data-id="${c.id}" ${i.used > 0 && accs.length ? '' : raw('disabled')}>Pagar fatura</button></li>`; })}</ul>` : ''}`;
}

/* ---- Orçamento e objetivos ---- */
function finOrc() {
  const F = S.finance, ym = ui.finMonth, st = monthStats(ym), spent = Object.fromEntries(byCategory(st.tx, 'out'));
  const names = [...new Set([...catNames('out'), ...Object.keys(spent), ...Object.keys(F.budgets)])].filter((n) => n !== 'Estudos' || spent[n] || F.budgets[n]);
  const rows = names.map((n) => ({ n, sp: spent[n] || 0, lim: (F.budgets[n] || {}).cents || 0 })).sort((a, b) => (b.lim > 0) - (a.lim > 0) || b.sp - a.sp);
  const limited = rows.filter((r) => r.lim > 0), tl = limited.reduce((s, r) => s + r.lim, 0), ts = limited.reduce((s, r) => s + r.sp, 0);
  return h`${monthNav()}
    <section class="card"><div class="head"><h2>Limites do mês<i>.</i></h2><button class="btn ghost sm" data-action="category-manager">Gerenciar categorias</button></div>
      ${limited.length ? h`<div><div class="row" style="justify-content:space-between"><b>${money(ts)}</b><span class="small muted">de ${money(tl)}</span></div>${budBar(ts, tl)}<p class="small ${ts > tl ? 'err' : 'muted'}" style="margin-top:6px">${ts > tl ? h`Passou ${money(ts - tl)} do limite total.` : h`Restam ${money(tl - ts)} nas categorias com limite.`}</p></div>` : h`<p class="small muted">Defina um limite mensal para as categorias em que quer controlar os gastos. Toque em uma categoria abaixo.</p>`}
      <ul class="list budget-list">${rows.map((r) => { const m = outMeta(r.n), over = r.lim && r.sp > r.lim; return h`<li><button class="fr-main" data-action="budget-edit" data-c="${r.n}" aria-label="Definir limite de ${r.n}">${catChip(m)}<span class="grow"><span class="ttl expense-name">${expenseTitle(r.n)}</span>${r.lim ? h`<span class="meta2">${money(r.sp)} de ${money(r.lim)}${over ? h` · <span class="m-bad">acima em ${money(r.sp - r.lim)}</span>` : h` · restam ${money(r.lim - r.sp)}`}</span>${budBar(r.sp, r.lim)}` : h`<span class="meta2">${r.sp ? h`${money(r.sp)} gastos · ` : ''}sem limite</span>`}</span>${icon('chevRight', 16)}</button></li>`; })}</ul></section>
    <section class="card"><div class="head"><h2>Objetivos<i>.</i></h2><button class="btn sm" data-action="goal-new">${icon('plus', 16)}Novo objetivo</button></div>
      ${F.goals.length ? h`<ul class="list">${F.goals.map((g) => { const pc = g.targetCents ? Math.min(100, Math.round(g.savedCents / g.targetCents * 100)) : 0; return h`<li style="align-items:flex-start"><div class="grow"><div class="ttl">${g.name}${g.sample ? h` <span class="badge">Exemplo</span>` : ''}</div><div class="bar" role="progressbar" aria-valuenow="${pc}" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso de ${g.name}" style="margin:8px 0 4px"><span style="width:${pc}%"></span></div><span class="small muted">${money(g.savedCents)} de ${money(g.targetCents)} · ${pc}%${g.deadline ? ' · até ' + shortDate(g.deadline) : ''}</span></div><button class="btn sm" data-action="goal-dep" data-id="${g.id}">Guardar</button><button class="ibtn" data-action="goal-del" data-id="${g.id}" aria-label="Excluir objetivo ${g.name}">${icon('trash', 18)}</button></li>`; })}</ul>` : empty('Nenhum objetivo ainda', 'Crie um objetivo, como uma viagem ou reserva de emergência, e acompanhe quanto já guardou.', h`<button class="btn" data-action="goal-new">${icon('plus', 16)}Criar primeiro objetivo</button>`, 'target')}</section>`;
}

/* ---- Relatórios ---- */
function finRel() {
  const ym = ui.finMonth, kind = ui.repKind, st = monthStats(ym), list = byCategory(st.tx, kind), total = list.reduce((s, [, v]) => s + v, 0);
  const col = (n) => kind === 'out' ? outMeta(n).c : catMeta({ type: 'in', category: n }).c;
  const months = Array.from({ length: 6 }, (_, i) => { const m = shiftMonth(ym, i - 5), s = monthStats(m); return { l: MESES[Number(m.slice(5)) - 1], i: s.inAll, o: s.outAll }; });
  const avgOut = Math.round(months.reduce((s, m) => s + m.o, 0) / 6);
  return h`${monthNav()}
    <section class="card"><div class="seg" role="group" aria-label="Tipo"><button type="button" aria-pressed="${kind === 'out'}" data-action="rep-kind" data-k="out">Despesas</button><button type="button" aria-pressed="${kind === 'in'}" data-action="rep-kind" data-k="in">Receitas</button></div>
      ${list.length ? h`<div class="donut-row"><div class="donut-w">${donut(list.map(([n, v]) => ({ v, c: col(n) })), total, (kind === 'out' ? 'Despesas' : 'Receitas') + ' do mês por categoria')}<div class="dc"><b>${money(total)}</b><span>${kind === 'out' ? 'gastos' : 'recebidos'}</span></div></div></div>
        <ul class="list">${list.map(([n, v]) => h`<li><span class="sw" style="background:${col(n)}"></span><span class="grow ttl ${kind === 'out' ? 'expense-name' : ''}">${kind === 'out' ? expenseTitle(n) : n}</span><span class="small muted">${Math.round(v / total * 100)}%</span><b>${money(v)}</b></li>`)}</ul>` : empty(kind === 'out' ? 'Sem despesas neste mês' : 'Sem receitas neste mês', 'Registre lançamentos para ver o relatório.', h`<button class="btn" data-action="tx-new">${icon('plus', 16)}Registrar lançamento</button>`, kind === 'out' ? 'pie' : 'wallet')}</section>
    ${finCompare()}
    <section class="card"><h2>Últimos 6 meses<i>.</i></h2>${flowChart(months)}<p class="fine"><span class="lg" style="background:var(--ok)"></span>receitas <span class="lg" style="background:var(--bad)"></span>despesas</p><p class="small muted">Média de despesas: <b>${money(avgOut)}</b> por mês.</p></section>`;
}

function viewFinancas() {
  const g = gate('finances', 'Finanças'); if (g) return h`${areaNav('financas')}${pageTitle('Finanças')}${g}`;
  const panel = { resumo: finResumo, lancamentos: finLanc, contas: finContas, orcamento: finOrc, relatorios: finRel }[ui.finTab] || finResumo;
  const noAcc = !S.finance.accounts.length;
  const createAction = noAcc ? '' : h`<button class="btn primary finance-page-action" data-action="tx-new">${icon('plus', 18)}Novo lançamento</button>`;
  return h`${areaNav('financas')}${pageTitle('Finanças', createAction)}
    ${noAcc ? h`<div class="fin-section-content"><section class="card guided-empty finance-guided-empty"><span class="guided-empty-mark">${icon('wallet', 24)}</span><div class="guided-empty-copy"><span>PRIMEIRO PASSO</span><h2>Comece por uma conta<i>.</i></h2><p>Cadastre a conta, carteira ou poupança onde seu dinheiro fica. Depois, receitas e despesas passam a aparecer no seu resumo.</p></div><ol class="guided-empty-steps"><li class="is-current"><b>1</b><span>Cadastre uma conta</span></li><li><b>2</b><span>Registre um lançamento</span></li><li><b>3</b><span>Acompanhe seu mês</span></li></ol><button class="btn primary" data-action="acct-new">${icon('plus', 18)}Criar primeira conta</button></section>${financeAccountTypeSettings()}</div>` : h`<div class="fin-section-content">${finSectionPicker()}${panel()}</div>${fab()}<div class="fab-clearance" aria-hidden="true"></div>`}`;
}

/* ========== Diálogos de Finanças ========== */
const moneyIn = (c) => (c ? (c / 100).toFixed(2).replace('.', ',') : '');
function newTxDlg(kind = 'out') {
  const accs = S.finance.accounts, first = accs.find((a) => !isCredit(a)) || accs[0];
  dlgOpen('tx', { kind, amount: '', desc: '', category: kind === 'in' ? catNames('in')[0] : catNames('out')[0], accountId: first ? first.id : '', toAccountId: (accs.find((a) => a.id !== (first || {}).id) || {}).id || '', date: today(), paid: true, repeat: 'none', times: '2' });
}
function dlgTx() {
  const d = ui.dlg.d, accs = S.finance.accounts, edit = !!d.id, tr = d.kind === 'tr', acc = accById(d.accountId);
  const kinds = [['out', 'Despesa'], ['in', 'Receita'], ['tr', 'Transferência']];
  const cats = catNames(d.kind === 'in' ? 'in' : 'out'), catList = cats.includes(d.category) || d.category === '__new' ? cats : [d.category, ...cats];
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">${edit ? 'Editar lançamento' : 'Novo lançamento'}<i>.</i></h2>${closeBtn}</div>
    ${d.recId && recById(d.recId) ? h`<div class="notice">${icon('repeat', 18)}<span class="small grow">Faz parte de uma fixa mensal. Mudar aqui afeta só este mês.</span><button type="button" class="btn sm" data-action="rec-edit" data-id="${d.recId}">Editar fixa</button></div>` : ''}
    <div class="seg" role="group" aria-label="Tipo de lançamento">${kinds.map(([k, l]) => h`<button type="button" aria-pressed="${d.kind === k}" data-action="tx-kind" data-k="${k}">${l}</button>`)}</div>
    <form id="dlgform" class="form" data-form="dlg-tx">
      ${dlgField(h`Valor (<span class="money">R$</span>)`, h`<input id="f0" class="amt-in" type="text" inputmode="decimal" data-dlg="amount" value="${d.amount}" placeholder="0,00" required autocomplete="off">`, 'full')}
      ${dlgField('Descrição', h`<input type="text" data-dlg="desc" value="${d.desc}" maxlength="80" placeholder="${tr ? 'Ex.: Reserva do mês' : 'Ex.: Mercado'}" autocomplete="off">`, 'full')}
      ${tr ? '' : dlgField('Categoria', h`<select data-dlg="category">${catList.map((c) => h`<option class="expense-name" value="${c}" ${c === d.category ? raw('selected') : ''}>${expenseTitle(c)}</option>`)}<option value="__new" ${d.category === '__new' ? raw('selected') : ''}>＋ Nova categoria…</option></select>`, 'full')}${!tr && d.category === '__new' ? dlgField('Nome da nova categoria', h`<input type="text" data-dlg="newName" value="${d.newName || ''}" maxlength="30" placeholder="Ex.: Pets" autocomplete="off">`, 'full') : ''}
      ${dlgField(tr ? 'Sai de' : 'Conta', h`<select data-dlg="accountId">${accs.map((a) => h`<option class="user-value" value="${a.id}" ${a.id === d.accountId ? raw('selected') : ''}>${accountDisplayName(a)}</option>`)}</select>`)}
      ${tr ? dlgField('Vai para', h`<select data-dlg="toAccountId">${accs.filter((a) => a.id !== d.accountId).map((a) => h`<option class="user-value" value="${a.id}" ${a.id === d.toAccountId ? raw('selected') : ''}>${accountDisplayName(a)}</option>`)}</select>`) : dlgField('Data', h`<input type="date" data-dlg="date" value="${d.date}">`)}
      ${tr ? dlgField('Data', h`<input type="date" data-dlg="date" value="${d.date}">`, 'full') : ''}
      ${!tr && !isCredit(acc) ? h`<label class="row full" style="gap:12px;min-height:44px"><input type="checkbox" data-dlg="paid" ${d.paid ? raw('checked') : ''}><span class="small"><b>${d.kind === 'in' ? 'Já recebi' : 'Já paguei'}</b><br><span class="muted">${d.kind === 'in' ? 'Desmarque para deixar como "a receber".' : 'Desmarque para deixar como "a pagar".'}</span></span></label>` : ''}
      ${!edit && !tr ? h`${dlgField('Repetir', h`<select data-dlg="repeat"><option value="none" ${d.repeat === 'none' ? raw('selected') : ''}>Não repetir</option><option value="parcel" ${d.repeat === 'parcel' ? raw('selected') : ''}>Parcelado</option><option value="fixed" ${d.repeat === 'fixed' ? raw('selected') : ''}>Fixa mensal</option></select>`)}${d.repeat === 'parcel' ? dlgField('Parcelas', h`<input type="number" data-dlg="times" min="2" max="60" value="${d.times}" inputmode="numeric">`) : ''}${d.repeat !== 'none' ? h`<p class="fine full">${d.repeat === 'parcel' ? 'O valor total é dividido igualmente entre as parcelas, uma por mês.' : 'Criada todo mês automaticamente, no mesmo dia. Edite ou pause em Fixas, na aba Lançamentos.'}</p>` : ''}` : ''}
    </form>`,
    h`${edit ? h`<button class="btn danger back" data-action="tx-del-dlg">${icon('trash', 18)}</button>` : h`<button class="btn back" data-action="dlg-close">Cancelar</button>`}<button class="btn primary" type="submit" form="dlgform">${edit ? 'Salvar' : 'Adicionar'}</button>`);
}
function dlgCategoryManager() {
  const categoryGroup = (kind, label) => h`<section class="category-manager-group">
    <div class="head"><h3>${label}</h3><button type="button" class="btn sm" data-action="category-new" data-kind="${kind}">${icon('plus', 16)}Adicionar</button></div>
    <ul class="list category-manager-list">${listArr(kind).map((category) => h`<li>${catChip(catInfo(kind, category.name))}<span class="grow ttl">${kind === 'out' ? expenseTitle(category.name) : category.name}</span></li>`)}</ul>
  </section>`;
  return dlgWrap(h`<div class="head"><div><h2 id="dt">Gerenciar categorias<i>.</i></h2><p class="small muted">Organize as categorias usadas em lançamentos e limites. Os registros existentes não serão alterados.</p></div>${closeBtn}</div>
    ${categoryGroup('out', 'Despesas')}
    ${categoryGroup('in', 'Receitas')}`,
    h`<button type="button" class="btn" data-action="dlg-close">Fechar</button>`);
}
function dlgCategoryNew() {
  const kind = ui.dlg.d.kind;
  const label = kind === 'in' ? 'receita' : 'despesa';
  return dlgWrap(h`<div class="head"><div><h2 id="dt">Nova categoria de ${label}<i>.</i></h2><p class="small muted">Ela ficará disponível nos próximos lançamentos.</p></div>${closeBtn}</div>
    <form id="dlgform" class="form" data-form="dlg-category">
      ${dlgField('Nome da categoria', h`<input id="f0" type="text" data-dlg="name" value="${ui.dlg.d.name || ''}" maxlength="30" placeholder="${kind === 'in' ? 'Ex.: Venda de itens' : 'Ex.: Pets'}" required autocomplete="off">`, 'full')}
    </form>`,
    h`<button type="button" class="btn back" data-action="category-manager">Voltar</button><button type="submit" class="btn primary" form="dlgform">Adicionar</button>`);
}
function dlgAccount() {
  const d = ui.dlg.d, edit = !!d.id, types = Object.entries(ACCOUNT_TYPES);
  const bankOption = (key, name) => {
    const logo = key && Object.hasOwn(BANKS, key)
      ? accountChip({ bank: key, type: 'checking' })
      : catChip({ c: '#5fa68a', i: 'bank' });
    return h`<label class="bank-choice"><input type="radio" name="account-bank" data-dlg="bank" value="${key}" ${d.bank === key ? raw('checked') : ''}><span class="bank-choice-icon">${logo}</span><span class="bank-choice-name">${name}</span></label>`;
  };
  const bankOptions = [
    ...Object.entries(BANKS).map(([key, bank]) => [key, bank.name]),
    ['', 'Não informar'],
    [OTHER_BANK, 'Outro / não listado'],
    ...(d.bank && d.bank !== OTHER_BANK && !Object.hasOwn(BANKS, d.bank) ? [[d.bank, d.bank]] : []),
  ];
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">${edit ? 'Editar conta' : 'Nova conta'}<i>.</i></h2>${closeBtn}</div>
    <form id="dlgform" class="form" data-form="dlg-account">
      ${dlgField('Nome da conta', h`<input id="f0" type="text" data-dlg="name" value="${d.name}" maxlength="40" required placeholder="Ex.: Nubank 1" autocomplete="off">`, 'full')}
      <fieldset class="f full bank-field"><legend class="f-label">Banco ou instituição</legend><div class="bank-picker" role="radiogroup" aria-label="Banco ou instituição">${bankOptions.map(([key, name]) => bankOption(key, name))}</div></fieldset>
      <p class="small muted full">O nome da conta pode ser personalizado. Os logotipos identificam as instituições; o Aurora não se conecta a bancos.</p>
      ${dlgField('Tipo', h`<select data-dlg="type">${types.map(([k, v]) => h`<option value="${k}" ${k === d.type ? raw('selected') : ''}>${v}</option>`)}</select>`)}
      ${dlgField(edit ? h`Saldo atual (<span class="money">R$</span>)` : d.type === 'credit' ? 'Saldo inicial (dívida em aberto: negativo)' : h`Saldo inicial (<span class="money">R$</span>)`, h`<input type="text" inputmode="decimal" data-dlg="balance" value="${d.balance}" placeholder="0,00">`)}
      ${d.type === 'credit' ? h`${dlgField(h`Limite (<span class="money">R$</span>)`, h`<input type="text" inputmode="decimal" data-dlg="limit" value="${d.limit}" placeholder="0,00">`, 'full')}${dlgField('Dia de fechamento', h`<input type="number" min="1" max="31" data-dlg="closing" value="${d.closing}" inputmode="numeric">`)}${dlgField('Dia de vencimento', h`<input type="number" min="1" max="31" data-dlg="due" value="${d.due}" inputmode="numeric">`)}` : ''}
    </form>`,
    h`${edit ? h`<button class="btn danger back" data-action="acct-del" aria-label="Excluir conta">${icon('trash', 18)}</button>` : h`<button class="btn back" data-action="dlg-close">Cancelar</button>`}<button class="btn primary" type="submit" form="dlgform">Salvar</button>`);
}
function dlgAccountDelete() {
  const d = ui.dlg.d, a = accById(d.id);
  if (!a) return dlgWrap(h`<div class="head"><h2 id="dt">Conta não encontrada<i>.</i></h2>${closeBtn}</div><p class="small muted">A conta já não está disponível.</p>`, h`<button class="btn" data-action="dlg-close">Fechar</button>`);
  const txCount = S.finance.tx.filter((t) => t.accountId === a.id || t.toAccountId === a.id).length;
  const recurringCount = recList().filter((r) => r.accountId === a.id).length;
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Excluir conta?<i>.</i></h2>${closeBtn}</div>
    <p class="small"><span class="user-value">${accountDisplayName(a)}</span>: esta ação também excluirá ${txCount} ${plural(txCount, 'lançamento', 'lançamentos')} e ${recurringCount} ${plural(recurringCount, 'lançamento fixo', 'lançamentos fixos')} associados.</p>
    <p class="notice warn" role="alert">Confirme apenas se deseja remover a conta e o histórico associado. Exporte um backup antes, se precisar preservar esses dados.</p>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn danger" data-action="acct-del-confirm">Excluir conta e dados</button>`);
}
function dlgBudget() {
  const d = ui.dlg.d;
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Limite de <span class="expense-name">${expenseTitle(d.cat)}</span><i>.</i></h2>${closeBtn}</div>
    <p class="small muted">Quanto você quer gastar por mês nesta categoria? O Aurora avisa quando chegar perto.</p>
    ${d.confirmClear ? h`<p class="notice warn" role="alert">O limite desta categoria será removido. Confirme para continuar.</p>` : ''}
    <form id="dlgform" class="form" data-form="dlg-budget">${dlgField(h`Limite mensal (<span class="money">R$</span>)`, h`<input id="f0" class="amt-in" type="text" inputmode="decimal" data-dlg="limit" value="${d.limit}" placeholder="0,00">`, 'full')}</form>`,
    h`${d.confirmClear ? h`<button type="button" class="btn back" data-action="budget-clear-cancel">Cancelar remoção</button><button type="button" class="btn danger" data-action="budget-clear">Confirmar remoção</button>` : h`${d.limit ? h`<button type="button" class="btn back" data-action="budget-clear">Remover limite</button>` : h`<button type="button" class="btn back" data-action="dlg-close">Cancelar</button>`}<button class="btn primary" type="submit" form="dlgform">Salvar</button>`}`);
}
function dlgGoal() {
  const d = ui.dlg.d;
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Novo objetivo<i>.</i></h2>${closeBtn}</div>
    <form id="dlgform" class="form" data-form="dlg-goal">${dlgField('Nome', h`<input id="f0" type="text" data-dlg="name" value="${d.name}" maxlength="50" required placeholder="Ex.: Viagem, reserva de emergência">`, 'full')}${dlgField(h`Valor do objetivo (<span class="money">R$</span>)`, h`<input type="text" inputmode="decimal" data-dlg="target" value="${d.target}" placeholder="0,00" required>`)}${dlgField(h`Já guardado (<span class="money">R$</span>)`, h`<input type="text" inputmode="decimal" data-dlg="saved" value="${d.saved}" placeholder="0,00">`)}${dlgField('Prazo (opcional)', h`<input type="date" data-dlg="deadline" value="${d.deadline}">`, 'full')}</form>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary" type="submit" form="dlgform">Criar objetivo</button>`);
}
function dlgDeposit() {
  const d = ui.dlg.d, g = S.finance.goals.find((x) => x.id === d.id);
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Guardar em <span class="user-value">${g ? g.name : 'objetivo'}</span><i>.</i></h2>${closeBtn}</div>
    <p class="small muted">Para retirar, informe um valor negativo.</p>
    <form id="dlgform" class="form" data-form="dlg-deposit">${dlgField(h`Valor (<span class="money">R$</span>)`, h`<input id="f0" class="amt-in" type="text" inputmode="decimal" data-dlg="amount" value="${d.amount}" placeholder="0,00" required>`, 'full')}</form>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary" type="submit" form="dlgform">Confirmar</button>`);
}
function dlgPayInv() {
  const d = ui.dlg.d, card = accById(d.cardId), srcs = S.finance.accounts.filter((a) => !isCredit(a));
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Pagar fatura<i>.</i></h2>${closeBtn}</div>
    <p class="small muted">${card ? h`<span class="user-value">${accountDisplayName(card)}</span>` : ''}: o pagamento sai da conta escolhida e reduz o valor em aberto do cartão.</p>
    <form id="dlgform" class="form" data-form="dlg-payinv">${dlgField(h`Valor (<span class="money">R$</span>)`, h`<input id="f0" class="amt-in" type="text" inputmode="decimal" data-dlg="amount" value="${d.amount}" required>`, 'full')}${dlgField('Pagar com', h`<select data-dlg="from">${srcs.map((a) => h`<option class="user-value" value="${a.id}" ${a.id === d.from ? raw('selected') : ''}>${accountDisplayName(a)} · ${money(accBalance(a))}</option>`)}</select>`, 'full')}</form>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary" type="submit" form="dlgform">Pagar</button>`);
}
function dlgTxDel() {
  const d = ui.dlg.d, t = S.finance.tx.find((x) => x.id === d.id) || {}, g = S.finance.tx.filter((x) => x.groupId === d.gid), after = g.filter((x) => x.date >= (t.date || ''));
  if (!d.gid) return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Excluir lançamento?<i>.</i></h2>${closeBtn}</div>
    <p class="small"><span class="${t.type === 'out' ? 'expense-name' : 'user-value'}">${t.type === 'out' ? expenseTitle(t.desc || t.category || 'Este lançamento') : t.desc || t.category || 'Este lançamento'}</span> · ${t.date || ''} · ${t.cents ? money(t.cents) : ''}</p>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn danger" data-action="txdel-do" data-k="one">Excluir</button>`);
  const opt = (k, title, sub) => h`<button type="button" class="mrow" data-action="txdel-do" data-k="${k}"><span class="mk">${icon('trash', 18)}</span><span class="grow"><b>${title}</b><small>${sub}</small></span></button>`;
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Excluir qual parte?<i>.</i></h2>${closeBtn}</div><p class="small muted">Este lançamento faz parte de uma série de ${g.length} (parcelas ou fixa mensal).</p>
    <div class="more">${opt('one', 'Só este', '1 lançamento')}${opt('next', 'Este e os próximos', after.length + ' lançamentos')}${opt('all', 'Toda a série', g.length + ' lançamentos')}</div>`, h`<button class="btn" data-action="dlg-close">Cancelar</button>`);
}
Object.assign(DLG, { txdel: dlgTxDel, tx: dlgTx, 'category-manager': dlgCategoryManager, 'category-new': dlgCategoryNew, account: dlgAccount, acctdelete: dlgAccountDelete, budget: dlgBudget, goal: dlgGoal, deposit: dlgDeposit, payinv: dlgPayInv });

/* ========== Ações e formulários de Finanças ========== */
const F_ = () => S.finance;
Object.assign(ACTIONS, {
  'fin-tab': (el) => {
    if (!FIN_TABS.some(([key]) => key === el.dataset.t)) { console.error('Aurora: seção de Finanças inválida.', el.dataset.t); return; }
    ui.finTab = el.dataset.t;
    render();
  },
  'fin-go': (el) => { ui.finTab = el.dataset.t; if (el.dataset.f) ui.finFilter = el.dataset.f; render(); window.scrollTo(0, 0); },
  'fin-filter': (el) => { ui.finFilter = el.dataset.f; render(); },
  'fin-month': (el) => { const n = Number(el.dataset.n); ui.finMonth = n === 0 ? today().slice(0, 7) : shiftMonth(ui.finMonth, n); render(); },
  'rep-kind': (el) => { ui.repKind = el.dataset.k; render(); },
  'tx-new': () => newTxDlg('out'),
  'tx-new-in': () => newTxDlg('in'),
  'tx-kind': (el) => { const d = ui.dlg.d, k = el.dataset.k; if (d.kind === k) return; d.kind = k; d.category = k === 'in' ? catNames('in')[0] : catNames('out')[0]; if (k === 'tr' && (!d.toAccountId || d.toAccountId === d.accountId)) d.toAccountId = (S.finance.accounts.find((a) => a.id !== d.accountId) || {}).id || ''; render(); },
  'edit-tx': (el) => { const t = S.finance.tx.find((x) => x.id === el.dataset.id); if (t) dlgOpen('tx', { id: t.id, kind: t.type, amount: moneyIn(t.cents), desc: t.desc || '', category: t.category || catNames('out')[0], accountId: t.accountId, toAccountId: t.toAccountId || '', date: t.date, paid: isPaid(t), repeat: 'none', times: '2', recId: t.recId || '' }); },
  'tx-paid': (el) => { const t = S.finance.tx.find((x) => x.id === el.dataset.id); if (!t) return; t.paid = !isPaid(t); commit('finance'); if (t.paid) completionFeedback(`.fr[data-k="${t.id}"]`); toast(t.paid ? (t.type === 'in' ? 'Marcado como recebido.' : 'Marcado como pago.') : 'Voltou para pendente.', () => { t.paid = !t.paid; commit('finance'); }); },
  'tx-del-dlg': () => { const cur = S.finance.tx.find((x) => x.id === ui.dlg.d.id); if (!cur) return dlgClose(); dlgOpen('txdel', { id: cur.id, ...(cur.groupId && S.finance.tx.filter((x) => x.groupId === cur.groupId).length > 1 ? { gid: cur.groupId } : {}) }); },
  'txdel-do': (el) => { const d = ui.dlg.d, t = S.finance.tx.find((x) => x.id === d.id); if (!t) return dlgClose(); const prev = S.finance.tx.slice(), k = el.dataset.k;
    S.finance.tx = S.finance.tx.filter((x) => (k === 'one' ? x.id !== d.id : k === 'next' ? !(x.groupId === d.gid && x.date >= t.date) : x.groupId !== d.gid)); const n = prev.length - S.finance.tx.length; ui.dlg = null; commit('finance'); toast(`${n} ${plural(n, 'lançamento excluído', 'lançamentos excluídos')}.`, () => { S.finance.tx = prev; commit('finance'); }); },
  'category-manager': () => dlgOpen('category-manager', {}),
  'category-new': (el) => { const kind = el.dataset.kind; if (kind !== 'out' && kind !== 'in') return toast('Escolha um tipo de categoria válido.'); dlgOpen('category-new', { kind, name: '' }); },
  'fin-csv': () => finCsv(),
  'acct-new': () => dlgOpen('account', { name: '', bank: '', type: (S.settings.accountTypes[0] || 'checking'), balance: '', limit: '', closing: '', due: '' }),
  'acct-edit': (el) => { const a = accById(el.dataset.id); if (a) dlgOpen('account', { id: a.id, name: accountDisplayName(a), bank: a.bank || '', type: a.type, balance: moneyIn(accBalance(a)), cur0: accBalance(a), limit: moneyIn(a.limitCents), closing: a.closingDay || '', due: a.dueDay || '' }); },
  'acct-del': () => { const a = accById(ui.dlg.d.id); if (a) dlgOpen('acctdelete', { id: a.id }); },
  'acct-del-confirm': () => { const a = accById(ui.dlg.d.id); if (!a) return dlgClose(); const prev = JSON.parse(JSON.stringify(S.finance)); S.finance.accounts = S.finance.accounts.filter((x) => x.id !== a.id); S.finance.tx = S.finance.tx.filter((x) => x.accountId !== a.id && x.toAccountId !== a.id); S.finance.recurring = (S.finance.recurring || []).filter((r) => r.accountId !== a.id); ui.dlg = null; commit('finance'); toast(h`Conta <span class="user-value">${accountDisplayName(a)}</span> e lançamentos associados excluídos.`, () => { S.finance = prev; commit('finance'); }); },
  'budget-edit': (el) => { const c = el.dataset.c, b = S.finance.budgets[c]; dlgOpen('budget', { cat: c, limit: b ? moneyIn(b.cents) : '' }); },
  'budget-clear': () => {
    const d = ui.dlg.d;
    if (!d.confirmClear) { d.confirmClear = true; render(); return; }
    delete S.finance.budgets[d.cat];
    ui.dlg = null;
    commit('finance');
    toast('Limite removido.');
  },
  'budget-clear-cancel': () => { ui.dlg.d.confirmClear = false; render(); },
  'goal-new': () => dlgOpen('goal', { name: '', target: '', saved: '', deadline: '' }),
  'goal-dep': (el) => dlgOpen('deposit', { id: el.dataset.id, amount: '' }),
  'goal-del': (el) => {
    const goal = S.finance.goals.find((item) => item.id === el.dataset.id);
    if (!goal) return;
    if (ui.confirmedAction !== 'goal-del') return requestActionConfirmation('goal-del', { id: goal.id }, 'Excluir objetivo?', `O objetivo "${goal.name}" será excluído.`, 'Excluir objetivo');
    const i = S.finance.goals.findIndex((item) => item.id === goal.id);
    if (i < 0) return;
    const [removed] = S.finance.goals.splice(i, 1);
    commit('finance');
    toast('Objetivo excluído.', () => { S.finance.goals.splice(i, 0, removed); commit('finance'); });
  },
  'pay-inv': (el) => { const c = accById(el.dataset.id), i = cardInfo(c), from = S.finance.accounts.find((a) => !isCredit(a)); if (c && from) dlgOpen('payinv', { cardId: c.id, amount: moneyIn(Math.min(i.total || i.used, i.used) || i.used), from: from.id }); },
});
Object.assign(FORMS, {
  'dlg-tx': () => {
    const d = ui.dlg.d, cents = parseMoney(d.amount), tr = d.kind === 'tr', acc = accById(d.accountId);
    if (!(cents > 0)) return toast('Informe um valor maior que zero.');
    if (!['out', 'in', 'tr'].includes(d.kind)) return toast('Escolha um tipo de lançamento válido.');
    if (!tr && !resolveNew(d.kind === 'in' ? 'in' : 'out', d, 'category')) return;
    if (!acc) return toast('Escolha uma conta.');
    if (tr && (!d.toAccountId || d.toAccountId === d.accountId)) return toast('Escolha duas contas diferentes.');
    if (!isDay(d.date)) return toast('Informe a data.');
    if (!tr && !isCredit(acc) && d.date > today() && d.paid) return toast('Para um lançamento futuro, desmarque a opção de pagamento realizado.');
    if (!d.id && d.repeat === 'parcel' && (!Number.isInteger(Number(d.times)) || Number(d.times) < 2 || Number(d.times) > 60)) return toast('Informe entre 2 e 60 parcelas.');
    const base = { type: d.kind, accountId: d.accountId, category: tr ? 'Transferência' : d.category, desc: d.desc.trim().slice(0, 80) };
    if (tr) base.toAccountId = d.toAccountId;
    const paid = tr || isCredit(acc) ? true : !!d.paid;
    if (d.id) { const t = S.finance.tx.find((x) => x.id === d.id); if (!t) return dlgClose(); Object.assign(t, base, { cents, date: d.date, paid }); if (!tr) delete t.toAccountId; ui.finMonth = d.date.slice(0, 7); ui.dlg = null; commit('finance'); return toast('Lançamento atualizado.'); }
    if (d.repeat === 'fixed' && !tr) {
      const r = { id: newId(), type: d.kind, accountId: d.accountId, category: base.category, desc: base.desc, cents, day: pk(d.date).getDate(), startYM: d.date.slice(0, 7), lastYM: null, firstPaid: paid };
      recList().push(r); genRecurring(); ui.finMonth = d.date.slice(0, 7); ui.dlg = null; commit('finance'); toast('Fixa criada. Os próximos meses aparecem sozinhos.'); return;
    }
    const n = d.repeat === 'none' || tr ? 1 : clamp(Math.round(num(d.times)) || 2, 2, 60), gid = n > 1 ? newId() : undefined;
    for (let i = 0; i < n; i++) {
      const part = d.repeat === 'parcel' ? Math.floor(cents / n) + (i === 0 ? cents - Math.floor(cents / n) * n : 0) : cents;
      S.finance.tx.push({ id: newId(), ...base, cents: part, date: addMonths(d.date, i), paid: isCredit(acc) ? true : i === 0 ? paid : false, createdAt: Date.now() + i, ...(n > 1 ? { groupId: gid, desc: `${base.desc || base.category} (${i + 1}/${n})` } : {}) });
    }
    ui.finMonth = d.date.slice(0, 7); ui.dlg = null; commit('finance'); toast(n > 1 ? `${n} lançamentos criados.` : 'Lançamento adicionado.');
  },
  'dlg-account': () => {
    const d = ui.dlg.d, name = d.name.trim(), current = d.id ? accById(d.id) : null; if (!name) return toast('Dê um nome à conta.');
    if (!Object.hasOwn(ACCOUNT_TYPES, d.type) || (d.id && !current)) return toast('Confira o tipo e a conta selecionados.');
    if (d.bank && d.bank !== OTHER_BANK && !Object.hasOwn(BANKS, d.bank) && (!current || current.bank !== d.bank)) return toast('Escolha um banco ou instituição válido.');
    const bal = d.balance.trim() ? parseMoney(d.balance) : 0, lim = d.limit && d.limit.trim() ? parseMoney(d.limit) : 0;
    if (!Number.isSafeInteger(bal) || !Number.isSafeInteger(lim) || lim < 0) return toast('Confira os valores digitados. Use valores em reais, como 1.234,56.');
    const cl = d.closing.trim() ? Number(d.closing) : 0, du = d.due.trim() ? Number(d.due) : 0;
    if (d.type === 'credit' && ((d.closing.trim() && (!Number.isInteger(cl) || cl < 1 || cl > 31)) || (d.due.trim() && (!Number.isInteger(du) || du < 1 || du > 31)))) return toast('Os dias de fechamento e vencimento devem ser números inteiros de 1 a 31.');
    const patch = { name: accountDisplayName({ name: name.slice(0, 40), bank: d.bank || '' }), type: d.type, bank: d.bank || '', initialCents: d.id ? current.initialCents + (bal - (d.cur0 || 0)) : bal, limitCents: d.type === 'credit' && lim > 0 ? lim : 0, closingDay: d.type === 'credit' && cl >= 1 && cl <= 31 ? cl : 0, dueDay: d.type === 'credit' && du >= 1 && du <= 31 ? du : 0 };
    if (d.id) Object.assign(current, patch); else S.finance.accounts.push({ id: newId(), ...patch });
    ui.dlg = null; commit('finance');
  },
  'dlg-budget': () => { const d = ui.dlg.d, c = parseMoney(d.limit); if (!(c > 0)) return toast('Informe um limite maior que zero.'); S.finance.budgets[d.cat] = { cents: c }; ui.dlg = null; commit('finance'); },
  'dlg-category': () => {
    const d = ui.dlg.d, name = String(d.name || '').trim().slice(0, 30);
    if (d.kind !== 'out' && d.kind !== 'in') return toast('Escolha um tipo de categoria válido.');
    if (!name) return toast('Informe o nome da categoria.');
    if (listArr(d.kind).some((category) => norm(category.name) === norm(name))) return toast('Já existe uma categoria com esse nome.');
    addItem(d.kind, name);
    ui.dlg = createDialog('category-manager', {});
    commit('settings');
    toast('Categoria adicionada.');
  },
  'dlg-goal': () => { const d = ui.dlg.d, t = parseMoney(d.target), sv = d.saved.trim() ? parseMoney(d.saved) : 0; if (!d.name.trim() || !(t > 0) || Number.isNaN(sv)) return toast('Informe o nome e o valor do objetivo.'); S.finance.goals.push({ id: newId(), name: d.name.trim().slice(0, 50), targetCents: t, savedCents: Math.max(0, sv), deadline: isDay(d.deadline) ? d.deadline : '' }); ui.dlg = null; commit('finance'); },
  'dlg-deposit': () => { const d = ui.dlg.d, g = S.finance.goals.find((x) => x.id === d.id), v = parseMoney(d.amount); if (!g || Number.isNaN(v) || v === 0) return toast('Informe um valor.'); g.savedCents = Math.max(0, g.savedCents + v); ui.dlg = null; commit('finance'); toast(v > 0 ? 'Valor guardado.' : 'Valor retirado.'); },
  'dlg-payinv': () => {
    const d = ui.dlg.d, cents = parseMoney(d.amount), card = accById(d.cardId), source = accById(d.from);
    if (!Number.isSafeInteger(cents) || cents <= 0) return toast('Informe um valor maior que zero.');
    if (!card || !isCredit(card) || !source || isCredit(source) || source.id === card.id) return toast('Escolha um cartão e uma conta de origem válidos.');
    const outstanding = cardInfo(card).used;
    if (outstanding <= 0) return toast('Este cartão não tem valores em aberto.');
    if (cents > outstanding) return toast(h`O pagamento não pode ultrapassar o valor em aberto de ${money(outstanding)}.`);
    S.finance.tx.push({ id: newId(), type: 'tr', accountId: source.id, toAccountId: card.id, cents, category: 'Transferência', desc: 'Pagamento da fatura', date: today(), paid: true, createdAt: Date.now() });
    ui.dlg = null; commit('finance'); toast('Pagamento registrado.');
  },
});
Object.assign(CHANGES, { 'fin-cat': (el) => { ui.finCat = el.value; render(); }, 'fin-acc': (el) => { ui.finAcc = el.value; render(); } });

/* ---- exportar CSV ---- */
const csvCell = (v) => { const s = String(v == null ? '' : v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
async function finCsv() {
  const rows = filteredTx(), head = ['Data', 'Tipo', 'Descrição', 'Categoria', 'Conta', 'Valor', 'Situação'];
  const lines = rows.map((t) => [t.date, { in: 'Receita', out: 'Despesa', tr: 'Transferência' }[t.type], t.desc || '', t.category || '', accName(t.accountId), (t.type === 'out' ? -t.cents : t.cents) / 100, isPaid(t) ? 'Pago' : 'Pendente'].map(csvCell).join(';'));
  const csv = '\uFEFF' + [head.join(';'), ...lines].join('\r\n'), name = `aurora-lancamentos-${ui.finMonth}.csv`;
  if (!rows.length) return toast('Não há lançamentos para exportar neste filtro.');
  downloadFile(name, csv, 'text/csv;charset=utf-8');
  toast('Arquivo baixado.');
}
/* ========== Finanças 2: fixas automáticas, importar extrato, calendário ========== */
const recList = () => S.finance.recurring || (S.finance.recurring = []);
function reconcileRecurringTransactions() {
  const winners = new Map();
  S.finance.tx.forEach((transaction) => {
    if (!transaction.recId) return;
    const key = `${transaction.recId}:${transaction.date}`;
    const previous = winners.get(key);
    // A mesma fixa só pode gerar um lançamento por mês. Em duplicatas antigas,
    // preservamos o registro já quitado, quando houver um.
    if (!previous || (isPaid(transaction) && !isPaid(previous))) winners.set(key, transaction);
  });
  const next = S.finance.tx.filter((transaction) => !transaction.recId || winners.get(`${transaction.recId}:${transaction.date}`) === transaction);
  const changed = next.length !== S.finance.tx.length;
  if (changed) S.finance.tx = next;
  return changed;
}
function genRecurring() {
  const F = S.finance, rs = F.recurring; if (!rs || !rs.length) return false;
  const hz = shiftMonth(today().slice(0, 7), 3); let ch = false;
  rs.forEach((r) => {
    const acc = accById(r.accountId); if (!acc || r.paused) return;
    let ym = r.lastYM ? shiftMonth(r.lastYM, 1) : r.startYM, g = 0;
    while (ym <= hz && (!r.endYM || ym <= r.endYM) && g++ < 60) {
      const dim = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0).getDate(), date = `${ym}-${pad(Math.min(r.day, dim))}`;
      if (!F.tx.some((transaction) => transaction.recId === r.id && transaction.date === date)) {
        F.tx.push({ id: newId(), type: r.type, accountId: r.accountId, category: r.category, desc: r.desc, cents: r.cents, date, paid: isCredit(acc) ? true : (ym === r.startYM && r.firstPaid !== undefined ? r.firstPaid : false), createdAt: Date.now() + g, recId: r.id });
      }
      r.lastYM = ym; ch = true; ym = shiftMonth(ym, 1);
    }
    delete r.firstPaid;
  });
  return ch;
}
const recById = (id) => recList().find((r) => r.id === id);
const recWhen = (r) => `dia ${r.day} · ${accName(r.accountId)} · ${r.category}`;

/* ---- ferramentas da aba Lançamentos ---- */
function finTools() {
  const n = recList().length;
  return h`<div class="fin-tools"><div class="seg" role="group" aria-label="Modo"><button type="button" aria-pressed="${ui.finView !== 'cal'}" data-action="fin-view" data-v="lista">${icon('list', 16)}Lista</button><button type="button" aria-pressed="${ui.finView === 'cal'}" data-action="fin-view" data-v="cal">${icon('calendar', 16)}Calendário</button></div>
    <div class="row" style="gap:8px"><button class="btn sm" data-action="rec-list">${icon('repeat', 16)}Fixas${n ? ' (' + n + ')' : ''}</button><label class="btn sm" style="cursor:pointer">${icon('download', 16)}Importar extrato<input type="file" class="sr" accept=".csv,.ofx,.txt,text/csv,text/plain" data-change="fin-import" aria-label="Importar extrato CSV ou OFX"></label></div></div>`;
}
function finCal() {
  const ym = ui.finMonth, [y, m] = ym.split('-').map(Number), ws = weekStartDay(), first = new Date(y, m - 1, 1), n = new Date(y, m, 0).getDate(), tdy = today();
  const wd = Array.from({ length: 7 }, (_, i) => DIAS[(ws + i) % 7]);
  const by = {}; S.finance.tx.forEach((t) => { if (t.date.startsWith(ym) && t.type !== 'tr') (by[t.date] = by[t.date] || []).push(t); });
  if (!ui.finDay || !ui.finDay.startsWith(ym)) ui.finDay = ym === tdy.slice(0, 7) ? tdy : `${ym}-01`;
  const cells = []; for (let i = 0; i < (first.getDay() + 7 - ws) % 7; i++) cells.push('<span></span>');
  for (let d = 1; d <= n; d++) {
    const k = `${ym}-${pad(d)}`, ts = by[k] || [], dots = [];
    if (ts.some((t) => t.type === 'out' && !isPaid(t))) dots.push('var(--bad)'); if (ts.some((t) => t.type === 'in' && !isPaid(t))) dots.push('var(--ok)'); if (ts.some(isPaid)) dots.push('var(--line2)');
    cells.push(`<button type="button" class="tc ${k === tdy ? 't' : ''} ${k === ui.finDay ? 's' : ''}" data-action="fin-day" data-d="${k}" aria-label="${d} de ${MESES_L[m - 1]}, ${ts.length} lançamentos"><b>${d}</b><i>${dots.map((c) => `<u style="background:${c}"></u>`).join('')}</i></button>`);
  }
  const day = (by[ui.finDay] || []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)), tot = day.reduce((s, t) => s + (t.type === 'in' ? t.cents : -t.cents), 0);
  return h`<div class="tcal-wrap"><div class="tcal" role="group" aria-label="Calendário financeiro">${wd.map((w) => h`<em>${w}</em>`)}${raw(cells.join(''))}</div>
    <p class="fine"><span class="lg" style="background:var(--bad)"></span>a pagar <span class="lg" style="background:var(--ok)"></span>a receber <span class="lg" style="background:var(--line2)"></span>pago/recebido</p></div>
    <section class="card"><div class="head"><h3>${ui.finDay === tdy ? 'Hoje' : cap(longDate(ui.finDay))}</h3><span class="small ${tot < 0 ? '' : 'muted'}">${day.length ? money(tot) : ''}</span></div>
      ${day.length ? h`<ul class="list">${day.map(finRow)}</ul>` : h`<p class="small muted">Nada neste dia.</p>`}
      <button class="btn sm" data-action="tx-new-day">${icon('plus', 16)}Lançamento neste dia</button></section>`;
}

/* ---- fixas: lista e edição ---- */
function dlgRecurList() {
  const rs = recList();
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Lançamentos fixos<i>.</i></h2>${closeBtn}</div>
    <p class="small muted">Contas e receitas que se repetem todo mês. O Aurora cria os próximos meses sozinho. Para criar uma, use Lançamento e escolha "Fixa mensal".</p>
    ${rs.length ? h`<ul class="list more">${rs.map((r) => h`<li><button type="button" class="mrow" data-action="rec-edit" data-id="${r.id}"><span class="mk">${icon(catMeta({ type: r.type, category: r.category }).i, 20)}</span><span class="grow"><b><span class="${r.type === 'out' ? 'expense-name' : 'user-value'}">${r.type === 'out' ? expenseTitle(r.desc || r.category) : r.desc || r.category}</span>${r.paused ? ' · pausada' : ''}</b><small>${r.type === 'in' ? '+' : '−'}${money(r.cents)} · <span class="user-value">${recWhen(r)}</span></small></span>${icon('chevRight', 16)}</button></li>`)}</ul>` : h`<div class="empty"><b>Nenhuma fixa ainda</b><span>Aluguel, salário, assinaturas: crie uma vez e esqueça.</span></div>`}`,
    h`<button class="btn" data-action="dlg-close">Fechar</button>`);
}
function dlgRecur() {
  const d = ui.dlg.d, kind = d.kind, cats = catNames(kind), cl = cats.includes(d.category) ? cats : [d.category, ...cats], accs = S.finance.accounts;
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Editar fixa<i>.</i></h2>${closeBtn}</div>
    <form id="dlgform" class="form" data-form="dlg-recur">
      ${dlgField('Descrição', h`<input id="f0" type="text" data-dlg="desc" value="${d.desc}" maxlength="80" autocomplete="off">`, 'full')}
      ${dlgField(h`Valor (<span class="money">R$</span>)`, h`<input type="text" class="amt-in" inputmode="decimal" data-dlg="amount" value="${d.amount}" required>`)}${dlgField('Dia do mês', h`<input type="number" min="1" max="31" data-dlg="day" value="${d.day}" inputmode="numeric">`)}
      ${dlgField('Categoria', h`<select data-dlg="category">${cl.map((c) => h`<option class="${kind === 'out' ? 'expense-name' : 'user-value'}" value="${c}" ${c === d.category ? raw('selected') : ''}>${kind === 'out' ? expenseTitle(c) : c}</option>`)}</select>`)}${dlgField('Conta', h`<select data-dlg="accountId">${accs.map((a) => h`<option class="user-value" value="${a.id}" ${a.id === d.accountId ? raw('selected') : ''}>${accountDisplayName(a)}</option>`)}</select>`)}
      <label class="row full" style="gap:12px;min-height:44px;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" data-dlg="future" ${d.future ? raw('checked') : ''}><span class="small"><b>Aplicar aos próximos já criados</b><br><span class="muted">Atualiza os meses futuros que ainda não foram pagos.</span></span></label>
      <label class="row full" style="gap:12px;min-height:44px;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" data-dlg="paused" ${d.paused ? raw('checked') : ''}><span class="small"><b>Pausar</b><br><span class="muted">Para de criar novos meses.</span></span></label>
      ${d.confirmDel ? h`<p class="notice warn full" role="alert">Isso apaga a fixa e os próximos meses ainda não pagos. Os já pagos ficam. Toque em "Confirmar exclusão".</p>` : ''}
    </form>`,
    h`<button type="button" class="btn danger back" data-action="rec-del">${d.confirmDel ? 'Confirmar exclusão' : icon('trash', 18)}</button><button class="btn primary" type="submit" form="dlgform">Salvar</button>`);
}

/* ---- importar extrato (CSV / OFX) ---- */
const normDate = (y, m, d) => { const dt = new Date(Number(y), Number(m) - 1, Number(d)); return dt.getFullYear() === Number(y) && dt.getMonth() === Number(m) - 1 && dt.getDate() === Number(d) ? `${y}-${pad(Number(m))}-${pad(Number(d))}` : null; };
function parseDateAny(s) {
  s = String(s || '').trim(); let m;
  if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s)) || (m = /^(\d{4})(\d{2})(\d{2})/.exec(s))) return normDate(m[1], m[2], m[3]);
  if ((m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})\b/.exec(s))) return normDate(m[3].length === 2 ? '20' + m[3] : m[3], m[2], m[1]);
  return null;
}
function csvRows(text) {
  const first = text.split(/\r?\n/).find((l) => l.trim()) || '', cnt = (c) => (first.match(new RegExp('\\' + c, 'g')) || []).length;
  const delim = [';', '\t', ','].sort((a, b) => cnt(b) - cnt(a))[0], rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === delim) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cur += c;
  }
  row.push(cur); if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}
const moneyAny = (s) => { let t = String(s || '').trim(); if (!t) return NaN; const neg = /^\(.*\)$/.test(t) || /-\s*$/.test(t) || /^-/.test(t) || /\bD\b$/i.test(t); t = t.replace(/[^\d,.]/g, ''); if (!t) return NaN; const v = parseMoney(t); return Number.isNaN(v) ? NaN : neg ? -Math.abs(v) : v; };
function parseStatement(text, name) {
  const out = [];
  if (/<STMTTRN>/i.test(text) || /\.ofx$/i.test(name || '')) {
    text.split(/<STMTTRN>/i).slice(1).forEach((blk) => {
      const g = (k) => { const m = new RegExp('<' + k + '>([^<\\r\\n]*)', 'i').exec(blk); return m ? m[1].trim() : ''; };
      const date = parseDateAny(g('DTPOSTED')), v = Number(g('TRNAMT').replace(',', '.'));
      if (date && Number.isFinite(v) && v !== 0) out.push({ date, desc: (g('MEMO') || g('NAME') || 'Lançamento').slice(0, 80), cents: Math.round(v * 100) });
    });
    return out;
  }
  const rows = csvRows(text); if (rows.length < 2) return out;
  let hi = rows.findIndex((r) => r.some((c) => /^(data|date)/i.test(c.trim())) && r.some((c) => /valor|value|amount|d[ée]bito|cr[ée]dito|quantia/i.test(c)));
  let iD, iT, iV, iDeb, iCre, start;
  if (hi >= 0) {
    const H = rows[hi].map((c) => c.trim().toLowerCase()), find = (re) => H.findIndex((c) => re.test(c));
    iD = find(/^(data|date)/); iT = find(/descri|hist|memo|estabel|lan[çc]amento|title|t[íi]tulo|nome/); iV = find(/valor|value|amount|quantia/); iDeb = find(/d[ée]bito/); iCre = find(/cr[ée]dito/); start = hi + 1;
  } else {
    const r0 = rows[0]; iD = r0.findIndex((c) => parseDateAny(c)); iV = r0.findIndex((c, i) => i !== iD && !Number.isNaN(moneyAny(c)) && /\d/.test(c)); iT = r0.findIndex((c, i) => i !== iD && i !== iV && c.trim().length > 2); start = 0;
  }
  if (iD < 0 || (iV < 0 && iDeb < 0 && iCre < 0)) return out;
  if (iT < 0) iT = rows[start] ? rows[start].findIndex((c, i) => i !== iD && i !== iV && i !== iDeb && i !== iCre) : -1;
  for (let i = start; i < rows.length && out.length < 500; i++) {
    const r = rows[i], date = parseDateAny(r[iD]); if (!date) continue;
    let v = NaN; if (iV >= 0) v = moneyAny(r[iV]); else { const dv = moneyAny(r[iDeb]), cv = moneyAny(r[iCre]); v = (Number.isNaN(cv) ? 0 : Math.abs(cv)) - (Number.isNaN(dv) ? 0 : Math.abs(dv)); }
    if (Number.isNaN(v) || v === 0) continue;
    out.push({ date, desc: String(iT >= 0 ? r[iT] : '').trim().slice(0, 80) || 'Lançamento', cents: v });
  }
  return out;
}
const KW = [[/mercado|supermerc|padaria|restaur|lanche|ifood|pizza|cafe|burger|acougue|hortifruti/, 'Alimentação'], [/uber|99 ?pop|combust|posto|estacion|onibus|metro|pedagio/, 'Transporte'], [/farmac|drog|medic|consulta|clinica|hospital|dentist/, 'Saúde'], [/aluguel|condominio|energia|enel|sabesp|internet|vivo|claro|tim /, 'Moradia'], [/netflix|spotify|cinema|ingresso|steam|disney|prime video/, 'Lazer'], [/curso|escola|faculdade|livro|udemy/, 'Educação'], [/salario|folha|pagamento de/, 'Salário']];
function guessCategory(desc, kind) {
  const names = catNames(kind), n = norm(desc);
  const hit = S.finance.tx.find((t) => t.type === kind && t.desc && norm(t.desc) === n) || S.finance.tx.find((t) => t.type === kind && t.desc && norm(t.desc).length >= 4 && n.includes(norm(t.desc)));
  if (hit && names.includes(hit.category)) return hit.category;
  for (const [re, c] of KW) { const f = names.find((x) => norm(x) === norm(c)); if (f && re.test(n)) return f; }
  return names.find((c) => /outro/i.test(c)) || names[0];
}
function impRecalc(d, resetCats) {
  d.rows.forEach((r) => {
    const amt = d.invert ? -r.cents : r.cents; r.kind = amt > 0 ? 'in' : 'out'; r.abs = Math.abs(amt);
    if (resetCats || !catNames(r.kind).includes(r.cat)) r.cat = guessCategory(r.desc, r.kind);
    r.dup = S.finance.tx.some((t) => t.accountId === d.accountId && t.date === r.date && t.cents === r.abs && t.type === r.kind);
    r.on = !r.dup;
  });
}
function dlgImport2() {
  const d = ui.dlg.d, n = d.rows.filter((r) => r.on).length, dups = d.rows.filter((r) => r.dup).length;
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Importar extrato<i>.</i></h2>${closeBtn}</div>
    <p class="small muted"><b>${d.file}</b>: ${d.rows.length} lançamentos encontrados${dups ? `, ${dups} parecem já existir (desmarcados)` : ''}. Confira as categorias antes de importar.</p>
    <div class="form">${dlgField('Importar para a conta', h`<select data-dlg="accountId">${S.finance.accounts.map((a) => h`<option class="user-value" value="${a.id}" ${a.id === d.accountId ? raw('selected') : ''}>${accountDisplayName(a)}</option>`)}</select>`, 'full')}
      <label class="row full" style="gap:12px;min-height:44px;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" data-dlg="invert" ${d.invert ? raw('checked') : ''}><span class="small"><b>Inverter entradas e saídas</b><br><span class="muted">Use se o arquivo mostra as compras como valores positivos (comum em fatura de cartão).</span></span></label></div>
    <ul class="list imp">${d.rows.map((r, i) => h`<li><label class="row" style="gap:10px;flex-wrap:nowrap;align-items:flex-start;cursor:pointer;width:100%"><input type="checkbox" data-dlg="rows.${i}.on" ${r.on ? raw('checked') : ''} aria-label="Importar ${r.desc}"><span class="grow" style="min-width:0"><b class="ellip ${r.kind === 'out' ? 'expense-name' : 'user-value'}">${r.kind === 'out' ? expenseTitle(r.desc) : r.desc}</b><span class="small muted">${shortDate(r.date)}${r.dup ? ' · possível duplicado' : ''}</span></span><span class="amt ${r.kind}">${r.kind === 'in' ? '+' : '−'}${money(r.abs)}</span></label>
      <select class="impcat" data-dlg="rows.${i}.cat" aria-label="Categoria de ${r.desc}">${catNames(r.kind).map((c) => h`<option class="user-value" ${c === r.cat ? raw('selected') : ''}>${c}</option>`)}</select></li>`)}</ul>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary" data-action="imp-apply" ${n ? '' : raw('disabled')}>Importar ${n ? '(' + n + ')' : ''}</button>`);
}
Object.assign(DLG, { recurlist: dlgRecurList, recur: dlgRecur, impfin: dlgImport2 });

Object.assign(ACTIONS, {
  'fin-view': (el) => { ui.finView = el.dataset.v; render(); },
  'fin-day': (el) => { ui.finDay = el.dataset.d; render(); },
  'tx-new-day': () => { newTxDlg('out'); ui.dlg.d.date = ui.finDay || today(); render(); },
  'rec-list': () => dlgOpen('recurlist', {}),
  'rec-edit': (el) => { const r = recById(el.dataset.id); if (r) dlgOpen('recur', { id: r.id, kind: r.type, desc: r.desc || '', amount: moneyIn(r.cents), day: r.day, category: r.category, accountId: r.accountId, future: true, paused: !!r.paused }); },
  'rec-del': () => {
    const d = ui.dlg.d;
    if (!d.confirmDel && ui.dlg.dirty) {
      const original = JSON.parse(ui.dlg.initial);
      original.confirmDel = true;
      askDiscardDialog(createDialog('recur', original));
      return;
    }
    if (!d.confirmDel) { d.confirmDel = true; ui.dlg.dirty = false; render(); return; }
    const prev = JSON.parse(JSON.stringify(S.finance)); S.finance.recurring = recList().filter((r) => r.id !== d.id); S.finance.tx = S.finance.tx.filter((t) => !(t.recId === d.id && !isPaid(t) && t.date >= today())); ui.dlg = null; commit('finance'); toast('Fixa removida.', () => { S.finance = prev; commit('finance'); }); },
  'imp-apply': () => { const d = ui.dlg.d, ids = []; d.rows.filter((r) => r.on).forEach((r, i) => { const id = newId(); ids.push(id); S.finance.tx.push({ id, type: r.kind, accountId: d.accountId, category: r.cat, desc: r.desc, cents: r.abs, date: r.date, paid: true, createdAt: Date.now() + i }); });
    const mo = d.rows.filter((r) => r.on).map((r) => r.date).sort().pop(); if (mo) ui.finMonth = mo.slice(0, 7); ui.dlg = null; commit('finance'); toast(`${ids.length} ${plural(ids.length, 'lançamento importado', 'lançamentos importados')}.`, () => { S.finance.tx = S.finance.tx.filter((t) => !ids.includes(t.id)); commit('finance'); }); },
});
Object.assign(FORMS, { 'dlg-recur': () => {
  const d = ui.dlg.d, r = recById(d.id), cents = parseMoney(d.amount), day = Math.round(num(d.day)); if (!r) return dlgClose();
  if (!(cents > 0)) return toast('Informe um valor maior que zero.'); if (!(day >= 1 && day <= 31)) return toast('O dia deve ser de 1 a 31.');
  Object.assign(r, { desc: d.desc.trim().slice(0, 80), cents, day, category: d.category, accountId: d.accountId, paused: !!d.paused });
  if (d.future) S.finance.tx.forEach((t) => { if (t.recId === r.id && !isPaid(t) && t.date >= today()) { const dim = new Date(Number(t.date.slice(0, 4)), Number(t.date.slice(5, 7)), 0).getDate(); Object.assign(t, { desc: r.desc, cents, category: r.category, accountId: r.accountId, date: `${t.date.slice(0, 7)}-${pad(Math.min(day, dim))}` }); } });
  ui.dlg = null; genRecurring(); commit('finance'); toast('Fixa atualizada.'); } });
Object.assign(CHANGES, { 'fin-import': async (el) => {
  const f = el.files && el.files[0]; el.value = ''; if (!f) return;
  if (f.size > 2 * 1024 * 1024) return toast('Arquivo grande demais (máx. 2 MB).');
  if (!S.finance.accounts.length) return toast('Crie uma conta antes de importar.');
  let text = ''; try { text = await f.text(); } catch (e) { return toast('Não consegui ler o arquivo.'); }
  const rows = parseStatement(text, f.name); if (!rows.length) return toast('Não encontrei lançamentos. Use CSV (data, descrição, valor) ou OFX.');
  const acc = S.finance.accounts.find((a) => !isCredit(a)) || S.finance.accounts[0], d = { file: f.name.slice(0, 40), accountId: acc.id, invert: false, rows: rows.map((r) => ({ ...r, on: true })) };
  impRecalc(d, true); dlgOpen('impfin', d); } });

/* ---- comparar meses ---- */
const monthOpts = () => Array.from({ length: 12 }, (_, i) => shiftMonth(today().slice(0, 7), -i));
function finCompare() {
  const A = ui.cmpA || ui.finMonth, B = ui.cmpB || shiftMonth(A, -1), sa = monthStats(A), sb = monthStats(B);
  const ca = Object.fromEntries(byCategory(sa.tx, 'out')), cb = Object.fromEntries(byCategory(sb.tx, 'out'));
  const names = [...new Set([...Object.keys(ca), ...Object.keys(cb)])].sort((x, y) => Math.max(cb[y] || 0, ca[y] || 0) - Math.max(cb[x] || 0, ca[x] || 0)).slice(0, 8), mx = Math.max(1, ...names.map((n) => Math.max(ca[n] || 0, cb[n] || 0)));
  const dl = (a, b, good) => { if (!b && !a) return '—'; const d = a - b, p = b ? Math.round(d / b * 100) : null; return h`<span class="${d === 0 ? 'muted' : (d > 0) === good ? 'okc' : 'err'}">${d > 0 ? '+' : d < 0 ? '−' : ''}${money(Math.abs(d))}${p !== null ? ' (' + (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(p) + '%)' : ''}</span>`; };
  const sel = (k, v) => h`<select data-change="cmp-${k}" aria-label="Mês ${k === 'a' ? 'principal' : 'de comparação'}">${monthOpts().map((m) => h`<option value="${m}" ${m === v ? raw('selected') : ''}>${cap(ymLabel(m))}</option>`)}</select>`;
  return h`<section class="card"><h2>Comparar meses<i>.</i></h2>
    <div class="form">${dlgField('Mês', sel('a', A))}${dlgField('Comparar com', sel('b', B))}</div>
    <table class="cmp"><thead><tr><th></th><th>${MESES[Number(A.slice(5)) - 1]}</th><th>${MESES[Number(B.slice(5)) - 1]}</th><th>Diferença</th></tr></thead><tbody>
      <tr><td>Receitas</td><td>${money(sa.inAll)}</td><td>${money(sb.inAll)}</td><td>${dl(sa.inAll, sb.inAll, true)}</td></tr>
      <tr><td>Despesas</td><td>${money(sa.outAll)}</td><td>${money(sb.outAll)}</td><td>${dl(sa.outAll, sb.outAll, false)}</td></tr>
      <tr><td>Resultado</td><td>${money(sa.inAll - sa.outAll)}</td><td>${money(sb.inAll - sb.outAll)}</td><td>${dl(sa.inAll - sa.outAll, sb.inAll - sb.outAll, true)}</td></tr></tbody></table>
    ${names.length ? h`<div class="f"><span class="lbl">Despesas por categoria</span><ul class="list cmpl">${names.map((n) => h`<li><div class="grow"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><b class="expense-name">${expenseTitle(n)}</b><span class="small">${dl(ca[n] || 0, cb[n] || 0, false)}</span></div>
      <div class="pair" aria-hidden="true"><span style="width:${(ca[n] || 0) / mx * 100}%;background:${outMeta(n).c}"></span></div><div class="pair b" aria-hidden="true"><span style="width:${(cb[n] || 0) / mx * 100}%;background:${outMeta(n).c}"></span></div>
      <div class="small muted">${money(ca[n] || 0)} · ${money(cb[n] || 0)}</div></div></li>`)}</ul><p class="fine">Barra cheia: ${cap(ymLabel(A))}. Barra clara: ${cap(ymLabel(B))}.</p></div>` : h`<p class="small muted">Sem despesas nesses meses.</p>`}
    </section>`;
}
Object.assign(CHANGES, {
  'cmp-a': (el) => { ui.cmpA = el.value; ui.cmpB = ui.cmpB && ui.cmpB !== el.value ? ui.cmpB : shiftMonth(el.value, -1); render(); },
  'cmp-b': (el) => { ui.cmpB = el.value; render(); },
});
/* ---- Arranque ---- */
Persist.loadLocal();
if (ui.persistFailed.size) toast('Alguns dados locais não puderam ser lidos ou salvos. Recarregar pode descartar alterações; faça um backup dos dados disponíveis.');
if (!S.settings.introSeen && !S.settings.onboardingComplete && !ui.dlg && !ui.persistFailed.size) {
  ui.dlg = createDialog('intro', { step: 0, goals: [], habits: [], areas: Object.fromEntries(INTRO_AREAS.map(([area]) => [area, false])) });
}
const recurringReconciled = reconcileRecurringTransactions();
const recurringGenerated = genRecurring();
if (recurringReconciled || recurringGenerated) saveSlices('finance');
window.addEventListener('hashchange', onRoute);
onRoute();
const authResult = new URLSearchParams(location.search).get('auth');
if (authResult) {
  history.replaceState(null, '', location.pathname + location.hash);
  ui.settingsTab = 'account';
  nav('config');
  toast(authResult === 'success' ? 'Conta Google conectada. Verifique o estado da conta em Ajustes.' : 'Não foi possível concluir o login Google.');
}
requestStudiesTemplate();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('../../service-worker.js', import.meta.url)).catch((error) => {
    console.error('O Aurora não conseguiu iniciar o suporte offline.', error);
  });
}
setInterval(tick, 1000);
