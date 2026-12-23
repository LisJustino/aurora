import { addDays, dayDiff, isDay } from '../../utils/dates.js';

// Objetivo do Ciclo. Fica em settings.prefs.cycleGoal e é apagado junto com os dados de Ciclo
// quando a pessoa retira o consentimento e pede a exclusão.
export const CYCLE_GOALS = Object.freeze([
  Object.freeze({ id: 'track', label: 'Meu ciclo', hint: 'Períodos, sintomas e previsões.' }),
  Object.freeze({ id: 'conceive', label: 'Tentando engravidar', hint: 'Janela fértil e testes do dia.' }),
  Object.freeze({ id: 'pregnant', label: 'Gravidez', hint: 'Semanas até a data prevista e consultas.' }),
  Object.freeze({
    id: 'perimenopause',
    label: 'Transição para a menopausa',
    hint: 'Ondas de calor com a hora e o sono da noite.',
  }),
]);

const GOAL_IDS = new Set(CYCLE_GOALS.map(({ id }) => id));
const PREGNANCY_DAYS = 280;
export const PILL_ACTIVE_OPTIONS = Object.freeze([21, 22, 24, 28]);
export const PILL_PAUSE_OPTIONS = Object.freeze([0, 4, 7]);
const MAX_APPOINTMENTS = 60;
export const MAX_QUESTIONS = 15;
export const QUESTION_MAX_LENGTH = 200;
const MAX_FLASHES_PER_DAY = 30;
const FLASH_HISTORY_DAYS = 400;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const isPlainObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const cleanText = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export function cycleGoalKind(goal) {
  return GOAL_IDS.has(goal?.kind) ? goal.kind : 'track';
}

export function cycleGoalLabel(goal) {
  const kind = cycleGoalKind(goal);
  return CYCLE_GOALS.find(({ id }) => id === kind).label;
}

