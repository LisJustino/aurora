// @ts-check
// Como cada registro da conta aparece num dia: tarefa, compromisso, conta, entrada, fatura e hábito.
import { addDays, isoDay, pk, shiftMonth } from '../../utils/dates.js';
import { cardStatements, isCreditAccount, isPaid } from '../finance/calculations.js';
import { habitAmountFor, habitDayOverview, habitKind, habitStats, isWaterHabit } from '../habits/model.js';
import { waterGoalForHabit, waterMlForDay } from '../habits/water-goal.js';

/**
 * @typedef {'task' | 'event' | 'bill' | 'income' | 'invoice' | 'habit' | 'review' | 'pill' | 'appointment'} DayItemKind
 *
 * @typedef {object} DayItem
 * @property {string} key único na lista, no formato `tipo:id`
 * @property {DayItemKind} kind
 * @property {string} id
 * @property {string} title
 * @property {string} day dia marcado, em `AAAA-MM-DD`
 * @property {number | null} hour hora decimal (14h30 vira 14.5)
 * @property {number | null} [endHour]
 * @property {'' | 'manha' | 'tarde' | 'noite'} moment
 * @property {boolean} done
 * @property {boolean} late
 * @property {0 | 1 | 2} priority 1 é importante e 2 é a principal do dia
 * @property {number} [cents]
 * @property {{ id: string, title: string, done: boolean }[]} [steps]
 * @property {{ done: number, total: number, unit: string, step?: number }} [amount] `step` é quanto o botão soma, quando não é um
 * @property {{ streak: number, lastDays: number }} [rhythm]
 * @property {string} [icon]
 * @property {string} [note]
 * @property {boolean} [ended] compromisso que já acabou: conta como resolvido, sem a pessoa marcar
 * @property {boolean} [isFixed] ainda não existe na conta, ou é de um dia que já fechou: aparece, mas não abre
 */

export const CUP_ML = 250;
const MOMENT_HOUR = { manha: 8, tarde: 15, noite: 21 };
const HOUR_WITHOUT_TIME = { bill: 18.5, invoice: 18.5, income: 12 };

const LAST = 24;
const toHour = (time) => {
  const [hour, minute] = String(time || '')
    .split(':')
    .map(Number);
  return Number.isInteger(hour) && Number.isInteger(minute) ? hour + minute / 60 : null;
};

const base = (kind, id, title, day, extra) => ({
  key: `${kind}:${id}`,
  kind,
  id,
  title,
  day,
  hour: null,
  moment: '',
  done: false,
  late: false,
  priority: 0,
  ...extra,
});

export const isListItem = (task) => Boolean(String(task.list || '').trim());
export const isEventMirror = (task) => String(task.groupId || '').startsWith('google-calendar:');

/** Chave que liga um compromisso da agenda à tarefa que guarda se ele foi feito. */
function eventKey({ accountIdentity, calendarId, id }) {
  return accountIdentity && calendarId && id ? `google-calendar:${accountIdentity}:${calendarId}:${id}` : '';
}

/** A principal de um dia que passou sem ser feita continua importante. */
function priorityOf(task, today, focus) {
  if (focus[today]?.ids[0] === task.id) return 2;
  return task.priority === 'high' || focus[task.dueDate]?.ids[0] === task.id ? 1 : 0;
}

/**
 * @param {any} task
 * @param {string} today
 * @param {Record<string, { ids: string[] }>} [focus]
 * @returns {DayItem}
 */
export function taskItem(task, today, focus = {}) {
  const day = task.dueDate || '';
  const hour = toHour(task.time);
  const end = hour !== null && task.duration ? hour + task.duration / 60 : LAST;
  return base('task', task.id, task.title, day, {
    hour,
    ...(end < LAST ? { endHour: end } : {}),
    moment: task.moment || '',
    done: task.done === true,
    late: Boolean(day) && !task.done && day < today,
    priority: priorityOf(task, today, focus),
    ...(task.subtasks?.length ? { steps: task.subtasks } : {}),
    ...(task.icon ? { icon: task.icon } : {}),
  });
}

const EVENT_LENGTH = 1;

/** Se o compromisso já acabou. Sem hora de fim, vale uma hora. O dia inteiro e o que passa da meia-noite não acabam. */
function hasEnded({ hour, endHour }, now) {
  if (hour === null || (endHour !== null && endHour <= hour)) return false;
  return (endHour ?? hour + EVENT_LENGTH) <= now.getHours() + now.getMinutes() / 60;
}

/** @param {any} event @param {any[]} tasks @param {Date} [now] só para o que é de hoje @returns {DayItem} */
export function eventItem(event, tasks, now) {
  const key = eventKey(event);
  const id = key || `${event.title}:${event.day}:${event.time || ''}`;
  const hours = { hour: event.allDay ? null : toHour(event.time), endHour: event.allDay ? null : toHour(event.end) };
  const isMarked = Boolean(key) && tasks.some((task) => task.groupId === key && task.done === true);
  const ended = !isMarked && Boolean(now) && hasEnded(hours, now);
  return base('event', id, event.title, event.day, {
    ...hours,
    done: isMarked || ended,
    ...(ended ? { ended, note: 'Já acabou' } : {}),
  });
}

