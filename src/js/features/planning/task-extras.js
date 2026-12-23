import { isNotice } from '../reminders/notices.js';
import { baseRepeatOf, normalizeRepeatRule } from './recurrence.js';

// O que a tarefa tem e o banco não tem coluna. Como os extras dos hábitos, vai nas preferências da conta, pelo id da
// tarefa, e volta para ela ao carregar.
const MOMENTS = new Set(['manha', 'tarde', 'noite']);
const HALF_DAY = 12 * 60;

// O app anterior ainda grava a duração. Aqui ela só é preservada.
function normalizeDuration(value) {
  const minutes = Number(value);
  return Number.isInteger(minutes) && minutes >= 5 && minutes <= HALF_DAY ? minutes : null;
}

function collect(tasks, read) {
  const extras = {};
  for (const task of tasks) {
    const extra = task?.id ? read(task) : {};
    if (Object.keys(extra).length) extras[task.id] = extra;
  }
  return extras;
}

function planOf({ moment, notice }) {
  return { ...(MOMENTS.has(moment) ? { moment } : {}), ...(isNotice(notice) ? { notice } : {}) };
}

/** Duração e repetição personalizada (preferences.taskExtras). */
export const collectTaskExtras = (tasks) =>
  collect(tasks, (task) => {
    const duration = normalizeDuration(task.duration);
    const repeatRule = normalizeRepeatRule(task.repeatRule);
    return { ...(duration ? { duration } : {}), ...(repeatRule ? { repeatRule } : {}) };
  });

/**
 * Momento do dia e aviso (preferences.taskPlan). Em chave separada porque o app anterior não os conhece, e ele refaz a
 * taskExtras inteira quando salva.
 */
export const collectTaskPlan = (tasks) => collect(tasks, planOf);

export const taskPlanFor = (plan) => planOf(plan && typeof plan === 'object' ? plan : {});

// row.repeat_rule precisa bater com a base da regra; se outra versão do app trocou a repetição, a regra
// personalizada antiga deixa de valer.
export function taskExtrasFor(extra, row = {}) {
  if (!extra || typeof extra !== 'object' || Array.isArray(extra)) return {};
  const out = {};
  const duration = normalizeDuration(extra.duration);
  if (duration) out.duration = duration;
  const rule = normalizeRepeatRule(extra.repeatRule);
  if (rule && (!row.repeat_rule || row.repeat_rule === baseRepeatOf(rule))) out.repeatRule = rule;
  return out;
}