function normalizeAppointments(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list
    .filter((item) => isPlainObject(item) && isDay(item.date))
    .map((item) => ({
      id: cleanText(item.id, 40) || `${item.date}-${cleanText(item.time, 5)}`,
      date: item.date,
      ...(TIME.test(item.time) ? { time: item.time } : {}),
      title: cleanText(item.title, 80) || 'Consulta',
      ...(item.done === true ? { done: true } : {}),
    }))
    .filter((item) => (seen.has(item.id) ? false : seen.add(item.id)))
    .sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`))
    .slice(-MAX_APPOINTMENTS);
}

// Perguntas que a pessoa quer levar para a consulta. Entram no resumo e no PDF.
function normalizeQuestions(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list
    .filter(isPlainObject)
    .map((item) => ({ id: cleanText(item.id, 40), text: cleanText(item.text, QUESTION_MAX_LENGTH) }))
    .filter((item) => item.id && item.text && (seen.has(item.id) ? false : seen.add(item.id)))
    .slice(0, MAX_QUESTIONS);
}

export function withQuestion(goal, text, id = Date.now().toString(36)) {
  const base = normalizeCycleGoal({ ...goal, kind: cycleGoalKind(goal) });
  const clean = cleanText(text, QUESTION_MAX_LENGTH);
  if (!clean) return base;
  return normalizeCycleGoal({ ...base, questions: [...(base.questions || []), { id, text: clean }] });
}

export function withoutQuestion(goal, id) {
  const base = normalizeCycleGoal({ ...goal, kind: cycleGoalKind(goal) });
  return normalizeCycleGoal({ ...base, questions: (base.questions || []).filter((item) => item.id !== id) });
}

function normalizeHotFlashes(map) {
  if (!isPlainObject(map)) return {};
  const out = {};
  for (const [day, times] of Object.entries(map)) {
    if (!isDay(day) || !Array.isArray(times)) continue;
    const valid = [...new Set(times.filter((time) => TIME.test(time)))].sort().slice(0, MAX_FLASHES_PER_DAY);
    if (valid.length) out[day] = valid;
  }
  return out;
}

function normalizePill(pill) {
  if (!isPlainObject(pill) || !isDay(pill.start)) return null;
  const active = PILL_ACTIVE_OPTIONS.includes(pill.active) ? pill.active : 21;
  const pause = active === 28 ? 0 : PILL_PAUSE_OPTIONS.includes(pill.pause) ? pill.pause : 7;
  return {
    start: pill.start,
    active,
    pause,
    ...(TIME.test(pill.time) ? { time: pill.time } : {}),
    ...(pill.onToday === true ? { onToday: true } : {}),
  };
}

// Devolve um objetivo válido, ou null quando não há nada para guardar.
export function normalizeCycleGoal(goal) {
  if (!isPlainObject(goal)) return null;
  const out = { kind: cycleGoalKind(goal) };
  if (isDay(goal.dueDate)) out.dueDate = goal.dueDate;
  const appointments = normalizeAppointments(goal.appointments);
  if (appointments.length) out.appointments = appointments;
  const hotFlashes = normalizeHotFlashes(goal.hotFlashes);
  if (Object.keys(hotFlashes).length) out.hotFlashes = hotFlashes;
  const pill = normalizePill(goal.pill);
  if (pill) out.pill = pill;
  const questions = normalizeQuestions(goal.questions);
  if (questions.length) out.questions = questions;
  if (isDay(goal.positiveSeen)) out.positiveSeen = goal.positiveSeen;
  return out;
}

// Semana e dia da gravidez contados da data prevista (40 semanas).
export function pregnancyProgress(dueDate, todayKey) {
  if (!isDay(dueDate) || !isDay(todayKey)) return null;
  const daysLeft = dayDiff(dueDate, todayKey);
  const elapsed = PREGNANCY_DAYS - daysLeft;
  if (elapsed < 0 || daysLeft < -42) return null;
  const week = Math.floor(elapsed / 7);
  const trimester = week < 14 ? 1 : week < 28 ? 2 : 3;
  return { week, day: elapsed % 7, daysLeft, trimester, start: addDays(dueDate, -PREGNANCY_DAYS) };
}

// Em que ponto da cartela a pessoa está hoje.
export function pillPackDay(pill, todayKey) {
  const config = normalizePill(pill);
  if (!config || !isDay(todayKey)) return null;
  const length = config.active + config.pause;
  const since = dayDiff(todayKey, config.start);
  if (since < 0) return { beforeStart: true, startsIn: -since, ...config };
  const pos = since % length;
  const packStart = addDays(todayKey, -pos);
  const inPause = pos >= config.active;
  return {
    ...config,
    pack: Math.floor(since / length) + 1,
    pill: inPause ? null : pos + 1,
    pauseDay: inPause ? pos - config.active + 1 : null,
    inPause,
    nextPack: addDays(packStart, length),
  };
}

export function hotFlashesOn(goal, day) {
  return Array.isArray(goal?.hotFlashes?.[day]) ? goal.hotFlashes[day] : [];
}

export function withHotFlash(goal, day, time) {
  if (!isDay(day) || !TIME.test(time)) return goal;
  const base = normalizeCycleGoal({ ...goal, kind: cycleGoalKind(goal) });
  const cutoff = addDays(day, -FLASH_HISTORY_DAYS);
  const hotFlashes = Object.fromEntries(Object.entries(base.hotFlashes || {}).filter(([key]) => key >= cutoff));
  const times = [...new Set([...(hotFlashes[day] || []), time])].sort().slice(0, MAX_FLASHES_PER_DAY);
  return normalizeCycleGoal({ ...base, hotFlashes: { ...hotFlashes, [day]: times } });
}

export function withoutHotFlash(goal, day, time) {
  const base = normalizeCycleGoal({ ...goal, kind: cycleGoalKind(goal) });
  const hotFlashes = { ...(base.hotFlashes || {}) };
  const times = (hotFlashes[day] || []).filter((item) => item !== time);
  if (times.length) hotFlashes[day] = times;
  else delete hotFlashes[day];
  return normalizeCycleGoal({ ...base, hotFlashes });
}

// Quantas ondas de calor nos últimos N dias, contando hoje.
export function hotFlashCount(goal, todayKey, days = 7) {
  const from = addDays(todayKey, -(days - 1));
  return Object.entries(goal?.hotFlashes || {})
    .filter(([day]) => day >= from && day <= todayKey)
    .reduce((sum, [, times]) => sum + times.length, 0);
}

export function upcomingAppointments(goal, todayKey) {
  return (goal?.appointments || []).filter((item) => item.date >= todayKey);
}

// Teste de gravidez positivo recente que ainda não foi respondido.
export function pendingPositiveTest(goal, cycleLog, todayKey, days = 45) {
  if (cycleGoalKind(goal) === 'pregnant') return '';
  const from = addDays(todayKey, -days);
  const seen = goal?.positiveSeen || '';
  return (
    Object.entries(cycleLog || {})
      .filter(([day, log]) => day >= from && day <= todayKey && day > seen && log?.pregnancyTestResult === 'positive')
      .map(([day]) => day)
      .sort()
      .pop() || ''
  );
}

// Grava o objetivo no estado. Com flashDay, marca também "Ondas de calor" nos sintomas do dia,
// para o registro aparecer nos padrões. Devolve as fatias que precisam ser salvas.
export function applyCycleGoal(state, next, { flashDay = '' } = {}) {
  const goal = normalizeCycleGoal(next);
  if (goal) state.settings.prefs.cycleGoal = goal;
  else delete state.settings.prefs.cycleGoal;
  if (!isDay(flashDay)) return ['settings'];
  const log = state.cycleLog[flashDay] ? { ...state.cycleLog[flashDay] } : {};
  const pain = Array.isArray(log.pain) ? log.pain : [];
  if (pain.includes('hotflash')) return ['settings'];
  state.cycleLog[flashDay] = { ...log, pain: [...pain, 'hotflash'] };
  return ['settings', 'cycleLog'];
}
