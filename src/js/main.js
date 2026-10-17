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
import { loadWaterTemplate, renderWaterTemplate } from './features/water/template.js';

'use strict';
/* ========== Núcleo: templates, datas, estado e persistência ========== */
const weekStartDay = () => { try { return S.settings.look.weekStart === 0 ? 0 : 1; } catch (e) { return 1; } };
const REPEATS = { none: 'Nunca', day: 'Todo dia', weekday: 'Dias úteis', week: 'Toda semana', month: 'Todo mês', year: 'Todo ano' };
const REMINDS = [['', 'Sem lembrete'], ['0', 'Na hora'], ['10', '10 min antes'], ['30', '30 min antes'], ['60', '1 hora antes'], ['1440', '1 dia antes']];
const isTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
function nextDue(date, rep) {
  const d = pk(date);
  if (rep === 'day') d.setDate(d.getDate() + 1);
  else if (rep === 'weekday') { do { d.setDate(d.getDate() + 1); } while (d.getDay() === 0 || d.getDay() === 6); }
  else if (rep === 'week') d.setDate(d.getDate() + 7);
  else if (rep === 'month' || rep === 'year') { const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + (rep === 'month' ? 1 : 12)); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); }
  return dk(d);
}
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
  rose: ['Rosé', '#c97994', '#a94f71'], coral: ['Coral', '#e07a5f', '#b5432a'], crimson: ['Carmim', '#d6455d', '#a8213a'], plum: ['Ameixa', '#a24f9e', '#7c2f78'],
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
const LOOK_DEFAULT = { mode: 'auto', custom: '#7c6cf0', density: 'comfy', font: 'm', weekStart: 1, start: 'inicio' };
const START_PAGES = { inicio: 'Início', planejar: 'Planejar', estudos: 'Foco' };
const hexOk = (v) => /^#[0-9a-f]{6}$/i.test(String(v));
function lum(hex) { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
function darkenFor(hex) { let c = hex; for (let i = 0; i < 40 && 1.05 / (lum(c) + .05) < 5; i++) { const n = [1, 3, 5].map((j) => Math.round(parseInt(c.slice(j, j + 2), 16) * .93).toString(16).padStart(2, '0')); c = '#' + n.join(''); } return c; }
function paletteColors(t, look) { if (t === 'custom') { const p = hexOk(look.custom) ? look.custom : LOOK_DEFAULT.custom; return [p, darkenFor(p)]; } const x = PALETTES[t] || PALETTES.rose; return [x[1], x[2]]; }
const ACCOUNT_TYPES = { checking: 'Conta corrente', savings: 'Poupança', cash: 'Dinheiro', credit: 'Cartão de crédito' };
const AREAS = { finances: ['Finanças', 'Contas, entradas e saídas'], studies: ['Estudos', 'Cronômetro, matérias e histórico de estudos'], water: ['Água', 'Meta diária de hidratação'], cycle: ['Ciclo', 'Registro e estimativas'] };
const SEX = { f: 'Feminino', m: 'Masculino', o: 'Outro', n: 'Prefiro não informar' };
/* Referência usual: ml por kg conforme a faixa etária (até 17: 40; 18–55: 35; 56–65: 30; 66+: 25). */
const mlPerKg = (age) => !age ? 35 : age <= 17 ? 40 : age <= 55 ? 35 : age <= 65 ? 30 : 25;
function waterCalc(p) {
  if (!p.weightKg) return null;
  const per = mlPerKg(p.age), exact = Math.round(p.weightKg * per);
  return { per, exact, ml: clamp(Math.round(exact / 50) * 50, 1000, 4500), kg: p.weightKg, assumed: !p.age };
}
const waterWhy = (c) => `${c.kg.toLocaleString('pt-BR')} kg × ${c.per} ml = ${c.exact.toLocaleString('pt-BR')} ml, arredondado para ${c.ml.toLocaleString('pt-BR')} ml${c.assumed ? ' (sem a idade, usei 35 ml/kg)' : ''}.`;
const cycleAvailable = () => S.settings.profile.sex !== 'm';
const PRIO = { low: 'Baixa', normal: 'Normal', high: 'Alta' };

/* ---------- Estado ---------- */
const defaults = () => ({
  tasks: [], subjects: [], sessions: [],
  timer: { elapsedSeconds: 0, startedAt: null, subjectId: '' },
  settings: { profile: { name: '', sex: '', age: null, weightKg: null, heightCm: null }, areas: { finances: false, studies: false, gym: false, water: false, cycle: false }, theme: 'rose', look: { ...LOOK_DEFAULT }, lists: DEF_LISTS.map((x) => ({ ...x })), cats: defCats(), weightTracking: false, accountTypes: ['checking', 'cash'], onboardingComplete: false, prefs: { studyGoalMin: 120, waterGoalMl: 2000, pomodoro: { on: false, focusMin: 25, breakMin: 5 }, lastBackup: null, sample: false } },
  water: [], gym: { templates: [], logs: [] }, finance: { accounts: [], tx: [], budgets: {}, goals: [], recurring: [] }, cycle: [], cycleLog: {}, weight: [],
});
const SLICES = Object.keys(defaults());
let S = defaults();
const ui = { dragId: null, alerts: {}, fired: {}, snooze: {}, notificationsOpen: false, pomoNotified: new Set(), planView: 'lista', taskCal: dk().slice(0, 7), taskDay: dk(), route: 'inicio', status: 'local', toast: null, dlg: null, returnDialog: null, focusActive: false, settingsTab: 'profile', exploreNoticeDismissed: false, filters: { f: 'todas', q: '', sort: 'prazo' }, finMonth: dk().slice(0, 7), finTab: 'resumo', finFilter: 'todos', finAcc: '', finQ: '', finView: 'lista', finDay: '', finCat: '', repKind: 'out', calMonth: dk().slice(0, 7), openDetails: {}, persistFailed: new Set(), persistBlocked: new Set(), integrityIssues: {} };
const stamps = {};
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
  o.prefs.pomodoro = { ...d.prefs.pomodoro, ...pomodoro };
  o.prefs.pomodoro.on = typeof pomodoro.on === 'boolean' ? pomodoro.on : d.prefs.pomodoro.on;
  o.prefs.pomodoro.focusMin = Number.isInteger(pomodoro.focusMin) && pomodoro.focusMin >= 5 && pomodoro.focusMin <= 120 ? pomodoro.focusMin : d.prefs.pomodoro.focusMin;
  o.prefs.pomodoro.breakMin = Number.isInteger(pomodoro.breakMin) && pomodoro.breakMin >= 1 && pomodoro.breakMin <= 60 ? pomodoro.breakMin : d.prefs.pomodoro.breakMin;
  o.prefs.studyGoalMin = Number.isInteger(prefs.studyGoalMin) && prefs.studyGoalMin >= 10 && prefs.studyGoalMin <= 1440 ? prefs.studyGoalMin : d.prefs.studyGoalMin;
  o.prefs.waterGoalMl = Number.isInteger(prefs.waterGoalMl) && prefs.waterGoalMl >= 500 && prefs.waterGoalMl <= 10000 ? prefs.waterGoalMl : d.prefs.waterGoalMl;
  o.prefs.sample = typeof prefs.sample === 'boolean' ? prefs.sample : d.prefs.sample;
  o.prefs.lastBackup = typeof prefs.lastBackup === 'string' && Number.isFinite(Date.parse(prefs.lastBackup)) ? prefs.lastBackup : null;
  o.weightTracking = typeof source.weightTracking === 'boolean' ? source.weightTracking : d.weightTracking;
  o.onboardingComplete = typeof source.onboardingComplete === 'boolean' ? source.onboardingComplete : d.onboardingComplete;
  const L = { ...LOOK_DEFAULT, ...(isPlainObject(source.look) ? source.look : {}) };
  if (!['auto', 'light', 'dark'].includes(L.mode)) L.mode = 'auto';
  if (!['comfy', 'compact'].includes(L.density)) L.density = 'comfy';
  if (!['s', 'm', 'l'].includes(L.font)) L.font = 'm';
  L.weekStart = Number(L.weekStart) === 0 ? 0 : 1;
  if (!START_PAGES[L.start]) L.start = 'inicio';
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
    if (Object.hasOwn(look, 'weekStart') && look.weekStart !== undefined
      && ![0, 1, '0', '1'].includes(look.weekStart)) issues++;
    if (Object.hasOwn(look, 'start') && look.start !== undefined && !Object.hasOwn(START_PAGES, look.start)) issues++;
    if (Object.hasOwn(look, 'custom') && look.custom !== undefined && !hexOk(look.custom)) issues++;
  }
  if (Object.hasOwn(value, 'theme') && value.theme !== undefined && !PALETTES[value.theme] && value.theme !== 'custom') issues++;
  if (Object.hasOwn(value, 'weightTracking') && value.weightTracking !== undefined && typeof value.weightTracking !== 'boolean') issues++;
  if (Object.hasOwn(value, 'onboardingComplete') && value.onboardingComplete !== undefined && typeof value.onboardingComplete !== 'boolean') issues++;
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
  if (k === 'timer') {
    let invalidCount = 0;
    if (!isPlainObject(v)) return { value: d, invalidCount: 1 };
    const timer = { ...d, ...v };
    if (!isFiniteValue(timer.elapsedSeconds) || timer.elapsedSeconds < 0) { timer.elapsedSeconds = d.elapsedSeconds; invalidCount++; }
    if (timer.startedAt !== null && !isFiniteValue(timer.startedAt)) { timer.startedAt = d.startedAt; invalidCount++; }
    if (!isText(timer.subjectId)) { timer.subjectId = d.subjectId; invalidCount++; }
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
  loadLocal() {
    for (const k of SLICES) {
      try {
        const r = readStorage(this.lsKey(k));
        if (r == null) continue;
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

/* ========== Casca, roteamento e componentes comuns ========== */
const NAV = [['inicio', 'Início', 'home'], ['planejar', 'Planejar', 'calendarCheck']];
const ROUTE_TITLES = { inicio: 'Início', planejar: 'Planejar', agua: 'Água', financas: 'Finanças', ciclo: 'Ciclo', config: 'Ajustes' };
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const brandLink = h`<a class="brand" href="#inicio" aria-label="Aurora, início">${brandIcon(36)}<span class="wordmark">aurora<i>.</i></span></a>`;

const notificationCount = () => Object.keys(ui.alerts).length;
function updateDocumentTitle() {
  const title = ui.focusActive ? 'Foco' : ROUTE_TITLES[ui.route] || 'Aurora';
  document.title = `${notificationCount() ? `(${notificationCount()}) ` : ''}${title} | Aurora`;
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
      <div class="notification-copy"><b>${a.title}</b><small>${a.time} · ${a.kind === 'pomodoro' ? 'Pomodoro' : 'lembrete de tarefa'}</small>${a.detail ? h`<p>${a.detail}</p>` : ''}</div>
      <div class="notification-actions">${a.kind === 'pomodoro' ? h`<button class="btn sm primary" data-action="pomo-pause" data-k="${k}">Pausar foco</button>` : h`<button class="btn sm primary" data-action="rem-done" data-k="${k}" data-id="${a.id}">Concluir</button><button class="btn sm" data-action="rem-snooze" data-k="${k}">+10 min</button>`}<button class="ibtn" data-action="rem-dismiss" data-k="${k}" aria-label="Dispensar: ${a.title}">${icon('close', 18)}</button></div>
    </article>`)}</div>` : h`<div class="notification-empty">${icon('check', 20)}<b>Nenhuma notificação por enquanto</b><span>Lembretes de tarefas e avisos do Pomodoro aparecem aqui.</span></div>`}
  </section>`;
}
function closeNotifications() {
  ui.notificationsOpen = false;
  render();
  const trigger = $$('.notification-trigger').find((el) => el.getClientRects().length);
  if (trigger) trigger.focus();
}
function clearPomodoroNotifications() {
  ui.pomoNotified.clear();
  Object.keys(ui.alerts).forEach((key) => { if (ui.alerts[key].kind === 'pomodoro') delete ui.alerts[key]; });
}
function shell(body) {
  const overdue = S.tasks.filter((t) => !t.done && t.dueDate && t.dueDate < today()).length;
  const navItems = [
    ...NAV.map(([id, label, ic]) => h`<a href="#${id}" ${id === ui.route && (id !== 'planejar' || !ui.focusActive) ? raw('aria-current="page"') : ''} ${id === 'planejar' ? raw('data-action="plan-home"') : ''}><span class="ni">${icon(ic, 22)}${id === 'planejar' && overdue ? h`<span class="dot" aria-label="${overdue} tarefas atrasadas"></span>` : ''}</span><span>${label}</span></a>`),
    ...AREA_LINKS().map(([id, label, ic]) => h`<a class="nav-area" href="#${id}" ${id === ui.route || (id === 'estudos' && ui.focusActive) ? raw('aria-current="page"') : ''} ${id === 'estudos' ? raw('data-action="focus-go"') : ''}><span class="ni">${icon(ic, 20)}</span><span>${id === 'estudos' ? 'Foco' : label}</span></a>`),
  ];
  return h`${GRAD}<button class="skip" data-action="skip">Pular para o conteúdo</button><div class="app">
    <main class="main" id="main" data-route="${ui.route}" data-view="${ui.focusActive ? 'focus' : 'default'}" tabindex="-1">
      <div class="topbar">${brandLink}<nav class="nav" aria-label="Principal">${navItems}</nav><span class="header-actions">${notificationButton('iconbtn', 'notification-top')}${modeBtn('iconbtn')}<a class="profile-link" href="#config" ${ui.route === 'config' ? raw('aria-current="page"') : ''} aria-label="Configurações do usuário" title="Configurações">Configurações</a></span></div>
      ${notificationsHtml()}
      ${ui.route === 'inicio' && !S.settings.onboardingComplete && !ui.exploreNoticeDismissed ? h`<section class="notice welcome-card" aria-labelledby="welcome-title"><span class="welcome-mark">${icon('sparkles', 22)}</span><div class="welcome-copy"><h2 id="welcome-title">Boas-vindas ao Aurora<i>.</i></h2><p>Você pode criar tarefas sem preencher o perfil. Personalize-o quando quiser; o Foco solicitará os dados necessários ao iniciar. Seus dados ficam neste navegador.</p></div><div class="welcome-actions"><button class="btn primary" data-action="open-profile-setup">Personalizar o Aurora</button><button class="btn ghost" data-action="explore-dismiss">Explorar primeiro</button></div></section>` : ''}
      ${body}
    </main>
  </div>`;
}

const greet = () => { const hr = new Date().getHours(); return hr < 5 ? 'Boa madrugada' : hr < 12 ? 'Bom dia' : hr < 18 ? 'Boa tarde' : 'Boa noite'; };
const SUBS = { Planejar: 'Organize o que vem pela frente.', Foco: 'Cronômetro, matérias e histórico de estudos.', Água: 'Acompanhe sua hidratação do dia.', Finanças: 'Contas, entradas e saídas, digitadas por você.', Ciclo: 'Para quem menstrua e quer acompanhar o próprio padrão.', Ajustes: 'Deixe o Aurora do seu jeito.' };
const pageHead = (_k, title, extra = '') => h`<header class="pagehead"><div><h1>${title}<i>.</i></h1>${SUBS[title] ? h`<p>${SUBS[title]}</p>` : ''}</div>${extra}</header>`;
const empty = (title, text, action = '', iconName = 'sparkles') => h`<div class="empty"><span class="eic">${icon(iconName, 30)}</span><b>${title}</b><span>${text}</span>${action}</div>`;
const ring = (done, total) => { const c = 2 * Math.PI * 32, pc = total ? done / total : 0; return h`<div class="ringw" role="img" aria-label="${done} de ${total} tarefas de hoje concluídas"><svg width="76" height="76" viewBox="0 0 76 76" aria-hidden="true"><circle class="ring-bg" cx="38" cy="38" r="32" fill="none" stroke-width="7"/><circle class="ring-fg" cx="38" cy="38" r="32" fill="none" stroke-width="7" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - pc)).toFixed(1)}" transform="rotate(-90 38 38)"/></svg><div class="rt">${done}/${total}</div></div>`; };
const areaOn = (a) => S.settings.areas[a];
function gate(area, name) {
  if (areaOn(area)) return null;
  return h`<div class="card">${empty(name + ' está desligado', 'Esta área é opcional. Ative quando quiser; você pode desligar depois sem perder o que registrou.', h`<button class="btn primary" data-action="enable-area" data-area="${area}">Ativar ${name}</button>`)}</div>`;
}
const AREA_LINKS = () => [['financas', 'Finanças', 'wallet', 'finances'], ['estudos', 'Estudos', 'book', 'studies'], ['agua', 'Água', 'droplet', 'water'], ['ciclo', 'Ciclo', 'heart', 'cycle']].filter(([, , , a]) => areaOn(a) && (a !== 'cycle' || cycleAvailable()));
function areaNav(cur) {
  const items = AREA_LINKS();
  if (items.length < 2) return '';
  return h`<nav class="areanav scroll-x" aria-label="Áreas">${items.map(([id, l, ic]) => h`<a href="#${id}" ${id === cur ? raw('aria-current="page"') : ''}>${icon(ic, 16)}${l}</a>`)}</nav>`;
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
      <span class="meta">${due}${t.priority === 'high' ? h`<span class="m-hi">${icon('flag', 12)}Alta</span>` : t.priority === 'low' ? h`<span>Prioridade baixa</span>` : ''}${t.repeat && t.repeat !== 'none' ? h`<span class="mi" title="${REPEATS[t.repeat]}">${icon('repeat', 12)}${REPEATS[t.repeat]}</span>` : ''}${t.remind != null && t.time ? h`<span class="mi" title="Lembrete">${icon('bell', 12)}</span>` : ''}${subs.length ? h`<span class="mi">${icon('list', 12)}${sd}/${subs.length}</span>` : ''}${t.notes ? h`<span class="mi" title="Tem notas">${icon('note', 12)}</span>` : ''}${(t.tags || []).map((g) => h`<span class="tgx">#${g}</span>`)}${t.groupTitle ? h`<span>${icon('list', 12)} ${t.groupTitle}</span>` : ''}${t.sample ? h`<span>Exemplo</span>` : ''}</span></button>
    <button class="ibtn" data-action="del-task" data-id="${t.id}" aria-label="Excluir ${t.title}">${icon('trash', 18)}</button>
  </li>`;
}
const prioOptions = (cur) => Object.entries(PRIO).map(([k, v]) => h`<option value="${k}" ${k === cur ? raw('selected') : ''}>${v}</option>`);

/* ---------- gráfico de barras semanal (SVG) ---------- */
function barChart(points, goal, unit) {
  const W = 320, H = 150, top = 14, bot = 24, bw = 28, gap = (W - bw * points.length) / (points.length + 1);
  const max = Math.max(goal || 0, ...points.map((p) => p.v), 1) * 1.1;
  const y = (v) => top + (H - top - bot) * (1 - v / max);
  const bars = points.map((p, i) => { const x = gap + i * (bw + gap), yy = y(p.v); return `<rect class="b ${p.today ? 'today' : ''}" x="${x}" y="${yy}" width="${bw}" height="${Math.max(0, H - bot - yy)}" rx="6"><title>${esc(p.label)}: ${p.v} ${unit}</title></rect><text x="${x + bw / 2}" y="${H - 7}" text-anchor="middle">${esc(p.label)}</text>`; }).join('');
  const g = goal ? `<line class="g" x1="0" x2="${W}" y1="${y(goal)}" y2="${y(goal)}"/><text x="${W}" y="${y(goal) - 4}" text-anchor="end">meta ${goal} ${unit}</text>` : '';
  const sum = points.map((p) => `${p.label}: ${p.v} ${unit}`).join(', ');
  return raw(`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Últimos 7 dias. ${esc(sum)}">${g}${bars}</svg>`);
}
const last7 = (valueOf) => Array.from({ length: 7 }, (_, i) => { const k = addDays(today(), i - 6); return { label: DIAS[pk(k).getDay()], v: valueOf(k), today: i === 6 }; });

/* ---------- render principal ---------- */
function applyTheme(theme) {
  const r = document.documentElement, L = S.settings.look, th = theme || S.settings.theme, [p, pd] = paletteColors(th, L);
  r.setAttribute('data-palette', th); r.style.setProperty('--p', p); r.style.setProperty('--pd', pd);
  if (L.mode === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', L.mode);
  r.setAttribute('data-density', L.density); r.setAttribute('data-fs', L.font);
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.content = getComputedStyle(r).getPropertyValue('--bg').trim();
}
const MODE_NEXT = { auto: 'light', light: 'dark', dark: 'auto' }, MODE_NAME = { auto: 'automático', light: 'claro', dark: 'escuro' }, MODE_IC = { auto: 'monitor', light: 'sun', dark: 'moon' };
function modeBtn(cls) { const m = S.settings.look.mode; return h`<button type="button" class="${cls}" data-action="look-cycle" aria-label="${'Tema ' + MODE_NAME[m] + '. Tocar para alternar'}" title="${'Tema: ' + MODE_NAME[m]}">${icon(MODE_IC[m], 18)}${cls === 'nl nlb' ? h`<span>Tema: ${MODE_NAME[m]}</span>` : ''}</button>`; }
function render() {
  ui.dirty = false;
  applyTheme();
  const routeChanged = renderedRoute !== null && renderedRoute !== ui.route;
  const keep = {};
  $$('[data-keep]').forEach((el) => { if (el.id) keep[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
  const af = document.activeElement && document.activeElement.id;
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
  ui.toast = { msg, undo };
  ui.toastT = setTimeout(() => { ui.toast = null; renderToast(); }, undo ? 7000 : 3500);
  renderToast();
}
function renderToast() {
  let el = $('#toast');
  if (!ui.toast) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.innerHTML = h`<span>${ui.toast.msg}</span>${ui.toast.undo ? h`<button data-action="undo">Desfazer</button>` : ''}`.s;
}
function nav(route) { if (location.hash.slice(1) !== route) location.hash = route; else render(); }
function onRoute() {
  let r = location.hash.slice(1);
  if (!r && !ui.booted) {
    r = document.querySelector('meta[name="aurora-route"]')?.content || S.settings.look.start;
    if (r !== 'inicio') history.replaceState(null, '', '#' + r);
  }
  ui.booted = true;
  const resolved = resolveRoute(r, new Set(Object.keys(ROUTES)));
  ui.route = resolved.route;
  ui.focusActive = resolved.focusActive;
  if (resolved.replaceHash) history.replaceState(null, '', '#' + resolved.replaceHash);
  if (ui.route === 'ciclo' && !cycleAvailable()) { ui.route = 'inicio'; history.replaceState(null, '', '#inicio'); }
  render();
  window.scrollTo(0, 0);
}

/* ========== Páginas: Início, Planejar, Foco ========== */
const todayTasks = () => S.tasks.filter((t) => t.dueDate && t.dueDate <= today() && taskVisible(t)).sort((a, b) => a.dueDate.localeCompare(b.dueDate) || (a.time || '99:99').localeCompare(b.time || '99:99'));
const studySecs = (t, now = Date.now()) => t.elapsedSeconds + (t.startedAt ? Math.max(0, Math.floor((now - t.startedAt) / 1000)) : 0);
function pomoState(secs, pom) {
  const focusSeconds = Math.max(1, Number(pom.focusMin) || 25) * 60;
  const breakSeconds = Math.max(1, Number(pom.breakMin) || 5) * 60;
  const cycleSeconds = focusSeconds + breakSeconds;
  const position = secs % cycleSeconds;
  return { focusSeconds, breakSeconds, cycleSeconds, position, isBreak: position >= focusSeconds };
}
function pomoMessage(secs, pom, running) {
  if (!running) {
    const intro = secs ? 'Sessão pausada. ' : '';
    return `${intro}Ciclos de ${pom.focusMin} min de foco e ${pom.breakMin} min de pausa. O cronômetro não pausa sozinho.`;
  }
  const state = pomoState(secs, pom);
  return state.isBreak
    ? `Hora de uma pausa de ${pom.breakMin} min. Você pode pausar o cronômetro.`
    : `Foco: ${Math.floor(state.position / 60)} de ${pom.focusMin} min.`;
}
function pomoPhaseLabel(secs, pom, running) {
  if (!pom.on) return running ? 'Em andamento' : secs ? 'Sessão pausada' : 'Cronômetro de estudos';
  if (!running) return secs ? (pomoState(secs, pom).isBreak ? 'Pausa pausada' : 'Foco pausado') : 'Pomodoro pronto';
  return pomoState(secs, pom).isBreak ? 'Pausa sugerida' : 'Foco em andamento';
}
const sessionsOn = (k) => S.sessions.filter((s) => isoDay(s.completedAt) === k);
const studyOn = (k) => sessionsOn(k).reduce((a, s) => a + s.durationSeconds, 0);
const waterOn = (k) => S.water.filter((w) => isoDay(w.at) === k).reduce((a, w) => a + w.ml, 0);
const sampleBanner = () => S.settings.prefs.sample ? h`<div class="notice warn" role="note">${icon('info', 18)}<div class="grow">Você está vendo dados de exemplo. Eles ajudam a conhecer o app, mas não são seus.</div><button class="btn sm" data-action="clear-sample">Limpar exemplos</button></div>` : '';

function viewInicio() {
  const name = S.settings.profile.name.trim();
  const tt = todayTasks(), pend = tt.filter((t) => !t.done), doneN = tt.length - pend.length;
  const inbox = S.tasks.filter((t) => !t.dueDate && !t.done);
  const goal = S.settings.prefs.studyGoalMin, running = S.timer.startedAt !== null;
  const lead = !tt.length ? 'Seu dia está livre por enquanto. Que tal planejar algo?' : pend.length ? `Você tem ${pend.length} ${plural(pend.length, 'tarefa pendente', 'tarefas pendentes')} para hoje.` : 'Tudo concluído por hoje. Aproveite o resto do dia.';
  return h`
    <header class="home-head" aria-labelledby="hi"><div><p class="date">${cap(longDate(today()))}</p><h1 id="hi">${greet()}${name ? ', ' + name : ''}<i>.</i></h1><p class="lead">${lead}</p></div>${tt.length ? ring(doneN, tt.length) : ''}</header>
    <section class="home-tools" aria-labelledby="home-tools-title">
      <div class="head"><h2 id="home-tools-title">O que você pode fazer<i>.</i></h2></div>
      <div class="home-tool-grid">
        <a class="home-tool" href="#planejar"><span class="home-tool-icon">${icon('calendarCheck', 20)}</span><span><b>Planejar</b><small>Tarefas, prazos, calendário e planos por etapas.</small></span>${icon('chevRight', 18, 'home-tool-go')}</a>
        <a class="home-tool" href="#estudos"><span class="home-tool-icon">${icon('book', 20)}</span><span><b>Foco <i class="badge">Opcional</i></b><small>Cronômetro, matérias e histórico de estudos.</small></span>${icon('chevRight', 18, 'home-tool-go')}</a>
      </div>
    </section>
    ${sampleBanner()}
    <div class="home-dashboard">
      <div class="home-primary">
        <section class="strip" aria-label="Resumo do dia">
          <a href="#estudos" data-action="focus-go"><b>${dur(studyOn(today()))}</b><span>estudo hoje · abrir Foco</span></a>
          <a href="#planejar" data-action="filter-inbox"><b>${inbox.length}</b><span>sem data</span></a>
          ${areaOn('water') ? h`<a href="#agua"><b>${(waterOn(today()) / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} L</b><span>água de ${(S.settings.prefs.waterGoalMl / 1000).toLocaleString('pt-BR')} L</span></a>` : ''}
        </section>
        <section class="card" aria-labelledby="th"><div class="head"><h2 id="th">Hoje<i>.</i></h2><a class="btn ghost sm" href="#planejar">Ver tudo</a></div>
          <form class="qa" data-form="quick-task"><div class="qa-main"><label class="sr" for="qt">Nova tarefa para hoje</label><input type="text" id="qt" data-keep name="title" placeholder="Adicionar tarefa para hoje" maxlength="120" autocomplete="off"><button class="qa-add" type="submit" aria-label="Adicionar tarefa">${icon('plus', 22)}</button></div></form>
          ${tt.length ? h`<ul class="list">${tt.map(taskRow)}</ul>` : empty('Nada marcado para hoje', 'Adicione uma tarefa acima ou monte um plano por etapas.', h`<button class="btn" data-action="focus-quick-task">${icon('plus', 16)}Adicionar tarefa</button>`, 'calendarCheck')}
        </section>
      </div>
      <section class="home-areas" aria-labelledby="ar"><div class="head"><h2 id="ar">Áreas opcionais<i>.</i></h2><a class="btn ghost sm" href="#config">Gerenciar</a></div>${areaTiles()}</section>
    </div>`;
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
      hasTasks ? 'Troque o filtro ou limpe a busca.' : 'Adicione a primeira acima ou monte um plano por etapas.',
      hasTasks ? '' : h`<button class="btn" data-action="focus-task-title">${icon('plus', 16)}Adicionar primeira tarefa</button>`,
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
      <form class="aibar" data-form="cal-add" style="border-radius:14px"><label class="sr" for="cal-t">Nova tarefa neste dia</label><input type="text" id="cal-t" name="title" data-keep maxlength="120" placeholder="Adicionar tarefa neste dia" autocomplete="off"><button class="btn sm" type="submit">${icon('plus', 16)}</button></form></section>`;
}
function viewPlanejar() {
  const f = ui.filters;
  return h`${ui.focusActive ? areaNav('estudos') : ''}${pageHead('', ui.focusActive ? 'Foco' : 'Planejar', ui.focusActive ? h`<button class="btn sm" data-action="plan-home">${icon('calendarCheck', 16)}Voltar ao planejamento</button>` : h`<span class="row" style="gap:8px"><button class="btn sm" data-action="plan-open">${icon('calendar', 16)}Plano por etapas</button></span>`)}
    ${ui.focusActive ? (gate('studies', 'Estudos') || focusSection()) : h`<section class="card focus-entry"><div><h2>Foco<i>.</i></h2><p class="small muted">Cronômetro, matérias e histórico de estudos em um só lugar.</p></div><button class="btn" data-action="focus-go">${icon('clock', 18)}Abrir Foco</button></section>`}
    ${ui.focusActive ? '' : h`
    <section class="card qa-card" aria-labelledby="nt"><h2 id="nt" class="sr">Nova tarefa</h2>
      <form class="qa" data-form="task"><div class="qa-main"><label class="sr" for="nt-title">Título da nova tarefa</label><input type="text" name="title" id="nt-title" data-keep maxlength="120" placeholder="O que precisa ser feito?" required autocomplete="off"><button class="qa-add" type="submit" aria-label="Adicionar tarefa">${icon('plus', 22)}</button></div>
        <div class="opts"><label class="mini"><span>Prazo</span><input type="date" name="due" id="nt-due" data-keep></label><label class="mini"><span class="sr">Prioridade</span><span aria-hidden="true" style="display:inline-flex">${icon('flag', 15)}</span><select name="priority" aria-label="Prioridade">${prioOptions('normal')}</select></label><label class="mini"><span>Hora</span><input type="time" name="time" aria-label="Hora"></label><label class="mini"><span>Repetir</span><select name="repeat" aria-label="Repetir">${Object.entries(REPEATS).map(([k, v]) => h`<option value="${k}">${v}</option>`)}</select></label></div></form></section>
    <section class="card plain" aria-labelledby="mt"><h2 id="mt" class="sr">Minhas tarefas</h2>
      <div class="seg" role="group" aria-label="Modo de visualização"><button type="button" aria-pressed="${ui.planView === 'lista'}" data-action="plan-view" data-v="lista">${icon('list', 16)}Lista</button><button type="button" aria-pressed="${ui.planView === 'calendario'}" data-action="plan-view" data-v="calendario">${icon('calendar', 16)}Calendário</button></div>
      ${ui.planView === 'calendario' ? taskCalendar() : h`<div class="scroll-x" role="group" aria-label="Filtrar tarefas">${FILTERS.map(([k, l]) => h`<button class="chip" aria-pressed="${f.f === k}" data-action="set-filter" data-f="${k}">${l}</button>`)}${allTags().map((g) => h`<button class="chip" aria-pressed="${f.f === 'etq:' + g}" data-action="set-filter" data-f="${'etq:' + g}">#${g}</button>`)}</div>
      <div class="row"><label class="search"><span class="sr">Buscar tarefas</span>${icon('search', 18)}<input type="search" id="q" data-keep value="${f.q}" placeholder="Buscar tarefas" data-input="search"></label>
        <label style="flex:0 0 132px"><span class="sr">Ordenar</span><select id="sortsel" data-change="sort">${[['prazo', 'Por prazo'], ['prioridade', 'Prioridade'], ['recentes', 'Recentes'], ['manual', 'Manual']].map(([k, l]) => h`<option value="${k}" ${f.sort === k ? raw('selected') : ''}>${l}</option>`)}</select></label></div>
      <div id="task-results" aria-live="polite">${taskListHtml()}</div>`}</section>
    ${plansHtml()}`}`;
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
  const t = S.timer, running = t.startedAt !== null, secs = studySecs(t), subs = activeSubjects();
  const goal = S.settings.prefs.studyGoalMin, todayMin = Math.round(studyOn(today()) / 60);
  const pc = clamp(Math.round(todayMin / goal * 100), 0, 100);
  const hist = [...S.sessions].sort((a, b) => b.completedAt.localeCompare(a.completedAt)).slice(0, 15);
  const pom = S.settings.prefs.pomodoro;
  const phase = pomoState(secs, pom);
  const dialCircumference = 2 * Math.PI * 50;
  if (!studiesTemplate) {
    if (!studiesTemplateError) return h`<section class="card" role="status">Carregando Estudos…</section>`;
    return h`<section class="card" role="alert"><p>Não foi possível carregar a área de Estudos.</p><button class="btn" data-action="retry-studies-template">Tentar novamente</button></section>`;
  }
  const slots = {
    'subject-disabled': running ? 'disabled' : '',
    'subject-prompt': h`${subs.length ? 'Escolha uma matéria' : 'Cadastre uma matéria para começar'}`.s,
    'subject-options': h`${subs.map((s) => h`<option value="${s.id}" ${s.id === t.subjectId ? raw('selected') : ''}>${s.name}</option>`)}`.s,
    clock: h`${clock(secs)}`.s,
    'timer-state': h`${running ? 'Sessão em andamento' : secs ? 'Sessão pausada' : 'Pronto para começar'}`.s,
    'phase-label': h`${pomoPhaseLabel(secs, pom, running)}`.s,
    'timer-progress': h`${(dialCircumference * (1 - (pom.on ? phase.position / phase.cycleSeconds : 0))).toFixed(1)}`.s,
    'timer-controls': h`<button class="btn primary" data-action="toggle-timer" ${!subs.length && !running ? raw('disabled') : ''}>${icon(running ? 'pause' : 'play', 18)}${running ? 'Pausar' : secs ? 'Retomar' : 'Iniciar'}</button>${secs > 0 || running ? h`<button class="btn" data-action="finish-timer">${icon('check', 18)}Concluir</button><button class="btn ghost" data-action="discard-timer">Descartar</button>` : ''}`.s,
    'pomodoro-notice': pom.on ? h`<p class="focus-pomo-note" id="pomo" role="status">${icon('clock', 18)}<span id="pomo-copy">${pomoMessage(secs, pom, running)}</span></p>`.s : '',
    'goal-label': h`${todayMin} de ${goal} min`.s,
    'goal-progress': h`${pc}`.s,
    'study-chart': h`${barChart(last7((k) => Math.round(studyOn(k) / 60)), goal, 'min')}`.s,
    'subjects-open': ui.openDetails.subj || !S.subjects.length ? 'open' : '',
    'subjects-icon': icon('book', 18).s,
    'chevron-icon': icon('chevDown', 16, 'chev').s,
    'subjects-count': h`${S.subjects.length}`.s,
    'add-icon': icon('plus', 18).s,
    'subjects-list': S.subjects.length ? h`<ul class="list">${S.subjects.map((s) => h`<li><div class="grow ttl">${s.name} ${s.archived ? h`<span class="badge">Arquivada</span>` : ''}</div><button class="btn sm" data-action="arch-subject" data-id="${s.id}">${s.archived ? 'Reativar' : 'Arquivar'}</button><button class="ibtn" data-action="del-subject" data-id="${s.id}" aria-label="Remover matéria ${s.name}">${icon('trash', 18)}</button></li>`)}</ul>`.s : '',
    'manual-open': ui.openDetails.man ? 'open' : '',
    'manual-icon': icon('plus', 18).s,
    'manual-subject-options': h`${S.subjects.map((s) => h`<option value="${s.id}">${s.name}</option>`)}`.s,
    today: h`${today()}`.s,
    'manual-submit-disabled': S.subjects.length ? '' : 'disabled',
    'session-history': hist.length ? h`<ul class="list">${hist.map((s) => h`<li><div class="grow"><div class="ttl">${s.subjectName}</div><span class="small muted">${shortDate(isoDay(s.completedAt))} · ${dur(s.durationSeconds)}</span></div><button class="ibtn" data-action="edit-session" data-id="${s.id}" aria-label="Editar sessão de ${s.subjectName}">${icon('pencil', 18)}</button><button class="ibtn" data-action="del-session" data-id="${s.id}" aria-label="Excluir sessão de ${s.subjectName}">${icon('trash', 18)}</button></li>`)}</ul>`.s : empty('Nenhuma sessão ainda', 'Conclua uma sessão no cronômetro ou registre uma manualmente.').s,
  };
  return raw(renderStudiesTemplate(studiesTemplate, slots));
}

/* ========== Páginas: Início, Planejar, Água, Finanças, Ciclo, Ajustes ========== */
function areaTiles() {
  const defs = [['studies', 'estudos', 'book'], ['finances', 'financas', 'wallet'], ['water', 'agua', 'droplet'], ['cycle', 'ciclo', 'heart']].filter(([a]) => a !== 'cycle' || cycleAvailable());
  const info = {
    studies: () => { const secs = studyOn(today()), goal = Math.max(1, S.settings.prefs.studyGoalMin); return [dur(secs), `de ${goal} min de meta hoje`, clamp(Math.round(secs / (goal * 60) * 100), 0, 100)]; },
    water: () => { const t = waterOn(today()), g = S.settings.prefs.waterGoalMl; return [`${(t / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} L`, `de ${(g / 1000).toLocaleString('pt-BR')} L hoje`, clamp(Math.round(t / g * 100), 0, 100)]; },
    finances: () => S.finance.accounts.length ? [brl(S.finance.accounts.reduce((s, a) => s + accBalance(a), 0)), 'saldo nas contas'] : ['Sem contas', 'cadastre a primeira'],
    cycle: () => { const st = cycleStats(); return st.next ? [shortDate(st.next), 'próximo início estimado'] : ['—', 'registre 2 períodos para estimar']; },
  };
  return h`<div class="tiles">${defs.map(([a, r, ic]) => {
      if (!areaOn(a)) return h`<button class="tile off" data-action="enable-area" data-area="${a}"><span class="mk" data-area="${a}">${icon(ic, 22)}</span><h3>${AREAS[a][0]}</h3><span class="v">Ativar</span><span class="s">${AREAS[a][1]}</span></button>`;
      const [v, s, pc] = info[a]();
      return h`<a class="tile" href="#${r}"><span class="go">${icon('chevRight', 18)}</span><span class="mk" data-area="${a}">${icon(ic, 22)}</span><h3>${AREAS[a][0]}</h3><span class="v">${v}</span><span class="s">${s}</span>${pc !== undefined ? h`<div class="bar" aria-hidden="true" style="margin-top:6px"><span style="width:${pc}%"></span></div>` : ''}</a>`;
    })}</div>`;
}

function requestWaterTemplate() {
  if (waterTemplate || waterTemplatePromise) return;
  waterTemplateError = false;
  waterTemplatePromise = loadWaterTemplate().then(
    (template) => {
      waterTemplate = template;
      waterTemplatePromise = null;
      if (ui.route === 'agua') render();
    },
    (error) => {
      waterTemplatePromise = null;
      waterTemplateError = true;
      console.error('Aurora: não foi possível carregar o template da área de Água.', error);
      if (ui.route === 'agua') render();
    },
  );
}

function viewAgua() {
  const g = gate('water', 'Água'); if (g) return h`${areaNav('agua')}${pageHead('Hidratação', 'Água')}${g}`;
  const goal = S.settings.prefs.waterGoalMl, tot = waterOn(today()), pc = clamp(Math.round(tot / goal * 100), 0, 100);
  const ents = S.water.filter((w) => isoDay(w.at) === today()).sort((a, b) => b.at.localeCompare(a.at));
  if (!waterTemplate) {
    if (!waterTemplatePromise && !waterTemplateError) requestWaterTemplate();
    const loading = waterTemplateError
      ? h`<section class="card" role="alert"><p>Não foi possível carregar a área de Água.</p><button class="btn" data-action="retry-water-template">Tentar novamente</button></section>`
      : h`<section class="card" role="status">Carregando Água…</section>`;
    return h`${areaNav('agua')}${pageHead('Hidratação', 'Água')}${loading}`;
  }
  const calculation = waterCalc(S.settings.profile);
  const slots = {
    'water-total': h`${tot.toLocaleString('pt-BR')}`.s,
    'water-goal': h`${goal.toLocaleString('pt-BR')}`.s,
    'goal-state': pc >= 100 ? 'ok' : '',
    'progress-label': h`${pc}%`.s,
    'progress-value': h`${pc}`.s,
    'water-actions': h`${[200, 300, 500].map((n) => h`<button class="chip" data-action="add-water" data-ml="${n}">${icon('plus', 14)}${n} ml</button>`)}`.s,
    'water-explanation': calculation
      ? h`<p class="small muted">${waterWhy(calculation)} Ajuste a meta em Ajustes.</p>`.s
      : h`<p class="small muted">Informe seu peso em Ajustes para ver uma meta calculada para você.</p>`.s,
    'weekly-chart': h`${barChart(last7(waterOn), goal, 'ml')}`.s,
    'water-history': ents.length
      ? h`<ul class="list">${ents.map((w) => h`<li>${icon('droplet', 18)}<div class="grow ttl">${w.ml} ml <span class="small muted">· ${new Date(w.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span></div><button class="ibtn" data-action="del-water" data-id="${w.id}" aria-label="Remover ${w.ml} ml">${icon('trash', 18)}</button></li>`)}</ul>`.s
      : empty('Nenhum registro hoje', 'Use os botões acima para registrar o que você bebeu.').s,
  };
  return h`${areaNav('agua')}${pageHead('Hidratação', 'Água')}${raw(renderWaterTemplate(waterTemplate, slots))}`;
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
function topSymptoms() {
  const from = addDays(today(), -90), cnt = {};
  Object.entries(S.cycleLog).forEach(([k, l]) => { if (k < from) return; ['pain', 'mood', 'digestion', 'skin'].forEach((c) => (l[c] || []).forEach((v) => { const key = c + ':' + v; cnt[key] = (cnt[key] || 0) + 1; })); ['energy', 'sleep'].forEach((c) => { if (l[c]) { const key = c + ':' + l[c]; cnt[key] = (cnt[key] || 0) + 1; } }); });
  return Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([key, n]) => { const [c, v] = key.split(':'); return [cycLabel(c, v), n]; });
}
function viewCiclo() {
  const g = gate('cycle', 'Ciclo'); if (g) return h`${areaNav('ciclo')}${pageHead('Registro', 'Ciclo')}${g}`;
  const st = cycleStats(), tdy = today(), sel = ui.cycDay && ui.cycDay <= tdy ? ui.cycDay : tdy, log = dayLog(sel);
  const ym = ui.calMonth, [y, m] = ym.split('-').map(Number), first = new Date(y, m - 1, 1), nDays = new Date(y, m, 0).getDate();
  const strip = Array.from({ length: 14 }, (_, i) => addDays(tdy, i - 13));
  const dn = cycleDayNumber(sel, st);
  const cells = []; for (let i = 0; i < (first.getDay() + 7 - weekStartDay()) % 7; i++) cells.push('<span></span>');
  for (let d = 1; d <= nDays; d++) { const k = `${ym}-${pad(d)}`, fut = k > tdy; cells.push(`<button type="button" class="${st.set.has(k) ? 'm' : st.next === k ? 'p' : ''} ${k === tdy ? 't' : ''} ${k === sel ? 's' : ''} ${hasAnyLog(S.cycleLog[k]) ? 'l' : ''}" ${fut ? 'disabled' : ''} data-action="cyc-day" data-d="${k}" aria-label="${d} de ${MESES_L[m - 1]}${st.set.has(k) ? ', período' : ''}${hasAnyLog(S.cycleLog[k]) ? ', com registro' : ''}">${d}</button>`); }
  const top = topSymptoms();
  return h`${areaNav('ciclo')}${pageHead('Registro', 'Ciclo')}
    <section class="stats"><div class="stat"><b>${dn ? 'Dia ' + dn : '—'}</b><span>${dn ? 'do ciclo em ' + shortDate(sel) : 'Marque o fluxo para começar'}</span></div><div class="stat"><b>${st.avg ? st.avg + ' dias' : '—'}</b><span>duração média do ciclo</span></div><div class="stat"><b>${st.next ? shortDate(st.next) : '—'}</b><span>${st.next ? 'próximo início estimado' : 'precisa de 2 períodos'}</span></div></section>
    <section class="card" aria-labelledby="cd"><div class="head"><h2 id="cd">${sel === tdy ? 'Hoje' : cap(longDate(sel))}<i>.</i></h2>${hasAnyLog(log) ? h`<button class="btn ghost sm" data-action="cyc-clear">Limpar o dia</button>` : ''}</div>
      <div class="scroll-x" role="group" aria-label="Escolher o dia">${strip.map((k) => h`<button type="button" class="dchip ${k === sel ? 'on' : ''} ${st.set.has(k) ? 'per' : ''}" data-action="cyc-day" data-d="${k}" aria-pressed="${k === sel}" aria-label="${longDate(k)}${st.set.has(k) ? ', período' : ''}"><span>${DIAS[pk(k).getDay()]}</span><b>${pk(k).getDate()}</b><i class="${hasAnyLog(S.cycleLog[k]) ? 'on' : ''}"></i></button>`)}</div>
      ${CYC.map((c) => { const cur = c.single ? (log[c.id] ? [log[c.id]] : []) : (log[c.id] || []); return h`<div class="sym" role="group" aria-label="${c.title}"><h3>${icon(CYC_ICON[c.id], 16)}${c.title}</h3><div class="chips">${c.opts.map(([v, l]) => h`<button type="button" class="chip" aria-pressed="${cur.includes(v)}" data-action="cyc-opt" data-c="${c.id}" data-v="${v}">${l}</button>`)}</div></div>`; })}
      <label class="f">Anotações do dia<textarea id="cnote" data-change="cyc-note" maxlength="500" rows="2" placeholder="Algo que você queira lembrar…">${log.note || ''}</textarea></label></section>
    <section class="card"><div class="head"><button class="ibtn" data-action="cal-month" data-n="-1" aria-label="Mês anterior">${icon('chevLeft', 20)}</button><h2>${cap(ymLabel(ym))}</h2><button class="ibtn" data-action="cal-month" data-n="1" aria-label="Próximo mês">${icon('chevRight', 20)}</button></div>
      <div class="cal">${raw(DIAS.map((d) => `<b>${d}</b>`).join('') + cells.join(''))}</div>
      <p class="fine"><span class="lg m"></span>período <span class="lg p"></span>estimativa <span class="lg l"></span>com registro</p></section>
    ${top.length ? h`<section class="card"><h2>Mais frequentes nos últimos 90 dias<i>.</i></h2><ul class="list">${top.map(([l, n]) => h`<li><span class="grow ttl">${l}</span><span class="badge">${n} ${plural(n, 'dia', 'dias')}</span></li>`)}</ul></section>` : ''}
    <div class="notice">${icon('info', 18)}<span>Para quem menstrua e quer entender o próprio padrão. As estimativas são médias simples dos seus registros: não substituem orientação médica e não servem como método contraceptivo.</span></div>`;
}

/* ---------- Ajustes ---------- */
function aparencia(s) {
  const L = s.look, seg = (k, opts) => h`<div class="seg" role="group">${opts.map(([v, l, ic]) => h`<button type="button" aria-pressed="${String(L[k]) === String(v)}" data-action="look" data-k="${k}" data-v="${v}">${ic ? icon(ic, 16) : ''}${l}</button>`)}</div>`;
  const grp = (t, body) => h`<div class="f"><span class="lbl">${t}</span>${body}</div>`;
  return h`<section class="card"><h2>Aparência<i>.</i></h2>
    ${grp('Tema', seg('mode', [['auto', 'Automático', 'monitor'], ['light', 'Claro', 'sun'], ['dark', 'Escuro', 'moon']]))}
    ${grp('Cor de destaque', h`<div class="swatches" role="group" aria-label="Cor de destaque">${Object.entries(PALETTES).map(([k, [n, c]]) => h`<button type="button" class="swatch" aria-pressed="${s.theme === k}" data-action="set-theme" data-v="${k}"><i style="background:${c}"></i>${n}</button>`)}
      <label class="swatch" aria-pressed="${s.theme === 'custom'}"><i style="background:${s.theme === 'custom' ? paletteColors('custom', L)[0] : 'conic-gradient(#e0507a,#e8a33a,#6cc070,#3fa7d6,#8a6ae0,#e0507a)'}"></i>Outra cor<input type="color" class="sr" data-change="look-custom" value="${L.custom}" aria-label="Escolher outra cor"></label></div>`)}
    ${grp('Tamanho do texto', seg('font', [['s', 'Pequeno'], ['m', 'Médio'], ['l', 'Grande']]))}
    ${grp('Espaçamento', seg('density', [['comfy', 'Confortável'], ['compact', 'Compacto']]))}
    ${grp('A semana começa na', seg('weekStart', [[1, 'Segunda'], [0, 'Domingo']]))}
    <label class="f">Página ao abrir o app<select data-change="look-start">${Object.entries(START_PAGES).map(([k, v]) => h`<option value="${k}" ${L.start === k ? raw('selected') : ''}>${v}</option>`)}</select></label>
  </section>`;
}
function profileSettings(s) {
  const p = s.profile, wc = waterCalc(p);
  return h`<section class="card" aria-labelledby="settings-profile-title"><h2 id="settings-profile-title">Seu perfil<i>.</i></h2>
    <label class="f">Como você quer ser chamada(o)?<input type="text" id="pname" data-keep data-change="name" value="${p.name}" maxlength="50" autocomplete="given-name"></label>
    <div><h3>Sobre você</h3><p class="small muted">Opcional. Serve só para personalizar o app e fica com você.</p></div>
    <div class="form"><label class="f">Sexo<select data-change="p-sex">${Object.entries(SEX).map(([k, v]) => h`<option value="${k}" ${p.sex === k ? raw('selected') : ''}>${v}</option>`)}<option value="" ${p.sex === '' ? raw('selected') : ''}>Prefiro não dizer</option></select></label><label class="f">Idade<input type="number" id="pa" data-change="p-age" min="5" max="120" value="${p.age ?? ''}"></label><label class="f">Peso (kg)<input type="text" id="pk" data-change="p-kg" inputmode="decimal" value="${p.weightKg ?? ''}"></label><label class="f">Altura (cm)<input type="number" id="ph" data-change="p-height" min="80" max="250" value="${p.heightCm ?? ''}"></label></div>
    ${wc ? h`<div class="notice">${icon('droplet', 18)}<div class="grow"><b>Meta de água sugerida: ${wc.ml.toLocaleString('pt-BR')} ml por dia</b><br><span class="small">${waterWhy(wc)} É uma referência geral para adultos saudáveis. Em calor, treino intenso, gravidez ou amamentação costuma precisar de mais. Com doença renal, cardíaca ou orientação médica de limitar líquidos, siga seu médico.</span></div></div><div class="row"><button class="btn sm" data-action="suggest-water" ${wc.ml === s.prefs.waterGoalMl ? raw('disabled') : ''}>${wc.ml === s.prefs.waterGoalMl ? 'Meta já aplicada' : 'Usar esta meta'}</button></div>` : ''}
  </section>`;
}

const SETTINGS_SECTIONS = [
  ['profile', 'Seu perfil', 'user', 'Nome e informações opcionais'],
  ['appearance', 'Aparência', 'sun', 'Tema, cores e densidade'],
  ['areas', 'Áreas', 'grid', 'Ativar ou desativar áreas'],
  ['preferences', 'Preferências', 'sliders', 'Metas, foco e contas'],
  ['data', 'Dados e backup', 'archive', 'Importação e cópias de segurança'],
];
function areasSettings(s) {
  return h`<section class="card"><h2>Áreas opcionais<i>.</i></h2><div class="settings-options">${Object.entries(AREAS).filter(([a]) => a !== 'cycle' || cycleAvailable()).map(([a, [n, d]]) => h`<label class="setting-toggle"><input type="checkbox" data-change="area" data-area="${a}" ${s.areas[a] ? raw('checked') : ''}><span class="setting-toggle-copy"><b>${n}</b><span>${d}</span></span></label>`)}</div></section>`;
}
function preferencesSettings(s, p) {
  return h`<section class="card"><h2>Metas e foco<i>.</i></h2><div class="form"><label class="f">Estudo por dia (min)<input type="number" id="sg" data-keep data-change="goal-study" min="10" max="1440" value="${p.studyGoalMin}"></label><label class="f">Água por dia (ml)<input type="number" id="wg" data-keep data-change="goal-water" min="500" max="10000" step="50" value="${p.waterGoalMl}"></label></div>
    <label class="setting-toggle"><input type="checkbox" data-change="pomo" ${p.pomodoro.on ? raw('checked') : ''}><span class="setting-toggle-copy"><b>Aviso de pausa (Pomodoro)</b><span>Avisa quando começa a pausa; o cronômetro não pausa nem toca som.</span></span></label>
    ${p.pomodoro.on ? h`<div class="form"><label class="f">Foco (min)<input type="number" id="pf" data-keep data-change="pomo-f" min="5" max="120" value="${p.pomodoro.focusMin}"></label><label class="f">Pausa (min)<input type="number" id="pb" data-keep data-change="pomo-b" min="1" max="60" value="${p.pomodoro.breakMin}"></label></div>` : ''}</section>
    <section class="card"><h2>Tipos de conta<i>.</i></h2><div class="chips" role="group" aria-label="Tipos de conta">${Object.entries(ACCOUNT_TYPES).map(([k, n]) => h`<button class="chip" aria-pressed="${s.accountTypes.includes(k)}" data-action="toggle-acc" data-v="${k}">${n}</button>`)}</div></section>`;
}
function dataSettings(p) {
  return h`<section class="card"><h2>Seus dados<i>.</i></h2>
    <p class="small muted">Seus dados ficam apenas neste navegador. Exporte um backup de tempos em tempos.${p.lastBackup ? ' Último backup: ' + shortDate(isoDay(p.lastBackup)) + '.' : ''}</p>
    ${Object.keys(ui.integrityIssues).length ? h`<div class="notice warn" role="alert"><span>Há dados locais inválidos em ${Object.keys(ui.integrityIssues).join(', ')}. Os valores originais continuam preservados e não serão sobrescritos. Importe um backup confiável para recuperar os dados; também baixe uma cópia bruta antes de substituir.</span></div><button class="btn" data-action="recovery-export">${icon('download', 18)}Baixar cópia de recuperação</button>` : ''}
    <div class="row"><button class="btn" data-action="export">${icon('download', 18)}Exportar backup</button><label class="btn" style="cursor:pointer">${icon('upload', 18)}Importar backup<input type="file" accept="application/json,.json" data-change="import" class="sr"></label></div>
    <p class="err" id="imperr" role="alert"></p>
    <p class="small muted">Compatível com os backups do Aurora no GitHub (versões 1 e 2).</p></section>
    <section class="card"><h2>Zona de cuidado<i>.</i></h2>
    <div class="row"><button class="btn" data-action="load-sample">Carregar dados de exemplo</button>
    ${ui.confirmWipe ? h`<span class="row"><span class="small">Apagar todos os dados deste navegador?</span><button class="btn danger" data-action="wipe">Sim, apagar</button><button class="btn" data-action="wipe-cancel">Cancelar</button></span>` : h`<button class="btn danger" data-action="wipe-ask">${icon('trash', 18)}Apagar todos os dados</button>`}</div></section>`;
}
function settingsSectionContent(s, p) {
  switch (ui.settingsTab) {
    case 'appearance': return aparencia(s);
    case 'areas': return areasSettings(s);
    case 'preferences': return preferencesSettings(s, p);
    case 'data': return dataSettings(p);
    default: return profileSettings(s);
  }
}
function viewConfig() {
  const s = S.settings, p = s.prefs;
  const selected = SETTINGS_SECTIONS.some(([id]) => id === ui.settingsTab) ? ui.settingsTab : 'profile';
  const content = settingsSectionContent(s, p);
  return h`${pageHead('Preferências', 'Ajustes')}
    <div class="settings-layout">
      <nav class="settings-menu" aria-label="Opções de Ajustes">${SETTINGS_SECTIONS.map(([id, label, ic, description]) => h`<button type="button" class="settings-link" data-action="settings-section" data-settings-tab="${id}" ${selected === id ? raw('aria-current="page"') : ''}><span class="settings-link-icon">${icon(ic, 19)}</span><span class="settings-link-copy"><b>${label}</b><small>${description}</small></span>${icon('chevRight', 16, 'settings-link-arrow')}</button>`)}</nav>
      <div class="settings-content">${content}</div>
    </div>`;
}

const ROUTES = { inicio: viewInicio, planejar: viewPlanejar, agua: viewAgua, financas: viewFinancas, ciclo: viewCiclo, config: viewConfig };

/* ========== Diálogos ========== */
function profileSetupDraft() {
  const p = S.settings.profile;
  return { step: 0, name: p.name || '', sex: p.sex || '', age: p.age || '', kg: p.weightKg || '', height: p.heightCm || '', theme: S.settings.theme, areas: { ...S.settings.areas } };
}
function openProfileSetup() {
  if (S.settings.onboardingComplete || ui.dlg?.type === 'onboard') return;
  ui.returnDialog = ui.dlg;
  ui.dlg = { type: 'onboard', d: profileSetupDraft() };
  render();
}
function closeProfileSetup() {
  if (ui.dlg?.type !== 'onboard') return;
  ui.dlg = ui.returnDialog;
  ui.returnDialog = null;
  render();
}
const dlgOpen = (type, d = {}) => { ui.dlg = { type, d }; render(); };
const dlgClose = () => { if (ui.dlg?.type === 'onboard') { closeProfileSetup(); return; } ui.dlg = null; render(); };
const setPath = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); const t = ks.reduce((a, k) => a[k], o); t[last] = v; };
const dlgField = (label, inner, cls = '') => h`<label class="f ${cls}">${label}${inner}</label>`;
const dlgWrap = (body, foot) => h`<div class="dlg-body">${body}</div><div class="dlg-foot">${foot}</div>`;
const closeBtn = h`<button class="ibtn" data-action="dlg-close" aria-label="Fechar" style="margin:-8px -8px 0 0">${icon('close', 20)}</button>`;

function planTitles(d) {
  const lines = d.steps.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 12).map((x) => x.slice(0, 120));
  return lines.length ? lines : [d.goal.trim().slice(0, 120)];
}
function dlgTaskPlan() {
  const d = ui.dlg.d, titles = planTitles(d);
  if (d.confirm) return dlgWrap(h`<div class="wiz-h"><h2 id="dt">Descartar o que você escreveu?</h2><p>Seu objetivo e suas etapas ainda não foram salvos. Se fechar agora, o texto será descartado.</p></div>`,
    h`<button class="btn" data-action="dlg-close">Descartar</button><button class="btn primary" data-action="plan-keep">Continuar planejando</button>`);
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
  const d = ui.dlg.d, subs = d.subs || [];
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Editar tarefa<i>.</i></h2>${closeBtn}</div>
    <form id="dlgform" class="form" data-form="dlg-task">${dlgField('Título', h`<input id="f0" type="text" data-dlg="title" value="${d.title}" maxlength="120" required>`, 'full')}
      ${dlgField('Prazo', h`<input type="date" data-dlg="due" value="${d.due}">`)}${dlgField('Hora', h`<input type="time" data-dlg="time" value="${d.time || ''}">`)}
      ${dlgField('Repetir', h`<select data-dlg="repeat">${Object.entries(REPEATS).map(([k, v]) => h`<option value="${k}" ${k === (d.repeat || 'none') ? raw('selected') : ''}>${v}</option>`)}</select>`)}
      ${dlgField('Lembrete', h`<select data-dlg="remind" ${d.time ? '' : raw('disabled')}>${REMINDS.map(([k, v]) => h`<option value="${k}" ${String(d.remind == null ? '' : d.remind) === k ? raw('selected') : ''}>${v}</option>`)}</select>`)}
      ${d.time ? '' : h`<p class="tiny muted full" style="grid-column:1/-1;margin-top:-6px">Defina uma hora para ativar o lembrete. Ele aparece enquanto o Aurora está aberto.</p>`}
      ${dlgField('Prioridade', h`<select data-dlg="priority">${prioOptions(d.priority)}</select>`)}
      ${dlgField('Notas', h`<textarea data-dlg="notes" rows="3" maxlength="2000" placeholder="Detalhes, links, o que lembrar…">${d.notes || ''}</textarea>`, 'full')}</form>
    <div class="f"><span class="lbl">Etiquetas</span>
      ${(d.tags || []).length ? h`<div class="chips">${d.tags.map((g, i) => h`<span class="chip on tgchip">#${g}<button type="button" class="ibtn" data-action="tg-del" data-i="${i}" aria-label="Remover etiqueta ${g}">${icon('close', 14)}</button></span>`)}</div>` : ''}
      <form class="aibar" data-form="tg-add" style="border-radius:14px"><label class="sr" for="tgn">Nova etiqueta</label><input type="text" id="tgn" name="tg" maxlength="24" placeholder="Adicionar etiqueta" autocomplete="off"><button class="btn sm" type="submit">${icon('plus', 16)}Adicionar</button></form>
      ${allTags().filter((g) => !(d.tags || []).includes(g)).length ? h`<div class="chips">${allTags().filter((g) => !(d.tags || []).includes(g)).slice(0, 8).map((g) => h`<button type="button" class="chip" data-action="tg-pick" data-v="${g}">#${g}</button>`)}</div>` : ''}</div>
    <div class="f"><span class="lbl">Subtarefas${subs.length ? ` (${subs.filter((x) => x.done).length}/${subs.length})` : ''}</span>
      ${subs.length ? h`<ul class="list tight subl">${subs.map((x, i) => h`<li><button type="button" class="chk" role="checkbox" aria-checked="${!!x.done}" aria-label="${x.done ? 'Reabrir' : 'Concluir'}: ${x.title}" data-action="st-toggle" data-i="${i}"><span>${icon('check', 15)}</span></button><span class="grow ${x.done ? 'st-done' : ''}">${x.title}</span><button type="button" class="ibtn" data-action="st-del" data-i="${i}" aria-label="Remover ${x.title}">${icon('close', 18)}</button></li>`)}</ul>` : ''}
      <form class="aibar" data-form="st-add" style="border-radius:14px"><label class="sr" for="stn">Nova subtarefa</label><input type="text" id="stn" name="st" maxlength="100" placeholder="Adicionar subtarefa" autocomplete="off"><button class="btn sm" type="submit">${icon('plus', 16)}Adicionar</button></form></div>`,
    h`<button class="btn danger back" data-action="del-task-dlg" aria-label="Excluir tarefa">${icon('trash', 18)}</button><button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary" type="submit" form="dlgform">Salvar</button>`);
}
function dlgSession() {
  const d = ui.dlg.d;
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Editar sessão<i>.</i></h2>${closeBtn}</div>
    <form id="dlgform" class="form" data-form="dlg-session">${dlgField('Minutos', h`<input id="f0" type="number" min="1" max="1440" data-dlg="min" value="${d.min}" required>`)}${dlgField('Data', h`<input type="date" data-dlg="date" value="${d.date}" max="${today()}">`)}</form>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary" type="submit" form="dlgform">Salvar</button>`);
}

/* ---- Boas-vindas em 3 passos ---- */
const OB_AREAS = [['water', 'droplet'], ['finances', 'wallet'], ['cycle', 'heart']];
function dlgOnboard() {
  const d = ui.dlg.d, st = d.step, hasKg = num(d.kg) >= 20;
  const dots = h`<div class="steps" aria-label="Passo ${st + 1} de 3">${[0, 1, 2].map((i) => h`<i class="${i <= st ? 'on' : ''}"></i>`)}</div>`;
  let body, foot;
  if (st === 0) {
    body = h`${dots}<div class="wiz-h">${brandIcon(52)}<h2 id="dt">Oi! Vamos deixar o Aurora com a sua cara<i>.</i></h2><p>Esta configuração fica só neste navegador e é necessária para salvar tarefas e usar o Foco. Você pode cancelar e continuar explorando.</p></div>
      ${dlgField('Como você quer ser chamada(o)?', h`<input id="f0" type="text" data-dlg="name" value="${d.name}" maxlength="50" autocomplete="given-name" placeholder="Seu nome ou apelido">`)}
      <div class="f" role="group" aria-label="Cor do app"><span style="font-size:.8125rem;font-weight:600;color:var(--muted)">Escolha uma cor</span><div class="swatches">${Object.entries(PALETTES).map(([k, [n, c]]) => h`<button type="button" class="swatch" aria-pressed="${d.theme === k}" data-action="ob-theme" data-v="${k}"><i style="background:${c}"></i>${n}</button>`)}</div></div>
      <button class="btn ghost sm" data-action="ob-sample">Explorar com exemplos</button>`;
    foot = h`<button class="btn back" data-action="ob-skip">Agora não</button><button class="btn primary" data-action="ob-next">Continuar</button>`;
  } else if (st === 1) {
    body = h`${dots}<div class="wiz-h"><h2 id="dt">Conte um pouco sobre você<i>.</i></h2><p>Opcional. Usamos só para sugerir sua meta de água e destacar áreas que combinam com você. Fica com você e dá para mudar em Ajustes.</p></div>
      <div class="f" role="group" aria-label="Sexo"><span style="font-size:.8125rem;font-weight:600;color:var(--muted)">Sexo</span><div class="chips">${Object.entries(SEX).map(([k, v]) => h`<button type="button" class="chip" aria-pressed="${d.sex === k}" data-action="ob-sex" data-v="${k}">${v}</button>`)}</div></div>
      <div class="trio">${dlgField('Idade', h`<input id="f0" type="number" data-dlg="age" value="${d.age}" min="5" max="120" inputmode="numeric" placeholder="anos">`)}${dlgField('Peso', h`<input type="text" data-dlg="kg" value="${d.kg}" inputmode="decimal" placeholder="kg">`)}${dlgField('Altura', h`<input type="number" data-dlg="height" value="${d.height}" min="80" max="250" inputmode="numeric" placeholder="cm">`)}</div>
      ${hasKg ? h`<div class="notice">${icon('droplet', 18)}<span>Com esse peso, sua meta de água sugerida será <b>${waterCalc({ weightKg: num(d.kg), age: Math.round(num(d.age)) || null }).ml.toLocaleString('pt-BR')} ml</b> por dia.</span></div>` : ''}`;
    foot = h`<button class="btn back" data-action="ob-back">Voltar</button><button class="btn primary" data-action="ob-next">Continuar</button>`;
  } else {
    body = h`${dots}<div class="wiz-h"><h2 id="dt">O que você quer acompanhar<i>.</i></h2><p>Ative só o que fizer sentido. Dá para mudar depois.</p></div>
      <div style="display:flex;flex-direction:column;gap:10px">${OB_AREAS.filter(([a]) => a !== 'cycle' || d.sex !== 'm').map(([a, ic]) => h`<button type="button" class="opt" aria-pressed="${!!d.areas[a]}" data-action="ob-area" data-v="${a}"><span class="mk" data-area="${a}">${icon(ic, 22)}</span><span class="tx"><b>${AREAS[a][0]} ${(a === 'cycle' && d.sex === 'f') || (a === 'water' && hasKg) ? h`<span class="badge">Sugerido</span>` : ''}</b><span>${AREAS[a][1]}</span></span><span class="tick">${icon('check', 15)}</span></button>`)}</div>`;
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
    <p>Ele contém ${p.tasks.length} ${plural(p.tasks.length, 'tarefa', 'tarefas')}, ${p.subjects.length} ${plural(p.subjects.length, 'matéria', 'matérias')} e ${p.sessions.length} ${plural(p.sessions.length, 'sessão de estudo', 'sessões de estudo')}.</p>
    <div class="notice warn">${icon('alert', 18)}<span>Isso substitui os dados que você tem agora.</span></div>`,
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
const DLG = { taskplan: dlgTaskPlan, task: dlgTask, session: dlgSession, onboard: dlgOnboard, export: dlgExport, import: dlgImport };

function fitDlg() {
  const el = $('#dlg'), v = window.visualViewport; if (!el || !v) return;
  Object.assign(el.style, { inset: 'auto', left: v.offsetLeft + 'px', top: v.offsetTop + 'px', width: v.width + 'px', height: v.height + 'px' });
}
if (window.visualViewport) { visualViewport.addEventListener('resize', fitDlg); visualViewport.addEventListener('scroll', fitDlg); }
function renderDialog() {
  let el = $('#dlg');
  if (ui.dlg && ui.dlg.type === 'onboard' && S.settings.onboardingComplete) ui.dlg = null;
  if (!ui.dlg) { if (el) { el.remove(); document.documentElement.style.overflow = ''; $('#app').inert = false; const lf = ui.lastFocus; ui.lastFocus = null; if (lf && lf.isConnected) lf.focus(); } return; }
  const opening = !el, af = !opening && document.activeElement && document.activeElement.closest('#dlg') ? document.activeElement : null;
  const afSel = af ? { id: af.id, data: af.dataset.dlg, action: af.dataset.action, v: af.dataset.v } : null;
  const prevScroll = !opening ? (el.querySelector('.dlg-body') || {}).scrollTop : 0;
  if (opening) { ui.lastFocus = document.activeElement; el = document.createElement('div'); el.id = 'dlg'; el.className = 'dlg-back'; document.body.appendChild(el); document.documentElement.style.overflow = 'hidden'; }
  fitDlg();
  el.innerHTML = `<div class="dlg" role="dialog" aria-modal="true" aria-labelledby="dt">${DLG[ui.dlg.type]().s}</div>`;
  $('#app').inert = true;
  const body = el.querySelector('.dlg-body'); if (body && prevScroll) body.scrollTop = prevScroll;
  applyTheme(ui.dlg.type === 'onboard' ? ui.dlg.d.theme : undefined);
  let target = null;
  if (afSel) target = (afSel.id && document.getElementById(afSel.id)) || (afSel.data && el.querySelector(`[data-dlg="${afSel.data}"]`)) || (afSel.action && el.querySelector(`[data-action="${afSel.action}"]${afSel.v ? `[data-v="${afSel.v}"]` : ''}`));
  if (!target) target = el.querySelector('#f0') || el.querySelector('input,textarea,select,button');
  if (target) target.focus({ preventScroll: true });
}

/* ========== Ações, formulários, importação/exportação e arranque ========== */
const findTask = (id) => S.tasks.find((t) => t.id === id);
const mkTask = (o) => ({ id: newId(), title: '', done: false, tag: 'Pessoal', dueDate: null, priority: 'normal', createdAt: Date.now(), ...o });
const toast = setToast;

/* ---- Exemplos ---- */
function loadSample() {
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
  Object.assign(S.settings.areas, { studies: true, water: true, finances: true }); if (cycleAvailable()) S.settings.areas.cycle = true;
  S.settings.prefs.sample = true;
  commit(...SLICES);
}
const keepNonSample = (a) => a.filter((x) => !x.sample);
function clearSample() {
  S.tasks = keepNonSample(S.tasks); S.subjects = keepNonSample(S.subjects); S.sessions = keepNonSample(S.sessions); S.water = keepNonSample(S.water);
  S.gym = { templates: keepNonSample(S.gym.templates), logs: keepNonSample(S.gym.logs) };
  const accs = keepNonSample(S.finance.accounts);
  S.finance = { accounts: accs, tx: S.finance.tx.filter((x) => !x.sample && accs.some((a) => a.id === x.accountId)), budgets: Object.fromEntries(Object.entries(S.finance.budgets || {}).filter(([, b]) => !b.sample)), goals: keepNonSample(S.finance.goals || []), recurring: (S.finance.recurring || []).filter((r) => accs.some((a) => a.id === r.accountId)) };
  S.cycle = keepNonSample(S.cycle); S.cycleLog = Object.fromEntries(Object.entries(S.cycleLog).filter(([, l]) => !l.sample)); S.weight = keepNonSample(S.weight);
  if (!S.subjects.some((s) => s.id === S.timer.subjectId)) S.timer = { elapsedSeconds: 0, startedAt: null, subjectId: '' };
  S.settings.prefs.sample = false;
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
    studyTimer: S.timer, areas: s.areas, theme: s.theme === 'custom' ? 'rose' : s.theme, weightTracking: s.weightTracking, accountTypes: s.accountTypes, onboardingComplete: s.onboardingComplete },
    extras: { themeFull: s.theme, look: s.look, lists: s.lists, cats: s.cats, water: S.water, gym: S.gym, finance: S.finance, cycle: S.cycle, cycleLog: S.cycleLog, weight: S.weight, prefs: s.prefs, about: { sex: s.profile.sex, age: s.profile.age, weightKg: s.profile.weightKg, heightCm: s.profile.heightCm } } }, null, 2);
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
  const settingsResult = normalizeSlice('settings', { profile: { name: String(d.profile?.name || '').slice(0, 50) }, areas: d.areas, theme: ex.themeFull !== undefined ? ex.themeFull : d.theme, look: ex.look, lists: ex.lists, cats: ex.cats, weightTracking: d.weightTracking, accountTypes: d.accountTypes, onboardingComplete: true, prefs: ex.prefs });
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
  const timer = validatedBackupSlice('timer', { elapsedSeconds: 0, startedAt: null, subjectId: '', ...t0 });
  return {
    tasks: validatedBackupSlice('tasks', tasks),
    subjects: validatedBackupSlice('subjects', subjects),
    sessions: validatedBackupSlice('sessions', sessions),
    timer,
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
  'focus-quick-task': () => { const input = $('#qt'); if (input) input.focus(); },
  'focus-task-title': () => { const input = $('#nt-title'); if (input) input.focus(); },
  'toggle': (el) => { const t = findTask(el.dataset.id); if (!t) return; t.done = !t.done; t.doneAt = t.done ? new Date().toISOString() : undefined;
    if (t.done && t.repeat && t.repeat !== 'none' && t.dueDate) {
      let nd = nextDue(t.dueDate, t.repeat), n = 0; while (nd < today() && n++ < 800) nd = nextDue(nd, t.repeat);
      const nx = { ...t, id: newId(), done: false, doneAt: undefined, dueDate: nd, createdAt: Date.now(), subtasks: (t.subtasks || []).map((x) => ({ ...x, done: false })) }; delete nx.sample; S.tasks.push(nx); commit('tasks');
      toast(`Concluída. Próxima: ${shortDate(nd)}.`, () => { t.done = false; t.doneAt = undefined; S.tasks = S.tasks.filter((x) => x.id !== nx.id); commit('tasks'); }); return;
    }
    commit('tasks'); },
  'tg-del': (el) => { ui.dlg.d.tags.splice(Number(el.dataset.i), 1); render(); },
  'tg-pick': (el) => { const a = ui.dlg.d.tags = ui.dlg.d.tags || []; if (!a.includes(el.dataset.v)) a.push(el.dataset.v); render(); },
  'mv-up': (el) => moveTask(el.dataset.id, -1),
  'mv-down': (el) => moveTask(el.dataset.id, 1),
  'st-toggle': (el) => { const x = (ui.dlg.d.subs || [])[Number(el.dataset.i)]; if (x) { x.done = !x.done; render(); } },
  'st-del': (el) => { const a = ui.dlg.d.subs || []; a.splice(Number(el.dataset.i), 1); render(); },
  'rem-done': (el) => { delete ui.alerts[el.dataset.k]; ACTIONS['toggle']({ dataset: { id: el.dataset.id } }); },
  'rem-snooze': (el) => { const a = ui.alerts[el.dataset.k]; if (a) { ui.snooze[el.dataset.k] = Date.now() + 10 * 60000; delete ui.alerts[el.dataset.k]; delete ui.fired[el.dataset.k]; render(); } },
  'rem-dismiss': (el) => { delete ui.alerts[el.dataset.k]; render(); },
  'toggle-notifications': (el) => { ui.notificationsOpen = !ui.notificationsOpen; render(); const trigger = document.getElementById(el.id); if (trigger) trigger.focus(); },
  'close-notifications': () => closeNotifications(),
  'pomo-pause': (el) => { delete ui.alerts[el.dataset.k]; ACTIONS['toggle-timer'](); },
  'plan-view': (el) => { ui.planView = el.dataset.v; render(); },
  'tcal-month': (el) => { ui.taskCal = shiftMonth(ui.taskCal, Number(el.dataset.n)); render(); },
  'tcal-day': (el) => { ui.taskDay = el.dataset.d; render(); },
  'del-task': (el) => { const i = S.tasks.findIndex((t) => t.id === el.dataset.id); if (i < 0) return; const [t] = S.tasks.splice(i, 1); commit('tasks'); toast('Tarefa excluída.', () => { S.tasks.splice(i, 0, t); commit('tasks'); }); },
  'edit-task': (el) => { const t = findTask(el.dataset.id); if (t) dlgOpen('task', { tags: [...(t.tags || [])], notes: t.notes || '', id: t.id, title: t.title, due: t.dueDate || '', time: t.time || '', repeat: t.repeat || 'none', remind: t.remind == null ? '' : String(t.remind), subs: (t.subtasks || []).map((x) => ({ ...x })), priority: t.priority }); },
  'del-plan': (el) => { const gone = S.tasks.filter((t) => t.groupId === el.dataset.id), before = S.tasks.slice(); S.tasks = S.tasks.filter((t) => t.groupId !== el.dataset.id); commit('tasks'); toast(`Plano excluído (${gone.length} ${plural(gone.length, 'tarefa', 'tarefas')}).`, () => { S.tasks = before; commit('tasks'); }); },
  'del-task-dlg': () => { const id = ui.dlg.d.id; ui.dlg = null; ACTIONS['del-task']({ dataset: { id } }); },
  'set-filter': (el) => { ui.filters.f = el.dataset.f; render(); },
  'focus-go': () => { ui.focusActive = true; if (ui.route === 'planejar') { if (location.hash.slice(1) !== 'estudos') nav('estudos'); else render(); $('#tm')?.scrollIntoView({ block: 'start' }); } else nav('estudos'); },
  'settings-section': (el) => {
    const tab = el.dataset.settingsTab;
    if (!SETTINGS_SECTIONS.some(([id]) => id === tab)) return;
    ui.settingsTab = tab;
    render();
    $(`[data-settings-tab="${tab}"]`)?.focus();
  },
  'retry-studies-template': () => { requestStudiesTemplate(); render(); },
  'retry-water-template': () => { requestWaterTemplate(); render(); },
  'plan-home': () => { if (!ui.focusActive) return; ui.focusActive = false; if (ui.route === 'planejar') { if (location.hash.slice(1) === 'estudos') nav('planejar'); else render(); } },
  'open-profile-setup': () => openProfileSetup(),
  'explore-dismiss': () => { ui.exploreNoticeDismissed = true; render(); },
  'filter-inbox': () => { ui.filters.f = 'caixa'; },
  'plan-open': () => dlgOpen('taskplan', { step: 0, goal: '', steps: '', start: '', spread: false, priority: 'normal', error: '', confirm: false }),
  'enable-area': (el) => { S.settings.areas[el.dataset.area] = true; commit('settings'); },
  'clear-sample': () => clearSample(),
  'load-sample': () => { loadSample(); toast('Dados de exemplo adicionados.'); },
  'undo': () => { const u = ui.toast && ui.toast.undo; ui.toast = null; if (u) u(); renderToast(); },
  'dlg-close': () => dlgClose(),
  'skip': () => { const m = $('#main'); if (m) { m.focus(); m.scrollIntoView(); } },
  'plan-keep': () => { ui.dlg.d.confirm = false; render(); },
  'plan-back': () => { ui.dlg.d.step--; ui.dlg.d.error = ''; render(); },
  'plan-next': () => { const d = ui.dlg.d; if (d.step === 0 && !d.goal.trim()) { d.error = 'Escreva o objetivo para continuar.'; render(); return; } d.error = ''; d.step++; render(); },
  'plan-create': () => {
    const d = ui.dlg.d, titles = planTitles(d), gid = newId(), now = Date.now();
    titles.forEach((title, i) => S.tasks.push(mkTask({ title, priority: d.priority, dueDate: d.start ? (d.spread ? addDays(d.start, i) : d.start) : null, groupId: gid, groupTitle: d.goal.trim().slice(0, 60), createdAt: now + i })));
    ui.dlg = null; commit('tasks'); toast(`${titles.length} ${plural(titles.length, 'tarefa adicionada', 'tarefas adicionadas')}.`);
  },
  'toggle-timer': () => {
    const t = S.timer;
    if (t.startedAt !== null) S.timer = { ...t, elapsedSeconds: studySecs(t), startedAt: null };
    else { if (!activeSubjects().some((s) => s.id === t.subjectId)) return toast('Escolha uma matéria antes de iniciar.'); if (!t.elapsedSeconds) ui.pomoNotified.clear(); S.timer = { ...t, startedAt: Date.now() }; }
    commit('timer');
  },
  'finish-timer': () => {
    const t = S.timer, sec = studySecs(t), sub = S.subjects.find((s) => s.id === t.subjectId);
    clearPomodoroNotifications();
    S.timer = { elapsedSeconds: 0, startedAt: null, subjectId: t.subjectId };
    if (sec > 0 && sub) { S.sessions.unshift({ id: newId(), subjectId: sub.id, subjectName: sub.name, durationSeconds: sec, completedAt: new Date().toISOString() }); commit('sessions', 'timer'); toast(`Sessão de ${sub.name} salva: ${dur(sec)}.`); } else commit('timer');
  },
  'discard-timer': () => { const prev = S.timer; clearPomodoroNotifications(); S.timer = { elapsedSeconds: 0, startedAt: null, subjectId: prev.subjectId }; commit('timer'); toast('Sessão descartada.', () => { S.timer = prev; commit('timer'); }); },
  'arch-subject': (el) => { const s = S.subjects.find((x) => x.id === el.dataset.id); if (!s) return; if (!s.archived && S.timer.startedAt !== null && S.timer.subjectId === s.id) return toast('Pause ou conclua a sessão antes de arquivar.'); s.archived = !s.archived; if (s.archived && S.timer.subjectId === s.id) S.timer.subjectId = ''; commit('subjects', 'timer'); },
  'del-subject': (el) => { const i = S.subjects.findIndex((x) => x.id === el.dataset.id); if (i < 0) return; if (S.timer.startedAt !== null && S.timer.subjectId === el.dataset.id) return toast('Pause ou conclua a sessão antes de remover.'); const [s] = S.subjects.splice(i, 1), prevT = S.timer; if (S.timer.subjectId === s.id) S.timer = { ...S.timer, subjectId: '' }; commit('subjects', 'timer'); toast('Matéria removida. O histórico foi mantido.', () => { S.subjects.splice(i, 0, s); S.timer = prevT; commit('subjects', 'timer'); }); },
  'edit-session': (el) => { const s = S.sessions.find((x) => x.id === el.dataset.id); if (s) dlgOpen('session', { id: s.id, min: Math.max(1, Math.round(s.durationSeconds / 60)), date: isoDay(s.completedAt) }); },
  'del-session': (el) => { const i = S.sessions.findIndex((x) => x.id === el.dataset.id); if (i < 0) return; const [s] = S.sessions.splice(i, 1); commit('sessions'); toast('Sessão excluída.', () => { S.sessions.splice(i, 0, s); commit('sessions'); }); },
  'add-water': (el) => { S.water.push({ id: newId(), ml: Number(el.dataset.ml), at: new Date().toISOString() }); commit('water'); },
  'del-water': (el) => { const i = S.water.findIndex((x) => x.id === el.dataset.id); if (i < 0) return; const [w] = S.water.splice(i, 1); commit('water'); toast('Registro removido.', () => { S.water.splice(i, 0, w); commit('water'); }); },
  'cal-month': (el) => { ui.calMonth = shiftMonth(ui.calMonth, Number(el.dataset.n)); render(); },
  'cyc-day': (el) => { ui.cycDay = el.dataset.d; ui.calMonth = el.dataset.d.slice(0, 7); render(); },
  'cyc-opt': (el) => {
    const k = ui.cycDay && ui.cycDay <= today() ? ui.cycDay : today(), c = CYC.find((x) => x.id === el.dataset.c), v = el.dataset.v, l = { ...(S.cycleLog[k] || {}) };
    if (c.single) l[c.id] = l[c.id] === v ? '' : v; else { const a = l[c.id] || []; l[c.id] = a.includes(v) ? a.filter((x) => x !== v) : [...a, v]; }
    if (hasAnyLog(l)) S.cycleLog[k] = l; else delete S.cycleLog[k];
    commit('cycleLog');
  },
  'cyc-clear': () => { const k = ui.cycDay && ui.cycDay <= today() ? ui.cycDay : today(), prev = S.cycleLog[k]; delete S.cycleLog[k]; commit('cycleLog'); toast('Registro do dia removido.', () => { S.cycleLog[k] = prev; commit('cycleLog'); }); },
  'set-theme': (el) => { S.settings.theme = el.dataset.v; commit('settings'); },
  'look': (el) => { const k = el.dataset.k, v = k === 'weekStart' ? Number(el.dataset.v) : el.dataset.v; S.settings.look = normalizeSettings({ look: { ...S.settings.look, [k]: v } }).look; commit('settings'); },
  'look-cycle': () => { S.settings.look.mode = MODE_NEXT[S.settings.look.mode] || 'auto'; commit('settings'); },
  'suggest-water': () => { const c = waterCalc(S.settings.profile); if (!c) return; S.settings.prefs.waterGoalMl = c.ml; commit('settings'); toast(`Meta de água ajustada para ${S.settings.prefs.waterGoalMl} ml.`); },
  'toggle-acc': (el) => { const l = S.settings.accountTypes, k = el.dataset.v; S.settings.accountTypes = l.includes(k) ? l.filter((x) => x !== k) : [...l, k]; commit('settings'); },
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
    ui.dlg = null;
    render();
    toast('Backup importado.');
  },
  'wipe-ask': () => { ui.confirmWipe = true; render(); },
  'wipe-cancel': () => { ui.confirmWipe = false; render(); },
  'wipe': () => { S = defaults(); ui.confirmWipe = false; ui.dlg = null; ui.persistBlocked.clear(); ui.integrityIssues = {}; location.hash = 'inicio'; ui.dlg = { type: 'onboard', d: { step: 0, name: '', sex: '', age: '', kg: '', height: '', theme: 'rose', areas: { ...S.settings.areas } } }; commit(...SLICES); },
  'ob-theme': (el) => { ui.dlg.d.theme = el.dataset.v; render(); },
  'ob-next': () => { const d = ui.dlg.d; if (d.step === 1 && !d.touched && num(d.kg) >= 20) d.areas.water = true; d.step++; render(); },
  'ob-back': () => { ui.dlg.d.step--; render(); },
  'ob-sex': (el) => { const d = ui.dlg.d; d.sex = d.sex === el.dataset.v ? '' : el.dataset.v; if (d.sex === 'm') d.areas.cycle = false; render(); },
  'ob-area': (el) => { const a = el.dataset.v, ar = ui.dlg.d.areas; ui.dlg.d.touched = true; ar[a] = !ar[a]; render(); },
  'ob-finish': () => finishOnboard(),
  'ob-sample': () => { ui.exploreNoticeDismissed = true; loadSample(); closeProfileSetup(); toast('Dados de exemplo adicionados.'); },
  'ob-skip': () => closeProfileSetup(),
};
function finishOnboard() {
  const d = ui.dlg.d; Object.assign(S.settings, { onboardingComplete: true, theme: d.theme }); S.settings.profile.name = d.name.trim().slice(0, 50); applyAbout(d); S.settings.areas = { ...S.settings.areas, ...d.areas }; if (d.sex === 'm') S.settings.areas.cycle = false;
  ui.dlg = ui.returnDialog; ui.returnDialog = null; commit('settings');
}

/* ---- Sobre você ---- */
function applyAbout(d) {
  const p = S.settings.profile, age = Math.round(num(d.age)), kg = num(d.kg), cm = Math.round(num(d.height));
  p.sex = SEX[d.sex] ? d.sex : ''; p.age = age >= 5 && age <= 120 ? age : null; p.weightKg = kg >= 20 && kg <= 400 ? Math.round(kg * 10) / 10 : null; p.heightCm = cm >= 80 && cm <= 250 ? cm : null;
  if (p.weightKg) { S.settings.prefs.waterGoalMl = waterCalc(p).ml; S.settings.weightTracking = true; S.weight.push({ id: newId(), kg: p.weightKg, date: today() }); saveSlices('weight', 'settings'); }
}

/* ---- Formulários ---- */
const num = (v) => Number(String(v).replace(',', '.'));
const FORMS = {
  'quick-task': (f, d) => { const raw_ = String(d.get('title')).trim(); if (!raw_) return toast('Escreva um título.'); const pt = parseTags(raw_); S.tasks.push(mkTask({ title: pt.title, ...(pt.tags.length ? { tags: pt.tags } : {}), dueDate: today() })); f.reset(); commit('tasks'); },
  'tg-add': (f, d) => { const v = String(d.get('tg') || '').trim().replace(/^#/, '').toLowerCase().replace(/[^\p{L}\d_-]/gu, '').slice(0, 24); if (!v) return; const a = ui.dlg.d.tags = ui.dlg.d.tags || []; if (!a.includes(v)) a.push(v); render(); const i = $('#tgn'); if (i) i.focus(); },
  'st-add': (f, d) => { const v = String(d.get('st') || '').trim().slice(0, 100); if (!v) return; (ui.dlg.d.subs = ui.dlg.d.subs || []).push({ id: newId(), title: v, done: false }); render(); const i = $('#stn'); if (i) i.focus(); },
  'cal-add': (f, d) => { const v = String(d.get('title') || '').trim(); if (!v) return; const pt = parseTags(v); S.tasks.push(mkTask({ title: pt.title, ...(pt.tags.length ? { tags: pt.tags } : {}), dueDate: ui.taskDay })); f.reset(); commit('tasks'); },
  'task': (f, d) => { const title = String(d.get('title')).trim(); if (!title) return toast('Escreva um título.'); const pt = parseTags(title), rep = REPEATS[d.get('repeat')] && d.get('repeat') !== 'none' ? d.get('repeat') : null, tm = isTime(d.get('time')) ? d.get('time') : null; S.tasks.push(mkTask({ title: pt.title, ...(pt.tags.length ? { tags: pt.tags } : {}), dueDate: isDay(d.get('due')) ? d.get('due') : (rep || tm) ? today() : null, priority: d.get('priority'), ...(rep ? { repeat: rep } : {}), ...(tm ? { time: tm } : {}) })); f.reset(); commit('tasks'); toast('Tarefa adicionada.'); },
  'subject': (f, d) => { const name = String(d.get('name')).trim(); if (!name) return; if (S.subjects.some((s) => norm(s.name) === norm(name))) return toast('Você já cadastrou uma matéria com esse nome.'); const s = { id: newId(), name: name.slice(0, 60) }; S.subjects.push(s); if (!S.timer.subjectId) S.timer.subjectId = s.id; ui.openDetails.subj = true; f.reset(); commit('subjects', 'timer'); },
  'manual-session': (f, d) => { const min = Math.round(num(d.get('min'))), sub = S.subjects.find((s) => s.id === d.get('subjectId')); if (!sub || !(min >= 1 && min <= 1440)) return toast('Informe matéria e minutos (1 a 1440).'); const day = isDay(d.get('date')) ? d.get('date') : today(); S.sessions.push({ id: newId(), subjectId: sub.id, subjectName: sub.name, durationSeconds: min * 60, completedAt: new Date(pk(day).getTime() + 12 * 36e5).toISOString() }); ui.openDetails.man = false; f.reset(); commit('sessions'); toast('Sessão registrada.'); },
  'water': (f, d) => { const ml = Math.round(num(d.get('ml'))); if (!(ml >= 10 && ml <= 3000)) return toast('Informe entre 10 e 3000 ml.'); S.water.push({ id: newId(), ml, at: new Date().toISOString() }); f.reset(); commit('water'); },
  'dlg-task': () => { const d = ui.dlg.d, t = findTask(d.id), title = d.title.trim(); if (!t) return dlgClose(); if (!title) return toast('Escreva um título.'); const rep = REPEATS[d.repeat] && d.repeat !== 'none' ? d.repeat : null, time = isTime(d.time) ? d.time : null, rem = time && d.remind !== '' && d.remind != null ? Number(d.remind) : null;
    Object.assign(t, { title, dueDate: isDay(d.due) ? d.due : (rep || time) ? today() : null, priority: d.priority, repeat: rep || undefined, time: time || undefined, remind: rem == null ? undefined : rem, subtasks: (d.subs || []).length ? d.subs : undefined, tags: (d.tags || []).length ? d.tags : undefined, notes: (d.notes || '').trim().slice(0, 2000) || undefined }); ui.dlg = null; commit('tasks'); },
  'dlg-session': () => { const d = ui.dlg.d, s = S.sessions.find((x) => x.id === d.id), min = Math.round(num(d.min)); if (!s) return dlgClose(); if (!(min >= 1 && min <= 1440)) return toast('Informe de 1 a 1440 minutos.'); const day = isDay(d.date) ? d.date : isoDay(s.completedAt); s.durationSeconds = min * 60; if (day !== isoDay(s.completedAt)) s.completedAt = new Date(pk(day).getTime() + 12 * 36e5).toISOString(); ui.dlg = null; commit('sessions'); },
};
const CHANGES = {
  'cyc-note': (el) => { const k = ui.cycDay && ui.cycDay <= today() ? ui.cycDay : today(), l = { ...(S.cycleLog[k] || {}), note: el.value.trim().slice(0, 500) }; if (hasAnyLog(l)) S.cycleLog[k] = l; else delete S.cycleLog[k]; commitSoft('cycleLog'); },
  'sort': (el) => { ui.filters.sort = el.value; render(); },
  'timer-subject': (el) => { S.timer.subjectId = el.value; commit('timer'); },
  'name': (el) => { S.settings.profile.name = el.value.slice(0, 50); commitSoft('settings'); },
  'area': (el) => { S.settings.areas[el.dataset.area] = el.checked; commit('settings'); },
  'look-custom': (el) => { if (hexOk(el.value)) { S.settings.look.custom = el.value; S.settings.theme = 'custom'; commit('settings'); } },
  'look-start': (el) => { if (START_PAGES[el.value]) { S.settings.look.start = el.value; commit('settings'); } },
  'goal-study': (el) => { S.settings.prefs.studyGoalMin = clamp(Math.round(num(el.value)) || 120, 10, 1440); commitSoft('settings'); },
  'goal-water': (el) => { S.settings.prefs.waterGoalMl = clamp(Math.round(num(el.value)) || 2000, 500, 10000); commitSoft('settings'); },
  'pomo': (el) => { S.settings.prefs.pomodoro.on = el.checked; if (!el.checked) clearPomodoroNotifications(); commit('settings'); },
  'pomo-f': (el) => { S.settings.prefs.pomodoro.focusMin = clamp(Math.round(num(el.value)) || 25, 5, 120); commitSoft('settings'); },
  'pomo-b': (el) => { S.settings.prefs.pomodoro.breakMin = clamp(Math.round(num(el.value)) || 5, 1, 60); commitSoft('settings'); },
  'p-sex': (el) => { S.settings.profile.sex = SEX[el.value] ? el.value : ''; if (S.settings.profile.sex === 'm') S.settings.areas.cycle = false; commit('settings'); },
  'p-age': (el) => { const v = Math.round(num(el.value)); S.settings.profile.age = v >= 5 && v <= 120 ? v : null; commitSoft('settings'); },
  'p-kg': (el) => { const v = num(el.value); S.settings.profile.weightKg = v >= 20 && v <= 400 ? Math.round(v * 10) / 10 : null; commitSoft('settings'); },
  'p-height': (el) => { const v = Math.round(num(el.value)); S.settings.profile.heightCm = v >= 80 && v <= 250 ? v : null; commitSoft('settings'); },
  'import': (el) => { const f = el.files && el.files[0]; importFile(f); el.value = ''; },
};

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
  const now = Date.now(); let changed = false, triggered = false;
  S.tasks.forEach((t) => {
    if (t.done || !t.dueDate || !t.time || t.remind == null) return;
    const due = new Date(`${t.dueDate}T${t.time}:00`).getTime(), fire = due - Number(t.remind) * 60000, key = `${t.id}|${t.dueDate}|${t.time}|${t.remind}`;
    if (now >= fire && now <= due + 2 * 3600000 && !ui.fired[key] && now >= (ui.snooze[key] || 0)) { ui.fired[key] = true; ui.alerts[key] = { id: t.id, title: t.title, time: t.time, due }; triggered = true; changed = true; }
  });
  Object.keys(ui.alerts).forEach((k) => { if (ui.alerts[k].kind === 'pomodoro') return; const t = findTask(ui.alerts[k].id); if (!t || t.done) { delete ui.alerts[k]; changed = true; } });
  if (changed) { if (triggered) ui.notificationsOpen = true; render(); }
}
function checkPomodoroNotifications() {
  const pom = S.settings.prefs.pomodoro, timer = S.timer;
  if (!pom.on || timer.startedAt === null) return;
  const secs = studySecs(timer), phase = pomoState(secs, pom);
  if (!phase.isBreak) return;
  const cycle = Math.floor(secs / phase.cycleSeconds), key = `pomodoro:${cycle}`;
  if (ui.pomoNotified.has(key)) return;
  ui.pomoNotified.add(key);
  const time = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  ui.alerts[key] = { kind: 'pomodoro', title: 'Hora de fazer uma pausa', detail: `Você concluiu ${pom.focusMin} min de foco. Pause para descansar quando quiser.`, time };
  ui.notificationsOpen = true;
  render();
}
function tick() {
  if (tickN++ % 10 === 0) checkReminders();
  checkPomodoroNotifications();
  if (dk() !== lastDay) { lastDay = dk(); render(); return; }
  const c = $('#clock'); if (!c) return;
  const t = S.timer, secs = studySecs(t); c.textContent = clock(secs);
  const pom = S.settings.prefs.pomodoro, phase = pomoState(secs, pom), pm = $('#pomo-copy'), phaseLabel = $('#pomo-phase'), dial = $('.focus-dial-progress');
  if (phaseLabel) phaseLabel.textContent = pomoPhaseLabel(secs, pom, t.startedAt !== null);
  if (pom.on && pm) pm.textContent = pomoMessage(secs, pom, t.startedAt !== null);
  if (pom.on && dial) dial.style.strokeDashoffset = `${(2 * Math.PI * 50 * (1 - phase.position / phase.cycleSeconds)).toFixed(1)}`;
}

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
  const fn = ACTIONS[el.dataset.action]; if (fn) fn(el, e);
  if (taskToPop) document.querySelectorAll('.chk[data-action="toggle"]').forEach((button) => {
    if (button.dataset.id === taskToPop) button.classList.add('pop');
  });
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest('[data-form]'); if (!f) return;
  e.preventDefault(); if (PROFILE_ACCESS_FORMS.has(f.dataset.form) && !requireProfileSetup()) return;
  const fn = FORMS[f.dataset.form]; if (fn) fn(f, new FormData(f));
});
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.dlg && ui.dlg) { setPath(ui.dlg.d, el.dataset.dlg, el.type === 'checkbox' ? el.checked : el.value); if (['sex', 'accountId', 'repeat', 'type', 'tag', 'category', 'time', 'invert'].includes(el.dataset.dlg) || el.dataset.dlg.startsWith('rows.')) { if (ui.dlg.type === 'impfin' && (el.dataset.dlg === 'accountId' || el.dataset.dlg === 'invert')) impRecalc(ui.dlg.d, el.dataset.dlg === 'invert'); render(); } }
  if (el.dataset.input === 'fin-search') { ui.finQ = el.value; const r = $('#tx-results'); if (r) r.innerHTML = txListHtml().s; }
  if (el.dataset.input === 'search') { ui.filters.q = el.value; const r = $('#task-results'); if (r) r.innerHTML = taskListHtml().s; }
});
document.addEventListener('change', (e) => {
  const el = e.target, key = el.dataset && el.dataset.change;
  if (PROFILE_ACCESS_CHANGES.has(key) && !requireProfileSetup()) { if (key === 'import') el.value = ''; return; }
  const fn = key && CHANGES[key]; if (fn) fn(el);
});
document.addEventListener('toggle', (e) => { const el = e.target; if (el.tagName === 'DETAILS' && el.id) ui.openDetails[el.id.replace('d-', '')] = el.open; }, true);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && ui.notificationsOpen) { e.preventDefault(); closeNotifications(); return; }
  if (!ui.dlg) return;
  if (e.key === 'Escape') { e.preventDefault(); if (ui.dlg.type === 'onboard') closeProfileSetup(); else if (taskPlanDirty()) { ui.dlg.d.confirm = true; render(); } else dlgClose(); return; }
  if (e.key === 'Tab') {
    const f = $$('#dlg button,#dlg input:not(.sr),#dlg select,#dlg textarea,#dlg a[href]').filter((x) => !x.disabled);
    if (!f.length) return; const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
});
document.addEventListener('mousedown', (e) => {
  if (e.target.id === 'dlg' && ui.dlg) { if (ui.dlg.type === 'onboard') closeProfileSetup(); else if (taskPlanDirty()) { ui.dlg.d.confirm = true; render(); } else dlgClose(); }
});


/* ========== Finanças (contas, cartões, lançamentos, orçamento, relatórios) ========== */
const catMeta = (t) => (t.type === 'tr' ? { c: '#8b8b95', i: 'transfer' } : catInfo(t.type === 'in' ? 'in' : 'out', t.category));
const outMeta = (n) => catInfo('out', n);
const ACC_ICON = { checking: 'bank', savings: 'trendUp', cash: 'wallet', credit: 'card' };
const isPaid = transactionIsPaid;
const isCredit = isCreditAccount;
const accById = (id) => S.finance.accounts.find((a) => a.id === id);
const accName = (id) => (accById(id) || {}).name || 'Conta removida';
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
function finRow(t) {
  const meta = catMeta(t), acc = accById(t.accountId), paid = isPaid(t), tr = t.type === 'tr';
  const sub = tr ? `${accName(t.accountId)} → ${accName(t.toAccountId)}` : `${t.category} · ${accName(t.accountId)}`;
  const canToggle = !tr && !isCredit(acc);
  return h`<li class="fr ${paid ? '' : 'pend'}" data-k="${t.id}">
    <button class="fr-main" data-action="edit-tx" data-id="${t.id}" aria-label="Editar ${t.type === 'out' ? 'despesa' : t.type === 'in' ? 'receita' : 'transferência'} de ${brl(t.cents)}: ${t.desc || t.category}">${catChip(meta)}
      <span class="grow"><span class="ttl">${t.desc || (tr ? 'Transferência' : t.category)}</span><span class="meta2">${sub}${!paid ? h` · <span class="m-warn">${t.type === 'in' ? 'A receber' : 'A pagar'}${t.date < today() ? ' · atrasado' : ''}</span>` : ''}</span></span>
      <span class="amt ${t.type}">${t.type === 'in' ? '+' : t.type === 'out' ? '−' : ''}${brl(t.cents)}</span></button>
    ${canToggle ? h`<button class="pk ${paid ? 'on' : ''}" role="switch" aria-checked="${paid}" data-action="tx-paid" data-id="${t.id}" aria-label="${t.type === 'in' ? 'Marcar como recebido' : 'Marcar como pago'}: ${t.desc || t.category}" title="${paid ? (t.type === 'in' ? 'Recebido' : 'Pago') : (t.type === 'in' ? 'Marcar como recebido' : 'Marcar como pago')}">${icon('check', 16)}</button>` : h`<span class="pk-sp"></span>`}
  </li>`;
}
const monthNav = () => h`<div class="mnav"><button class="ibtn" data-action="fin-month" data-n="-1" aria-label="Mês anterior">${icon('chevLeft', 20)}</button><button class="mlabel" data-action="fin-month" data-n="0" aria-label="Voltar para o mês atual">${cap(ymLabel(ui.finMonth))}</button><button class="ibtn" data-action="fin-month" data-n="1" aria-label="Próximo mês">${icon('chevRight', 20)}</button></div>`;
const FIN_TABS = [['resumo', 'Resumo', 'home'], ['lancamentos', 'Lançamentos', 'list'], ['contas', 'Contas', 'bank'], ['orcamento', 'Orçamento', 'target'], ['relatorios', 'Relatórios', 'pie']];
const finTabs = () => h`<div class="tabs scroll-x" role="tablist" aria-label="Seções de Finanças">${FIN_TABS.map(([k, l, ic]) => h`<button role="tab" aria-selected="${ui.finTab === k}" class="tab" data-action="fin-tab" data-t="${k}">${icon(ic, 16)}${l}</button>`)}</div>`;
const fab = () => S.finance.accounts.length ? h`<button class="fab" data-action="tx-new">${icon('plus', 20)}<span>Lançamento</span></button>` : '';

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
    <div class="stats3"><div><b>${brl(avg)}</b><span>gasto médio por dia até ${day}</span></div>${proj !== null ? h`<div><b>${brl(proj)}</b><span>projeção com base nos dias decorridos</span></div>` : h`<div><b>${brl(out)}</b><span>despesas até o fim do mês</span></div>`}<div><b class="${delta !== null && delta > 0 ? 'err' : ''}">${delta === null ? '—' : (delta > 0 ? '+' : '') + delta + '%'}</b><span>vs. mesmo período anterior</span></div></div>
    <p class="small muted">${rate !== null ? (rate >= 0 ? `Você está guardando ${rate}% da receita deste mês.` : `As despesas passaram a receita em ${Math.abs(rate)}%.`) : 'Sem receitas registradas neste mês.'}${top ? ` Maior gasto: ${top[0]} (${brl(top[1])}).` : ''}</p></section>`;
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
    <section class="fin-hero" aria-label="Saldo"><p class="fh-l">Saldo nas contas, sem cartões</p><p class="fh-v ${bal < 0 ? 'neg' : ''}">${brl(bal)}</p>
      <p class="fh-s">${cur ? h`Previsão das contas até o fim do mês, sem cartões: <b>${brl(forecast)}</b>` : h`${cap(ymLabel(ym))}`}</p>
      <div class="fh-row"><div><span>Receitas lançadas</span><b>${brl(st.inAll)}</b><small>${brl(st.inPaid)} recebidas</small></div><div><span>Despesas lançadas</span><b>${brl(st.outAll)}</b><small>${brl(st.outPaid)} pagas · ${brl(st.outPending)} pendentes · ${brl(st.cardOut)} no cartão</small></div><div><span>Resultado</span><b>${brl(st.inAll - st.outAll)}</b><small>no mês</small></div></div></section>
    ${finRitmo(ym, st, cur)}
    ${pend.length ? h`<section class="card"><div class="head"><h2>A pagar e a receber<i>.</i></h2><button class="btn ghost sm" data-action="fin-go" data-t="lancamentos" data-f="pendentes">Ver todos</button></div><ul class="list">${pend.slice(0, 5).map(finRow)}</ul></section>` : ''}
    <section class="card"><div class="head"><h2>Despesas por categoria<i>.</i></h2><button class="btn ghost sm" data-action="fin-go" data-t="relatorios">Relatórios</button></div>
      ${cats.length ? h`<div class="donut-row"><div class="donut-w">${donut(cats.map(([n, v]) => ({ v, c: outMeta(n).c })), totOut, 'Despesas do mês por categoria')}<div class="dc"><b>${brl(totOut)}</b><span>no mês</span></div></div><ul class="legend">${cats.slice(0, 5).map(([n, v]) => h`<li><span class="sw" style="background:${outMeta(n).c}"></span><span class="grow">${n}</span><b>${Math.round(v / totOut * 100)}%</b></li>`)}</ul></div>` : empty('Sem despesas neste mês', 'Registre uma despesa para ver a divisão por categoria.', h`<button class="btn" data-action="tx-new">${icon('plus', 16)}Registrar despesa</button>`, 'pie')}</section>
    ${bud.length ? h`<section class="card"><div class="head"><h2>Orçamento<i>.</i></h2><button class="btn ghost sm" data-action="fin-go" data-t="orcamento">Detalhes</button></div>${budBar(budSpent, budTot)}<p class="small muted">${brl(budSpent)} de ${brl(budTot)} nas categorias com limite</p></section>` : ''}
    ${cards.length ? h`<section class="card"><div class="head"><h2>Cartões<i>.</i></h2><button class="btn ghost sm" data-action="fin-go" data-t="contas">Ver cartões</button></div><ul class="list">${cards.map((c) => { const i = cardInfo(c); return h`<li>${catChip({ c: '#7c8fd4', i: 'card' })}<div class="grow"><div class="ttl">${c.name}</div><span class="small muted">Compras no ciclo ${MESES_L[Number(i.ym.slice(5)) - 1]}${i.due ? ' · vence ' + shortDate(i.due) : ''}</span></div><b>${brl(i.total)}</b></li>`; })}</ul></section>` : ''}
    <section class="card"><div class="head"><h2>Últimos lançamentos<i>.</i></h2><button class="btn ghost sm" data-action="fin-go" data-t="lancamentos">Ver todos</button></div>${recents.length ? h`<ul class="list">${recents.map(finRow)}</ul>` : empty('Nada por aqui ainda', 'Toque em Lançamento para registrar o primeiro.', h`<button class="btn" data-action="tx-new">${icon('plus', 16)}Registrar lançamento</button>`, 'list')}</section>`;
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
  return raw('<div style="display:flex;flex-direction:column;gap:14px">' + days.map((g) => { const net = g.items.reduce((s, t) => s + (t.type === 'in' ? t.cents : t.type === 'out' ? -t.cents : 0), 0); return h`<section class="grp"><h3 class="gh">${g.d === today() ? 'Hoje' : cap(longDate(g.d))}<span class="grow"></span><span class="gsum">${net ? (net > 0 ? '+' : '−') + brl(Math.abs(net)) : ''}</span></h3><ul class="list">${g.items.map(finRow)}</ul></section>`.s; }).join('') + '</div>');
}
function finLanc() { return ui.finView === 'cal' ? h`${monthNav()}${finTools()}${finCal()}` : finLancList(); }
function finLancList() {
  const st = monthStats(ui.finMonth);
  return h`${monthNav()}${finTools()}
    <section class="card"><div class="scroll-x" role="group" aria-label="Filtrar lançamentos">${FIN_FILTERS.map(([k, l]) => h`<button class="chip" aria-pressed="${ui.finFilter === k}" data-action="fin-filter" data-f="${k}">${l}</button>`)}</div>
      <div class="row fin-filter-row"><label class="search"><span class="sr">Buscar lançamentos</span>${icon('search', 18)}<input type="search" id="fq" data-keep value="${ui.finQ}" placeholder="Buscar" data-input="fin-search"></label>
        <label style="flex:0 0 130px"><span class="sr">Filtrar por categoria</span><select data-change="fin-cat"><option value="">Categorias</option>${[...new Set([...catNames('out'), ...catNames('in')])].map((c) => h`<option ${ui.finCat === c ? raw('selected') : ''}>${c}</option>`)}</select></label>
        <label style="flex:0 0 130px"><span class="sr">Filtrar por conta</span><select data-change="fin-acc"><option value="">Todas as contas</option>${S.finance.accounts.map((a) => h`<option value="${a.id}" ${ui.finAcc === a.id ? raw('selected') : ''}>${a.name}</option>`)}</select></label></div>
      <p class="small muted">Receitas <b style="color:var(--ok)">${brl(st.inAll)}</b> · Despesas <b>${brl(st.outAll)}</b></p>
      <div class="row" style="justify-content:space-between"><button class="btn ghost sm" data-action="fin-csv">${icon('download', 16)}Exportar CSV</button></div>
      <div id="tx-results">${txListHtml()}</div></section>`;
}

/* ---- Contas e cartões ---- */
function finContas() {
  const F = S.finance, accs = F.accounts.filter((a) => !isCredit(a)), cards = F.accounts.filter(isCredit);
  const debt = cards.reduce((s, c) => s + cardInfo(c).used, 0);
  return h`<section class="card flat"><div class="row" style="justify-content:space-between"><div><p class="small muted">Saldo das contas (sem cartões)</p><p class="fh-v ${netBalance() < 0 ? 'neg' : ''}">${brl(netBalance())}</p></div>${cards.length ? h`<div style="text-align:right"><p class="small muted">Dívida nos cartões</p><b>${brl(debt)}</b></div>` : ''}</div></section>
    <div class="head"><h2>Contas<i>.</i></h2><button class="btn sm" data-action="acct-new">${icon('plus', 16)}Nova conta</button></div>
    ${accs.length ? h`<ul class="cards">${accs.map((a) => { const balance = accBalance(a); return h`<li><button class="acc" data-action="acct-edit" data-id="${a.id}" aria-label="Editar conta ${a.name}, ${balance < 0 ? 'saldo negativo de ' + brl(Math.abs(balance)) : 'saldo ' + brl(balance)}">${catChip({ c: '#5fa68a', i: ACC_ICON[a.type] || 'bank' })}<span class="grow"><span class="ttl">${a.name}</span><span class="small muted">${ACCOUNT_TYPES[a.type] || a.type}</span></span><b class="${balance < 0 ? 'neg' : ''}">${brl(balance)}</b></button></li>`; })}</ul>` : h`<div class="card">${empty('Nenhuma conta ainda', 'Cadastre uma conta, a carteira ou a poupança. O Aurora não se conecta a bancos: tudo é digitado por você.', h`<button class="btn primary" data-action="acct-new">Criar conta</button>`, 'wallet')}</div>`}
    ${cards.length ? h`<div class="head"><h2>Cartões de crédito<i>.</i></h2></div><ul class="cards">${cards.map((c) => { const i = cardInfo(c), pc = c.limitCents ? Math.min(100, Math.round(i.used / c.limitCents * 100)) : 0; return h`<li class="cc"><div class="cc-top">${catChip({ c: '#7c8fd4', i: 'card' })}<span class="grow"><span class="ttl">${c.name}</span><span class="small muted">${c.closingDay ? 'Fecha dia ' + c.closingDay : ''}${c.dueDay ? ' · vence dia ' + c.dueDay : ''}</span></span><button class="ibtn" data-action="acct-edit" data-id="${c.id}" aria-label="Editar cartão ${c.name}">${icon('pencil', 18)}</button></div>
        <div class="cc-inv"><span class="small muted">Compras no ciclo ${MESES_L[Number(i.ym.slice(5)) - 1]}${i.due ? ' · vence ' + shortDate(i.due) : ''}</span><b class="cc-v">${brl(i.total)}</b></div>
        ${c.limitCents ? h`<div class="bar ${pc >= 100 ? 'over' : pc >= 80 ? 'near' : ''}" role="progressbar" aria-valuenow="${pc}" aria-valuemin="0" aria-valuemax="100" aria-label="Limite usado"><span style="width:${pc}%"></span></div><p class="small muted">Usado ${brl(i.used)} de ${brl(c.limitCents)} · disponível ${brl(i.avail)}</p>` : ''}
        <button class="btn sm" data-action="pay-inv" data-id="${c.id}" ${i.used > 0 && accs.length ? '' : raw('disabled')}>Pagar fatura</button></li>`; })}</ul>` : ''}`;
}

/* ---- Orçamento e objetivos ---- */
function finOrc() {
  const F = S.finance, ym = ui.finMonth, st = monthStats(ym), spent = Object.fromEntries(byCategory(st.tx, 'out'));
  const names = [...new Set([...catNames('out'), ...Object.keys(spent), ...Object.keys(F.budgets)])].filter((n) => n !== 'Estudos' || spent[n] || F.budgets[n]);
  const rows = names.map((n) => ({ n, sp: spent[n] || 0, lim: (F.budgets[n] || {}).cents || 0 })).sort((a, b) => (b.lim > 0) - (a.lim > 0) || b.sp - a.sp);
  const limited = rows.filter((r) => r.lim > 0), tl = limited.reduce((s, r) => s + r.lim, 0), ts = limited.reduce((s, r) => s + r.sp, 0);
  return h`${monthNav()}
    <section class="card"><div class="head"><h2>Limites do mês<i>.</i></h2><button class="btn ghost sm" data-action="go-lists">Gerenciar categorias</button></div>
      ${limited.length ? h`<div><div class="row" style="justify-content:space-between"><b>${brl(ts)}</b><span class="small muted">de ${brl(tl)}</span></div>${budBar(ts, tl)}<p class="small ${ts > tl ? 'err' : 'muted'}" style="margin-top:6px">${ts > tl ? 'Passou ' + brl(ts - tl) + ' do limite total.' : 'Restam ' + brl(tl - ts) + ' nas categorias com limite.'}</p></div>` : h`<p class="small muted">Defina um limite mensal para as categorias em que quer controlar os gastos. Toque em uma categoria abaixo.</p>`}
      <ul class="list">${rows.map((r) => { const m = outMeta(r.n), over = r.lim && r.sp > r.lim; return h`<li><button class="fr-main" data-action="budget-edit" data-c="${r.n}" aria-label="Definir limite de ${r.n}">${catChip(m)}<span class="grow"><span class="ttl">${r.n}</span>${r.lim ? h`<span class="meta2">${brl(r.sp)} de ${brl(r.lim)}${over ? h` · <span class="m-bad">acima em ${brl(r.sp - r.lim)}</span>` : ''}</span>${budBar(r.sp, r.lim)}` : h`<span class="meta2">${r.sp ? brl(r.sp) + ' gastos · ' : ''}sem limite</span>`}</span>${icon('chevRight', 16)}</button></li>`; })}</ul></section>
    <section class="card"><div class="head"><h2>Objetivos<i>.</i></h2><button class="btn sm" data-action="goal-new">${icon('plus', 16)}Novo objetivo</button></div>
      ${F.goals.length ? h`<ul class="list">${F.goals.map((g) => { const pc = g.targetCents ? Math.min(100, Math.round(g.savedCents / g.targetCents * 100)) : 0; return h`<li style="align-items:flex-start"><div class="grow"><div class="ttl">${g.name}${g.sample ? h` <span class="badge">Exemplo</span>` : ''}</div><div class="bar" role="progressbar" aria-valuenow="${pc}" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso de ${g.name}" style="margin:8px 0 4px"><span style="width:${pc}%"></span></div><span class="small muted">${brl(g.savedCents)} de ${brl(g.targetCents)} · ${pc}%${g.deadline ? ' · até ' + shortDate(g.deadline) : ''}</span></div><button class="btn sm" data-action="goal-dep" data-id="${g.id}">Guardar</button><button class="ibtn" data-action="goal-del" data-id="${g.id}" aria-label="Excluir objetivo ${g.name}">${icon('trash', 18)}</button></li>`; })}</ul>` : empty('Nenhum objetivo ainda', 'Crie um objetivo, como uma viagem ou reserva de emergência, e acompanhe quanto já guardou.', h`<button class="btn" data-action="goal-new">${icon('plus', 16)}Criar primeiro objetivo</button>`, 'target')}</section>`;
}

/* ---- Relatórios ---- */
function finRel() {
  const ym = ui.finMonth, kind = ui.repKind, st = monthStats(ym), list = byCategory(st.tx, kind), total = list.reduce((s, [, v]) => s + v, 0);
  const col = (n) => kind === 'out' ? outMeta(n).c : catMeta({ type: 'in', category: n }).c;
  const months = Array.from({ length: 6 }, (_, i) => { const m = shiftMonth(ym, i - 5), s = monthStats(m); return { l: MESES[Number(m.slice(5)) - 1], i: s.inAll, o: s.outAll }; });
  const avgOut = Math.round(months.reduce((s, m) => s + m.o, 0) / 6);
  return h`${monthNav()}
    <section class="card"><div class="seg" role="group" aria-label="Tipo"><button type="button" aria-pressed="${kind === 'out'}" data-action="rep-kind" data-k="out">Despesas</button><button type="button" aria-pressed="${kind === 'in'}" data-action="rep-kind" data-k="in">Receitas</button></div>
      ${list.length ? h`<div class="donut-row"><div class="donut-w">${donut(list.map(([n, v]) => ({ v, c: col(n) })), total, (kind === 'out' ? 'Despesas' : 'Receitas') + ' do mês por categoria')}<div class="dc"><b>${brl(total)}</b><span>${kind === 'out' ? 'gastos' : 'recebidos'}</span></div></div></div>
        <ul class="list">${list.map(([n, v]) => h`<li><span class="sw" style="background:${col(n)}"></span><span class="grow ttl">${n}</span><span class="small muted">${Math.round(v / total * 100)}%</span><b>${brl(v)}</b></li>`)}</ul>` : empty(kind === 'out' ? 'Sem despesas neste mês' : 'Sem receitas neste mês', 'Registre lançamentos para ver o relatório.', h`<button class="btn" data-action="tx-new">${icon('plus', 16)}Registrar lançamento</button>`, kind === 'out' ? 'pie' : 'wallet')}</section>
    ${finCompare()}
    <section class="card"><h2>Últimos 6 meses<i>.</i></h2>${flowChart(months)}<p class="fine"><span class="lg" style="background:var(--ok)"></span>receitas <span class="lg" style="background:var(--bad)"></span>despesas</p><p class="small muted">Média de despesas: <b>${brl(avgOut)}</b> por mês.</p></section>`;
}

function viewFinancas() {
  const g = gate('finances', 'Finanças'); if (g) return h`${areaNav('financas')}${pageHead('Dinheiro', 'Finanças')}${g}`;
  const panel = { resumo: finResumo, lancamentos: finLanc, contas: finContas, orcamento: finOrc, relatorios: finRel }[ui.finTab] || finResumo;
  const noAcc = !S.finance.accounts.length;
  return h`${areaNav('financas')}${pageHead('Dinheiro', 'Finanças')}
    ${noAcc ? h`<div class="card">${empty('Comece criando uma conta', 'Cadastre onde o seu dinheiro fica (conta, carteira, poupança ou cartão) e depois registre receitas e despesas. Tudo é digitado por você.', h`<button class="btn primary" data-action="acct-new">${icon('plus', 18)}Criar primeira conta</button>`, 'wallet')}</div>` : h`${finTabs()}<div role="tabpanel" style="display:flex;flex-direction:column;gap:18px">${panel()}</div>${fab()}<div style="height:56px" aria-hidden="true"></div>`}`;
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
      ${dlgField('Valor (R$)', h`<input id="f0" class="amt-in" type="text" inputmode="decimal" data-dlg="amount" value="${d.amount}" placeholder="0,00" required autocomplete="off">`, 'full')}
      ${dlgField('Descrição', h`<input type="text" data-dlg="desc" value="${d.desc}" maxlength="80" placeholder="${tr ? 'Ex.: Reserva do mês' : 'Ex.: Mercado'}" autocomplete="off">`, 'full')}
      ${tr ? '' : dlgField('Categoria', h`<select data-dlg="category">${catList.map((c) => h`<option ${c === d.category ? raw('selected') : ''}>${c}</option>`)}<option value="__new" ${d.category === '__new' ? raw('selected') : ''}>＋ Nova categoria…</option></select>`, 'full')}${!tr && d.category === '__new' ? dlgField('Nome da nova categoria', h`<input type="text" data-dlg="newName" value="${d.newName || ''}" maxlength="30" placeholder="Ex.: Pets" autocomplete="off">`, 'full') : ''}
      ${dlgField(tr ? 'Sai de' : 'Conta', h`<select data-dlg="accountId">${accs.map((a) => h`<option value="${a.id}" ${a.id === d.accountId ? raw('selected') : ''}>${a.name}</option>`)}</select>`)}
      ${tr ? dlgField('Vai para', h`<select data-dlg="toAccountId">${accs.filter((a) => a.id !== d.accountId).map((a) => h`<option value="${a.id}" ${a.id === d.toAccountId ? raw('selected') : ''}>${a.name}</option>`)}</select>`) : dlgField('Data', h`<input type="date" data-dlg="date" value="${d.date}">`)}
      ${tr ? dlgField('Data', h`<input type="date" data-dlg="date" value="${d.date}">`, 'full') : ''}
      ${!tr && !isCredit(acc) ? h`<label class="row full" style="gap:12px;min-height:44px"><input type="checkbox" data-dlg="paid" ${d.paid ? raw('checked') : ''}><span class="small"><b>${d.kind === 'in' ? 'Já recebi' : 'Já paguei'}</b><br><span class="muted">${d.kind === 'in' ? 'Desmarque para deixar como "a receber".' : 'Desmarque para deixar como "a pagar".'}</span></span></label>` : ''}
      ${!edit && !tr ? h`${dlgField('Repetir', h`<select data-dlg="repeat"><option value="none" ${d.repeat === 'none' ? raw('selected') : ''}>Não repetir</option><option value="parcel" ${d.repeat === 'parcel' ? raw('selected') : ''}>Parcelado</option><option value="fixed" ${d.repeat === 'fixed' ? raw('selected') : ''}>Fixa mensal</option></select>`)}${d.repeat === 'parcel' ? dlgField('Parcelas', h`<input type="number" data-dlg="times" min="2" max="60" value="${d.times}" inputmode="numeric">`) : ''}${d.repeat !== 'none' ? h`<p class="fine full">${d.repeat === 'parcel' ? 'O valor total é dividido igualmente entre as parcelas, uma por mês.' : 'Criada todo mês automaticamente, no mesmo dia. Edite ou pause em Fixas, na aba Lançamentos.'}</p>` : ''}` : ''}
    </form>`,
    h`${edit ? h`<button class="btn danger back" data-action="tx-del-dlg">${icon('trash', 18)}</button>` : h`<button class="btn back" data-action="dlg-close">Cancelar</button>`}<button class="btn primary" type="submit" form="dlgform">${edit ? 'Salvar' : 'Adicionar'}</button>`);
}
function dlgAccount() {
  const d = ui.dlg.d, edit = !!d.id, types = Object.entries(ACCOUNT_TYPES);
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">${edit ? 'Editar conta' : 'Nova conta'}<i>.</i></h2>${closeBtn}</div>
    <form id="dlgform" class="form" data-form="dlg-account">
      ${dlgField('Nome', h`<input id="f0" type="text" data-dlg="name" value="${d.name}" maxlength="40" required placeholder="Ex.: Nubank">`, 'full')}
      ${dlgField('Tipo', h`<select data-dlg="type">${types.map(([k, v]) => h`<option value="${k}" ${k === d.type ? raw('selected') : ''}>${v}</option>`)}</select>`)}
      ${dlgField(edit ? 'Saldo atual (R$)' : d.type === 'credit' ? 'Saldo inicial (dívida em aberto: negativo)' : 'Saldo inicial (R$)', h`<input type="text" inputmode="decimal" data-dlg="balance" value="${d.balance}" placeholder="0,00">`)}
      ${d.type === 'credit' ? h`${dlgField('Limite (R$)', h`<input type="text" inputmode="decimal" data-dlg="limit" value="${d.limit}" placeholder="0,00">`, 'full')}${dlgField('Dia de fechamento', h`<input type="number" min="1" max="31" data-dlg="closing" value="${d.closing}" inputmode="numeric">`)}${dlgField('Dia de vencimento', h`<input type="number" min="1" max="31" data-dlg="due" value="${d.due}" inputmode="numeric">`)}` : ''}
    </form>`,
    h`${edit ? h`<button class="btn danger back" data-action="acct-del" aria-label="Excluir conta">${icon('trash', 18)}</button>` : h`<button class="btn back" data-action="dlg-close">Cancelar</button>`}<button class="btn primary" type="submit" form="dlgform">Salvar</button>`);
}
function dlgAccountDelete() {
  const d = ui.dlg.d, a = accById(d.id);
  if (!a) return dlgWrap(h`<div class="head"><h2 id="dt">Conta não encontrada<i>.</i></h2>${closeBtn}</div><p class="small muted">A conta já não está disponível.</p>`, h`<button class="btn" data-action="dlg-close">Fechar</button>`);
  const txCount = S.finance.tx.filter((t) => t.accountId === a.id || t.toAccountId === a.id).length;
  const recurringCount = recList().filter((r) => r.accountId === a.id).length;
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Excluir conta?<i>.</i></h2>${closeBtn}</div>
    <p class="small">${a.name}: esta ação também excluirá ${txCount} ${plural(txCount, 'lançamento', 'lançamentos')} e ${recurringCount} ${plural(recurringCount, 'lançamento fixo', 'lançamentos fixos')} associados.</p>
    <p class="notice warn" role="alert">Confirme apenas se deseja remover a conta e o histórico associado. Exporte um backup antes, se precisar preservar esses dados.</p>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn danger" data-action="acct-del-confirm">Excluir conta e dados</button>`);
}
function dlgBudget() {
  const d = ui.dlg.d;
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Limite de ${d.cat}<i>.</i></h2>${closeBtn}</div>
    <p class="small muted">Quanto você quer gastar por mês nesta categoria? O Aurora avisa quando chegar perto.</p>
    <form id="dlgform" class="form" data-form="dlg-budget">${dlgField('Limite mensal (R$)', h`<input id="f0" class="amt-in" type="text" inputmode="decimal" data-dlg="limit" value="${d.limit}" placeholder="0,00">`, 'full')}</form>`,
    h`${d.limit ? h`<button class="btn back" data-action="budget-clear">Remover limite</button>` : h`<button class="btn back" data-action="dlg-close">Cancelar</button>`}<button class="btn primary" type="submit" form="dlgform">Salvar</button>`);
}
function dlgGoal() {
  const d = ui.dlg.d;
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Novo objetivo<i>.</i></h2>${closeBtn}</div>
    <form id="dlgform" class="form" data-form="dlg-goal">${dlgField('Nome', h`<input id="f0" type="text" data-dlg="name" value="${d.name}" maxlength="50" required placeholder="Ex.: Viagem, reserva de emergência">`, 'full')}${dlgField('Valor do objetivo (R$)', h`<input type="text" inputmode="decimal" data-dlg="target" value="${d.target}" placeholder="0,00" required>`)}${dlgField('Já guardado (R$)', h`<input type="text" inputmode="decimal" data-dlg="saved" value="${d.saved}" placeholder="0,00">`)}${dlgField('Prazo (opcional)', h`<input type="date" data-dlg="deadline" value="${d.deadline}">`, 'full')}</form>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary" type="submit" form="dlgform">Criar objetivo</button>`);
}
function dlgDeposit() {
  const d = ui.dlg.d, g = S.finance.goals.find((x) => x.id === d.id);
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Guardar em ${g ? g.name : 'objetivo'}<i>.</i></h2>${closeBtn}</div>
    <p class="small muted">Para retirar, informe um valor negativo.</p>
    <form id="dlgform" class="form" data-form="dlg-deposit">${dlgField('Valor (R$)', h`<input id="f0" class="amt-in" type="text" inputmode="decimal" data-dlg="amount" value="${d.amount}" placeholder="0,00" required>`, 'full')}</form>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary" type="submit" form="dlgform">Confirmar</button>`);
}
function dlgPayInv() {
  const d = ui.dlg.d, card = accById(d.cardId), srcs = S.finance.accounts.filter((a) => !isCredit(a));
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Pagar fatura<i>.</i></h2>${closeBtn}</div>
    <p class="small muted">${card ? card.name : ''}: o pagamento sai da conta escolhida e reduz o valor em aberto do cartão.</p>
    <form id="dlgform" class="form" data-form="dlg-payinv">${dlgField('Valor (R$)', h`<input id="f0" class="amt-in" type="text" inputmode="decimal" data-dlg="amount" value="${d.amount}" required>`, 'full')}${dlgField('Pagar com', h`<select data-dlg="from">${srcs.map((a) => h`<option value="${a.id}" ${a.id === d.from ? raw('selected') : ''}>${a.name} · ${brl(accBalance(a))}</option>`)}</select>`, 'full')}</form>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary" type="submit" form="dlgform">Pagar</button>`);
}
function dlgTxDel() {
  const d = ui.dlg.d, t = S.finance.tx.find((x) => x.id === d.id) || {}, g = S.finance.tx.filter((x) => x.groupId === d.gid), after = g.filter((x) => x.date >= (t.date || ''));
  if (!d.gid) return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Excluir lançamento?<i>.</i></h2>${closeBtn}</div>
    <p class="small">${t.desc || t.category || 'Este lançamento'} · ${t.date || ''} · ${t.cents ? brl(t.cents) : ''}</p>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn danger" data-action="txdel-do" data-k="one">Excluir</button>`);
  const opt = (k, title, sub) => h`<button type="button" class="mrow" data-action="txdel-do" data-k="${k}"><span class="mk">${icon('trash', 18)}</span><span class="grow"><b>${title}</b><small>${sub}</small></span></button>`;
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Excluir qual parte?<i>.</i></h2>${closeBtn}</div><p class="small muted">Este lançamento faz parte de uma série de ${g.length} (parcelas ou fixa mensal).</p>
    <div class="more">${opt('one', 'Só este', '1 lançamento')}${opt('next', 'Este e os próximos', after.length + ' lançamentos')}${opt('all', 'Toda a série', g.length + ' lançamentos')}</div>`, h`<button class="btn" data-action="dlg-close">Cancelar</button>`);
}
Object.assign(DLG, { txdel: dlgTxDel, tx: dlgTx, account: dlgAccount, acctdelete: dlgAccountDelete, budget: dlgBudget, goal: dlgGoal, deposit: dlgDeposit, payinv: dlgPayInv });

/* ========== Ações e formulários de Finanças ========== */
const F_ = () => S.finance;
Object.assign(ACTIONS, {
  'fin-tab': (el) => { ui.finTab = el.dataset.t; render(); },
  'fin-go': (el) => { ui.finTab = el.dataset.t; if (el.dataset.f) ui.finFilter = el.dataset.f; render(); window.scrollTo(0, 0); },
  'fin-filter': (el) => { ui.finFilter = el.dataset.f; render(); },
  'fin-month': (el) => { const n = Number(el.dataset.n); ui.finMonth = n === 0 ? today().slice(0, 7) : shiftMonth(ui.finMonth, n); render(); },
  'rep-kind': (el) => { ui.repKind = el.dataset.k; render(); },
  'tx-new': () => newTxDlg('out'),
  'tx-kind': (el) => { const d = ui.dlg.d, k = el.dataset.k; if (d.kind === k) return; d.kind = k; d.category = k === 'in' ? catNames('in')[0] : catNames('out')[0]; if (k === 'tr' && (!d.toAccountId || d.toAccountId === d.accountId)) d.toAccountId = (S.finance.accounts.find((a) => a.id !== d.accountId) || {}).id || ''; render(); },
  'edit-tx': (el) => { const t = S.finance.tx.find((x) => x.id === el.dataset.id); if (t) dlgOpen('tx', { id: t.id, kind: t.type, amount: moneyIn(t.cents), desc: t.desc || '', category: t.category || catNames('out')[0], accountId: t.accountId, toAccountId: t.toAccountId || '', date: t.date, paid: isPaid(t), repeat: 'none', times: '2', recId: t.recId || '' }); },
  'tx-paid': (el) => { const t = S.finance.tx.find((x) => x.id === el.dataset.id); if (!t) return; t.paid = !isPaid(t); commit('finance'); toast(t.paid ? (t.type === 'in' ? 'Marcado como recebido.' : 'Marcado como pago.') : 'Voltou para pendente.', () => { t.paid = !t.paid; commit('finance'); }); },
  'tx-del-dlg': () => { const cur = S.finance.tx.find((x) => x.id === ui.dlg.d.id); if (!cur) return dlgClose(); dlgOpen('txdel', { id: cur.id, ...(cur.groupId && S.finance.tx.filter((x) => x.groupId === cur.groupId).length > 1 ? { gid: cur.groupId } : {}) }); },
  'txdel-do': (el) => { const d = ui.dlg.d, t = S.finance.tx.find((x) => x.id === d.id); if (!t) return dlgClose(); const prev = S.finance.tx.slice(), k = el.dataset.k;
    S.finance.tx = S.finance.tx.filter((x) => (k === 'one' ? x.id !== d.id : k === 'next' ? !(x.groupId === d.gid && x.date >= t.date) : x.groupId !== d.gid)); const n = prev.length - S.finance.tx.length; ui.dlg = null; commit('finance'); toast(`${n} ${plural(n, 'lançamento excluído', 'lançamentos excluídos')}.`, () => { S.finance.tx = prev; commit('finance'); }); },
  'go-lists': () => { nav('config'); setTimeout(() => { const e = $('#listas'); if (e) e.scrollIntoView({ block: 'start' }); }, 80); },
  'fin-csv': () => finCsv(),
  'acct-new': () => dlgOpen('account', { name: '', type: (S.settings.accountTypes[0] || 'checking'), balance: '', limit: '', closing: '', due: '' }),
  'acct-edit': (el) => { const a = accById(el.dataset.id); if (a) dlgOpen('account', { id: a.id, name: a.name, type: a.type, balance: moneyIn(accBalance(a)), cur0: accBalance(a), limit: moneyIn(a.limitCents), closing: a.closingDay || '', due: a.dueDay || '' }); },
  'acct-del': () => { const a = accById(ui.dlg.d.id); if (a) dlgOpen('acctdelete', { id: a.id }); },
  'acct-del-confirm': () => { const a = accById(ui.dlg.d.id); if (!a) return dlgClose(); const prev = JSON.parse(JSON.stringify(S.finance)); S.finance.accounts = S.finance.accounts.filter((x) => x.id !== a.id); S.finance.tx = S.finance.tx.filter((x) => x.accountId !== a.id && x.toAccountId !== a.id); S.finance.recurring = (S.finance.recurring || []).filter((r) => r.accountId !== a.id); ui.dlg = null; commit('finance'); toast(`Conta ${a.name} e lançamentos associados excluídos.`, () => { S.finance = prev; commit('finance'); }); },
  'budget-edit': (el) => { const c = el.dataset.c, b = S.finance.budgets[c]; dlgOpen('budget', { cat: c, limit: b ? moneyIn(b.cents) : '' }); },
  'budget-clear': () => { delete S.finance.budgets[ui.dlg.d.cat]; ui.dlg = null; commit('finance'); },
  'goal-new': () => dlgOpen('goal', { name: '', target: '', saved: '', deadline: '' }),
  'goal-dep': (el) => dlgOpen('deposit', { id: el.dataset.id, amount: '' }),
  'goal-del': (el) => { const i = S.finance.goals.findIndex((x) => x.id === el.dataset.id); if (i < 0) return; const [g] = S.finance.goals.splice(i, 1); commit('finance'); toast('Objetivo excluído.', () => { S.finance.goals.splice(i, 0, g); commit('finance'); }); },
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
    const d = ui.dlg.d, name = d.name.trim(); if (!name) return toast('Dê um nome à conta.');
    if (!Object.hasOwn(ACCOUNT_TYPES, d.type) || (d.id && !accById(d.id))) return toast('Confira o tipo e a conta selecionados.');
    const bal = d.balance.trim() ? parseMoney(d.balance) : 0, lim = d.limit && d.limit.trim() ? parseMoney(d.limit) : 0;
    if (!Number.isSafeInteger(bal) || !Number.isSafeInteger(lim) || lim < 0) return toast('Confira os valores digitados. Use valores em reais, como 1.234,56.');
    const cl = d.closing.trim() ? Number(d.closing) : 0, du = d.due.trim() ? Number(d.due) : 0;
    if (d.type === 'credit' && ((d.closing.trim() && (!Number.isInteger(cl) || cl < 1 || cl > 31)) || (d.due.trim() && (!Number.isInteger(du) || du < 1 || du > 31)))) return toast('Os dias de fechamento e vencimento devem ser números inteiros de 1 a 31.');
    const patch = { name: name.slice(0, 40), type: d.type, initialCents: d.id ? (accById(d.id) || {}).initialCents + (bal - (d.cur0 || 0)) : bal, limitCents: d.type === 'credit' && lim > 0 ? lim : 0, closingDay: d.type === 'credit' && cl >= 1 && cl <= 31 ? cl : 0, dueDay: d.type === 'credit' && du >= 1 && du <= 31 ? du : 0 };
    if (d.id) { const a = accById(d.id); if (a) Object.assign(a, patch); } else S.finance.accounts.push({ id: newId(), ...patch });
    ui.dlg = null; commit('finance');
  },
  'dlg-budget': () => { const d = ui.dlg.d, c = parseMoney(d.limit); if (!(c > 0)) return toast('Informe um limite maior que zero.'); S.finance.budgets[d.cat] = { cents: c }; ui.dlg = null; commit('finance'); },
  'dlg-goal': () => { const d = ui.dlg.d, t = parseMoney(d.target), sv = d.saved.trim() ? parseMoney(d.saved) : 0; if (!d.name.trim() || !(t > 0) || Number.isNaN(sv)) return toast('Informe o nome e o valor do objetivo.'); S.finance.goals.push({ id: newId(), name: d.name.trim().slice(0, 50), targetCents: t, savedCents: Math.max(0, sv), deadline: isDay(d.deadline) ? d.deadline : '' }); ui.dlg = null; commit('finance'); },
  'dlg-deposit': () => { const d = ui.dlg.d, g = S.finance.goals.find((x) => x.id === d.id), v = parseMoney(d.amount); if (!g || Number.isNaN(v) || v === 0) return toast('Informe um valor.'); g.savedCents = Math.max(0, g.savedCents + v); ui.dlg = null; commit('finance'); toast(v > 0 ? 'Valor guardado.' : 'Valor retirado.'); },
  'dlg-payinv': () => {
    const d = ui.dlg.d, cents = parseMoney(d.amount), card = accById(d.cardId), source = accById(d.from);
    if (!Number.isSafeInteger(cents) || cents <= 0) return toast('Informe um valor maior que zero.');
    if (!card || !isCredit(card) || !source || isCredit(source) || source.id === card.id) return toast('Escolha um cartão e uma conta de origem válidos.');
    const outstanding = cardInfo(card).used;
    if (outstanding <= 0) return toast('Este cartão não tem valores em aberto.');
    if (cents > outstanding) return toast(`O pagamento não pode ultrapassar o valor em aberto de ${brl(outstanding)}.`);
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
function genRecurring() {
  const F = S.finance, rs = F.recurring; if (!rs || !rs.length) return false;
  const hz = shiftMonth(today().slice(0, 7), 3); let ch = false;
  rs.forEach((r) => {
    const acc = accById(r.accountId); if (!acc || r.paused) return;
    let ym = r.lastYM ? shiftMonth(r.lastYM, 1) : r.startYM, g = 0;
    while (ym <= hz && (!r.endYM || ym <= r.endYM) && g++ < 60) {
      const dim = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0).getDate(), date = `${ym}-${pad(Math.min(r.day, dim))}`;
      F.tx.push({ id: newId(), type: r.type, accountId: r.accountId, category: r.category, desc: r.desc, cents: r.cents, date, paid: isCredit(acc) ? true : (ym === r.startYM && r.firstPaid !== undefined ? r.firstPaid : false), createdAt: Date.now() + g, recId: r.id });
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
    <section class="card"><div class="head"><h3>${ui.finDay === tdy ? 'Hoje' : cap(longDate(ui.finDay))}</h3><span class="small ${tot < 0 ? '' : 'muted'}">${day.length ? brl(tot) : ''}</span></div>
      ${day.length ? h`<ul class="list">${day.map(finRow)}</ul>` : h`<p class="small muted">Nada neste dia.</p>`}
      <button class="btn sm" data-action="tx-new-day">${icon('plus', 16)}Lançamento neste dia</button></section>`;
}

/* ---- fixas: lista e edição ---- */
function dlgRecurList() {
  const rs = recList();
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Lançamentos fixos<i>.</i></h2>${closeBtn}</div>
    <p class="small muted">Contas e receitas que se repetem todo mês. O Aurora cria os próximos meses sozinho. Para criar uma, use Lançamento e escolha "Fixa mensal".</p>
    ${rs.length ? h`<ul class="list more">${rs.map((r) => h`<li><button type="button" class="mrow" data-action="rec-edit" data-id="${r.id}"><span class="mk">${icon(catMeta({ type: r.type, category: r.category }).i, 20)}</span><span class="grow"><b>${r.desc || r.category}${r.paused ? ' · pausada' : ''}</b><small>${r.type === 'in' ? '+' : '−'}${brl(r.cents)} · ${recWhen(r)}</small></span>${icon('chevRight', 16)}</button></li>`)}</ul>` : h`<div class="empty"><b>Nenhuma fixa ainda</b><span>Aluguel, salário, assinaturas: crie uma vez e esqueça.</span></div>`}`,
    h`<button class="btn" data-action="dlg-close">Fechar</button>`);
}
function dlgRecur() {
  const d = ui.dlg.d, kind = d.kind, cats = catNames(kind), cl = cats.includes(d.category) ? cats : [d.category, ...cats], accs = S.finance.accounts;
  return dlgWrap(h`<div class="head" style="flex-wrap:nowrap"><h2 id="dt">Editar fixa<i>.</i></h2>${closeBtn}</div>
    <form id="dlgform" class="form" data-form="dlg-recur">
      ${dlgField('Descrição', h`<input id="f0" type="text" data-dlg="desc" value="${d.desc}" maxlength="80" autocomplete="off">`, 'full')}
      ${dlgField('Valor (R$)', h`<input type="text" class="amt-in" inputmode="decimal" data-dlg="amount" value="${d.amount}" required>`)}${dlgField('Dia do mês', h`<input type="number" min="1" max="31" data-dlg="day" value="${d.day}" inputmode="numeric">`)}
      ${dlgField('Categoria', h`<select data-dlg="category">${cl.map((c) => h`<option ${c === d.category ? raw('selected') : ''}>${c}</option>`)}</select>`)}${dlgField('Conta', h`<select data-dlg="accountId">${accs.map((a) => h`<option value="${a.id}" ${a.id === d.accountId ? raw('selected') : ''}>${a.name}</option>`)}</select>`)}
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
    <div class="form">${dlgField('Importar para a conta', h`<select data-dlg="accountId">${S.finance.accounts.map((a) => h`<option value="${a.id}" ${a.id === d.accountId ? raw('selected') : ''}>${a.name}</option>`)}</select>`, 'full')}
      <label class="row full" style="gap:12px;min-height:44px;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" data-dlg="invert" ${d.invert ? raw('checked') : ''}><span class="small"><b>Inverter entradas e saídas</b><br><span class="muted">Use se o arquivo mostra as compras como valores positivos (comum em fatura de cartão).</span></span></label></div>
    <ul class="list imp">${d.rows.map((r, i) => h`<li><label class="row" style="gap:10px;flex-wrap:nowrap;align-items:flex-start;cursor:pointer;width:100%"><input type="checkbox" data-dlg="rows.${i}.on" ${r.on ? raw('checked') : ''} aria-label="Importar ${r.desc}"><span class="grow" style="min-width:0"><b class="ellip">${r.desc}</b><span class="small muted">${shortDate(r.date)}${r.dup ? ' · possível duplicado' : ''}</span></span><span class="amt ${r.kind}">${r.kind === 'in' ? '+' : '−'}${brl(r.abs)}</span></label>
      <select class="impcat" data-dlg="rows.${i}.cat" aria-label="Categoria de ${r.desc}">${catNames(r.kind).map((c) => h`<option ${c === r.cat ? raw('selected') : ''}>${c}</option>`)}</select></li>`)}</ul>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary" data-action="imp-apply" ${n ? '' : raw('disabled')}>Importar ${n ? '(' + n + ')' : ''}</button>`);
}
Object.assign(DLG, { recurlist: dlgRecurList, recur: dlgRecur, impfin: dlgImport2 });

Object.assign(ACTIONS, {
  'fin-view': (el) => { ui.finView = el.dataset.v; render(); },
  'fin-day': (el) => { ui.finDay = el.dataset.d; render(); },
  'tx-new-day': () => { newTxDlg('out'); ui.dlg.d.date = ui.finDay || today(); render(); },
  'rec-list': () => dlgOpen('recurlist', {}),
  'rec-edit': (el) => { const r = recById(el.dataset.id); if (r) dlgOpen('recur', { id: r.id, kind: r.type, desc: r.desc || '', amount: moneyIn(r.cents), day: r.day, category: r.category, accountId: r.accountId, future: true, paused: !!r.paused }); },
  'rec-del': () => { const d = ui.dlg.d; if (!d.confirmDel) { d.confirmDel = true; render(); return; }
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
  const dl = (a, b, good) => { if (!b && !a) return '—'; const d = a - b, p = b ? Math.round(d / b * 100) : null; return h`<span class="${d === 0 ? 'muted' : (d > 0) === good ? 'okc' : 'err'}">${d > 0 ? '+' : d < 0 ? '−' : ''}${brl(Math.abs(d))}${p !== null ? ' (' + (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(p) + '%)' : ''}</span>`; };
  const sel = (k, v) => h`<select data-change="cmp-${k}" aria-label="Mês ${k === 'a' ? 'principal' : 'de comparação'}">${monthOpts().map((m) => h`<option value="${m}" ${m === v ? raw('selected') : ''}>${cap(ymLabel(m))}</option>`)}</select>`;
  return h`<section class="card"><h2>Comparar meses<i>.</i></h2>
    <div class="form">${dlgField('Mês', sel('a', A))}${dlgField('Comparar com', sel('b', B))}</div>
    <table class="cmp"><thead><tr><th></th><th>${MESES[Number(A.slice(5)) - 1]}</th><th>${MESES[Number(B.slice(5)) - 1]}</th><th>Diferença</th></tr></thead><tbody>
      <tr><td>Receitas</td><td>${brl(sa.inAll)}</td><td>${brl(sb.inAll)}</td><td>${dl(sa.inAll, sb.inAll, true)}</td></tr>
      <tr><td>Despesas</td><td>${brl(sa.outAll)}</td><td>${brl(sb.outAll)}</td><td>${dl(sa.outAll, sb.outAll, false)}</td></tr>
      <tr><td>Resultado</td><td>${brl(sa.inAll - sa.outAll)}</td><td>${brl(sb.inAll - sb.outAll)}</td><td>${dl(sa.inAll - sa.outAll, sb.inAll - sb.outAll, true)}</td></tr></tbody></table>
    ${names.length ? h`<div class="f"><span class="lbl">Despesas por categoria</span><ul class="list cmpl">${names.map((n) => h`<li><div class="grow"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><b>${n}</b><span class="small">${dl(ca[n] || 0, cb[n] || 0, false)}</span></div>
      <div class="pair" aria-hidden="true"><span style="width:${(ca[n] || 0) / mx * 100}%;background:${outMeta(n).c}"></span></div><div class="pair b" aria-hidden="true"><span style="width:${(cb[n] || 0) / mx * 100}%;background:${outMeta(n).c}"></span></div>
      <div class="small muted">${brl(ca[n] || 0)} · ${brl(cb[n] || 0)}</div></div></li>`)}</ul><p class="fine">Barra cheia: ${cap(ymLabel(A))}. Barra clara: ${cap(ymLabel(B))}.</p></div>` : h`<p class="small muted">Sem despesas nesses meses.</p>`}
    </section>`;
}
Object.assign(CHANGES, {
  'cmp-a': (el) => { ui.cmpA = el.value; ui.cmpB = ui.cmpB && ui.cmpB !== el.value ? ui.cmpB : shiftMonth(el.value, -1); render(); },
  'cmp-b': (el) => { ui.cmpB = el.value; render(); },
});
/* ---- Arranque ---- */
Persist.loadLocal();
if (ui.persistFailed.size) toast('Alguns dados locais não puderam ser lidos ou salvos. Recarregar pode descartar alterações; faça um backup dos dados disponíveis.');
if (genRecurring()) saveSlices('finance');
window.addEventListener('hashchange', onRoute);
onRoute();
requestStudiesTemplate();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('../../service-worker.js', import.meta.url)).catch((error) => {
    console.error('O Aurora não conseguiu iniciar o suporte offline.', error);
  });
}
setInterval(tick, 1000);
