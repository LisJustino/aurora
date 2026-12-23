// @ts-check
// O aviso de uma tarefa. Com hora, conta para trás a partir dela. Sem hora, sai às 9h.
import { addDays, pk } from '../../utils/dates.js';

export const NO_NOTICE = 'none';
const MORNING = 9;
const WITH_TIME = { 0: 'Na hora', 10: '10 min antes', 30: '30 min antes', 60: '1 hora antes', '1d': 'Um dia antes' };
const WITHOUT_TIME = { '0d': 'No dia, às 9h', '1d': 'Um dia antes', '3d': 'Três dias antes' };
// Meia hora só aparece para quem já escolheu isso em Ajustes.
const HIDDEN = '30';

/** @typedef {{ time?: string, notice?: string }} Noticed o que da tarefa interessa ao aviso */
/** @typedef {{ on: boolean, tasks: boolean, tasksBefore: number }} ReminderSettings já normalizadas */

/** @param {Noticed} task @returns {Record<string, string>} */
const labelsOf = ({ time }) => (time ? WITH_TIME : WITHOUT_TIME);

/** @param {unknown} value */
export const isNotice = (value) =>
  value === NO_NOTICE || (typeof value === 'string' && (value in WITH_TIME || value in WITHOUT_TIME));

/** Aviso contado a partir da hora não serve para tarefa sem hora, e o contrário também. */
export const noticeFits = (task, notice) => notice === NO_NOTICE || notice in labelsOf(task);

/**
 * O aviso que vale: o da tarefa ou, sem um próprio, o combinado em Ajustes para tarefa com hora.
 * @param {Noticed} task
 * @param {ReminderSettings} reminders
 */
export function noticeOf(task, reminders) {
  if (!reminders.on) return NO_NOTICE;
  if (task.notice && noticeFits(task, task.notice)) return task.notice;
  return task.time && reminders.tasks ? String(reminders.tasksBefore) : NO_NOTICE;
}

/** Se foi escolhido na própria tarefa. Pedido assim, ele vale mesmo à noite e passa na frente dos outros. */
export const isOwnNotice = (task, reminders) => Boolean(task.notice) && noticeOf(task, reminders) === task.notice;

/** @param {Noticed} task @param {string} notice */
export const noticeLabel = (task, notice) => labelsOf(task)[notice] || 'Sem aviso';

/** @param {Noticed} task @param {string} current */
export const noticeOptions = (task, current) => [
  { value: NO_NOTICE, title: 'Sem aviso' },
  ...Object.entries(labelsOf(task))
    .filter(([value]) => value !== HIDDEN || value === current)
    .map(([value, title]) => ({ value, title })),
];

/**
 * @param {{ dueDate: string, time?: string }} task
 * @param {string} notice
 * @returns {Date}
 */
export function noticeAt({ dueDate, time }, notice) {
  const days = notice.endsWith('d') ? Number(notice[0]) : 0;
  const date = pk(addDays(dueDate, -days));
  const [hour, minute] = time ? time.split(':').map(Number) : [MORNING, 0];
  date.setHours(hour, minute - (days || !time ? 0 : Number(notice)));
  return date;
}