/** @returns {DayItem} */
export function moneyItem(tx, today) {
  return base(tx.type === 'in' ? 'income' : 'bill', tx.id, tx.desc || tx.category || 'Conta', tx.date, {
    cents: tx.cents,
    done: isPaid(tx),
    late: !isPaid(tx) && tx.date < today,
    priority: tx.important ? 1 : 0,
  });
}

// "Cartão" vira "Fatura do cartão"; um nome próprio fica como a pessoa escreveu.
const invoiceTitle = (name) => (/^cart[ãa]o/i.test(name) ? `Fatura do c${name.slice(1)}` : `Fatura ${name}`);
const accountOf = (finance, id) => finance.accounts.find((account) => account.id === id);
/** Conta ou entrada com dia marcado, e a parcela da fatura. Compra no cartão não é: quem vence é a fatura. */
export const isDatedMoney = (finance, tx) =>
  tx.type === 'tr' ? tx.invoiceInstallment === true : !isCreditAccount(accountOf(finance, tx.accountId));

/** Pagamento do cartão feito hoje. A parcela combinada com o banco aparece por conta própria. */
export const isInvoicePayment = (tx, cardId, today) =>
  tx.type === 'tr' && tx.toAccountId === cardId && tx.date === today && !tx.invoiceInstallment;

// Gasto lançado na hora também fica "pago hoje", mas não é conta do dia.
export const wasWaiting = (tx, today) => Boolean(tx.recId) || tx.date !== today || isoDay(tx.createdAt) !== today;

const payableOf = (finance, card, today) =>
  cardStatements(finance, card, today, { shiftMonth, parseDate: pk }).payable.filter(({ dueDate }) => dueDate);

/** Faturas que ainda vão vencer, uma para cada mês fechado ou em aberto. @returns {DayItem[]} */
export const comingInvoices = (finance, today) =>
  finance.accounts.filter(isCreditAccount).flatMap((card) =>
    payableOf(finance, card, today)
      .filter(({ dueDate }) => dueDate > today)
      .map(({ dueDate, cents }) => base('invoice', card.id, invoiceTitle(card.name), dueDate, { cents })),
  );

/** A fatura que venceu até hoje, ou a que foi paga hoje. @returns {DayItem[]} */
export function invoiceItems(finance, today) {
  return finance.accounts.filter(isCreditAccount).flatMap((card) => {
    const owed = payableOf(finance, card, today).filter(({ dueDate }) => dueDate <= today);
    const paidToday = finance.tx.filter((tx) => isInvoicePayment(tx, card.id, today) && isPaid(tx));
    const open = owed.length > 0;
    if (!open && !paidToday.length) return [];
    const sum = (list) => list.reduce((total, entry) => total + entry.cents, 0);
    const day = open ? owed[0].dueDate : today;
    return base('invoice', card.id, invoiceTitle(card.name), day, {
      cents: sum(open ? owed : paidToday),
      done: !open,
      late: open && day < today,
    });
  });
}

function habitAmount(habit, water, day, waterGoalMl) {
  if (isWaterHabit(habit)) {
    return { done: waterMlForDay(water, day), total: waterGoalForHabit(habit, waterGoalMl), unit: 'ml', step: CUP_ML };
  }
  if (habitKind(habit) !== 'count') return null;
  return { done: habitAmountFor(habit, day), total: habit.target || 1, unit: habit.unit || 'vezes' };
}

/** O hábito num dia, com o quanto já foi feito nele. @returns {DayItem} */
export function habitItem(habit, { water, settings }, today) {
  const amount = habitAmount(habit, water, today, settings.prefs.waterGoalMl);
  const lastDays = Array.from({ length: 7 }, (_, index) => addDays(today, -index));
  return base('habit', habit.id, habit.name, today, {
    moment: habit.moment || '',
    done: habit.completions.includes(today),
    rhythm: {
      streak: habitStats(habit, today).streak,
      lastDays: lastDays.filter((day) => habit.completions.includes(day)).length,
    },
    ...(amount ? { amount } : {}),
    ...(habit.icon ? { icon: habit.icon } : {}),
  });
}

/** Os hábitos previstos para o dia. @returns {DayItem[]} */
export function habitItems(account, today) {
  if (!account.settings.areas.habits) return [];
  const weekday = pk(today).getDay();
  return habitDayOverview(account.habits, today)
    .scheduled.filter(({ skipped = [], restDays = [] }) => !skipped.includes(today) && !restDays.includes(weekday))
    .map((habit) => habitItem(habit, account, today));
}

/** Fechar a semana ou o ano. @returns {DayItem} */
export const reviewItem = ({ id, title, icon, done }, today) => base('review', id, title, today, { icon, done });

// Principal, atrasado e importante sem hora vêm antes. O resto segue o relógio.
function orderOf(item) {
  if (item.priority === 2) return -2;
  if (item.late) return -1;
  if (item.hour !== null) return item.hour;
  if (item.moment) return MOMENT_HOUR[item.moment];
  if (item.priority) return 0;
  if (item.amount) return 19;
  return HOUR_WITHOUT_TIME[item.kind] ?? 17;
}
/** @param {DayItem} a @param {DayItem} b */
export const byOrder = (a, b) => orderOf(a) - orderOf(b);
