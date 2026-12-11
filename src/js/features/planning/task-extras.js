import { normalizeDuration } from './day-blocks.js';
import { baseRepeatOf, normalizeRepeatRule } from './recurrence.js';

// Campos da tarefa sem coluna própria no banco (duração e repetição personalizada). Como os extras dos
// hábitos, vão nas preferências da conta (preferences.taskExtras), por id, e voltam para a tarefa ao carregar.
export function collectTaskExtras(tasks) {
  const extras = {};
  for (const task of tasks || []) {
    if (!task?.id) continue;
    const extra = {};
    const duration = normalizeDuration(task.duration);
    if (duration) extra.duration = duration;
    const rule = normalizeRepeatRule(task.repeatRule);
    if (rule) extra.repeatRule = rule;
    if (Object.keys(extra).length) extras[task.id] = extra;
  }
  return extras;
}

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
