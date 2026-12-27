// @ts-check
// O que muda na conta quando algo do dia é marcado, desmarcado ou adiado.
// As funções alteram a conta recebida; quem chama passa uma cópia.
import { addDays, pk } from '../../utils/dates.js';
import { toggleCycleItem } from '../cycle/day-items.js';
import { newId } from '../../utils/ids.js';
import { isCreditAccount } from '../finance/calculations.js';
import { addHabitAmount, isWaterHabit } from '../habits/model.js';
import { waterGoalForHabit, waterGoalReached, waterMlForDay } from '../habits/water-goal.js';
import { setDay, setTime } from '../planning/edit-task.js';
import { nextRepeat, releaseRepeat, repeatText } from '../planning/recurrence.js';
import { toggleReview } from './reviews.js';

/** @typedef {import('./describe.js').DayItem} DayItem */

const byId = (list, id) => list.find((record) => record.id === id);
const repeats = (task) => Boolean(task.repeat && task.repeat !== 'none' && task.dueDate);

const sameRepeat = (a, b) => a.title === b.title && repeatText(a) === repeatText(b);

function toggleTask(account, id, { today, now }) {
  const task = byId(account.tasks, id);
  if (!task) return;
  if (task.done) {
    task.done = false;
    delete task.doneAt;
    if (repeats(task)) {
      const { dueDate } = nextRepeat(task, today);
      account.tasks = account.tasks.filter(
        (other) => other === task || other.done || other.dueDate !== dueDate || !sameRepeat(other, task),
      );
    }
    return;
  }
  if (repeats(task)) {
    const next = {
      ...structuredClone(task),
      ...nextRepeat(task, today),
      id: newId(),
      createdAt: now.getTime(),
      ...(task.subtasks ? { subtasks: task.subtasks.map((step) => ({ ...step, id: newId(), done: false })) } : {}),
    };
    releaseRepeat(next);
    account.tasks.push(next);
  }
  task.done = true;
  task.doneAt = now.toISOString();
  task.subtasks?.forEach((step) => {
    step.done = true;
  });
}

function toggleEvent(account, item, { now }) {
  const mirror = account.tasks.find((task) => task.groupId === item.id);
  if (mirror) {
    mirror.done = !mirror.done;
    if (mirror.done) mirror.doneAt = now.toISOString();
    else delete mirror.doneAt;
    return;
  }
  account.tasks.push({
    id: newId(),
    title: item.title.slice(0, 120),
    done: true,
    doneAt: now.toISOString(),
    dueDate: item.day,
    priority: 'normal',
    createdAt: now.getTime(),
    groupId: item.id,
    groupTitle: 'Google Calendar',
  });
}

function toggleMoney(account, id, { today }) {
  const tx = byId(account.finance.tx, id);
  if (!tx) return;
  tx.paid = tx.paid === false;
  if (tx.paid) tx.settledDate = today;
  else delete tx.settledDate;
}

// A fatura não é um lançamento: pagar é transferir da conta para o cartão.
function toggleInvoice(account, item, { today, now }) {
  const { finance } = account;
  const isPayment = (tx) => tx.type === 'tr' && tx.toAccountId === item.id && tx.date === today;
  if (item.done) {
    finance.tx = finance.tx.filter((tx) => !isPayment(tx));
    return;
  }
  const card = byId(finance.accounts, item.id);
  const payer =
    byId(finance.accounts, card?.linkedAccountId) || finance.accounts.find((option) => !isCreditAccount(option));
  if (!card || !payer) return;
  finance.tx.push({
    id: newId(),
    type: 'tr',
    accountId: payer.id,
    toAccountId: card.id,
    cents: item.cents,
    date: today,
    desc: item.title,
    paid: true,
    createdAt: now.getTime(),
  });
}

function setCompletion(habit, day, done) {
  const others = habit.completions.filter((date) => date !== day);
  habit.completions = done ? [...others, day].sort() : others;
}

const sameHour = (day, now) => {
  const date = pk(day);
  date.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
  return date;
};

const MAX_ENTRY_ML = 10000;

/** Tira do registro mais novo para o mais antigo. O último a mudar pode ficar só com uma parte. */
function takeWater(account, ml, day) {
  let left = ml;
  const newestFirst = account.water
    .filter((entry) => waterMlForDay([entry], day))
    .sort((a, b) => b.at.localeCompare(a.at));
  for (const entry of newestFirst) {
    if (left <= 0) return;
    if (entry.ml > left) {
      entry.ml -= left;
      return;
    }
    left -= entry.ml;
    account.water = account.water.filter((other) => other !== entry);
  }
}

function addWater(account, habit, ml, { today, now }) {
  if (ml > 0)
    account.water.push({ id: newId(), ml: Math.min(MAX_ENTRY_ML, ml), at: sameHour(today, now).toISOString() });
  else takeWater(account, -ml, today);
  const goal = waterGoalForHabit(habit, account.settings.prefs.waterGoalMl);
  setCompletion(habit, today, waterGoalReached(waterMlForDay(account.water, today), goal));
}

function toggleHabit(account, item, context) {
  const habit = byId(account.habits, item.id);
  if (!habit) return;
  if (!item.amount) return setCompletion(habit, context.today, !item.done);
  const { done, total, step = 1 } = item.amount;
  // Quem passou da meta volta para logo abaixo dela.
  addAmount(account, item, item.done ? total - step - done : Math.max(step, total - done), context);
}

/** Soma ml de água, páginas ou o que o hábito contar. Negativo tira. */
export function addAmount(account, item, delta, context) {
  const habit = byId(account.habits, item.id);
  if (!habit) return;
  if (isWaterHabit(habit)) addWater(account, habit, delta, context);
  else addHabitAmount(habit, context.today, delta);
}

/**
 * Marca o que falta ou desmarca o que já foi.
 * @param {any} account
 * @param {DayItem} item
 * @param {{ today: string, now: Date }} context
 */
export function toggleItem(account, item, context) {
  if (item.kind === 'task') toggleTask(account, item.id, context);
  else if (item.kind === 'event') toggleEvent(account, item, context);
  else if (item.kind === 'invoice') toggleInvoice(account, item, context);
  else if (item.kind === 'habit') toggleHabit(account, item, context);
  else if (item.kind === 'pill' || item.kind === 'appointment') toggleCycleItem(account, item);
  else if (item.kind === 'review') toggleReview(account, item, context.today);
  else toggleMoney(account, item.id, context);
}

/** Marca um passo da tarefa. Devolve verdadeiro quando era o último que faltava. */
export function toggleStep(account, taskId, stepId) {
  const steps = byId(account.tasks, taskId)?.subtasks || [];
  const step = byId(steps, stepId);
  if (!step) return false;
  step.done = !step.done;
  return steps.every((other) => other.done);
}

export const canPostpone = (item) => !['event', 'invoice', 'review', 'pill', 'appointment'].includes(item.kind);

/** Muda o dia de uma tarefa que ficou para depois. A hora era do dia que passou. */
export function postponeTo(account, task, day, context) {
  setDay(account, task, day, context);
  setTime(account, task, '', context);
}

const MANY_LATE = 3;

/** As atrasadas que dá para passar de uma vez. Com poucas, cada uma já tem o seu botão. @param {DayItem[]} items */
export function lateToPostpone(items) {
  const late = items.filter((item) => item.late && canPostpone(item));
  return late.length < MANY_LATE ? [] : late;
}

/** Passa para amanhã. Hábito não muda de dia: ele só é pulado hoje. */
export function postponeItem(account, item, context) {
  const { today } = context;
  const tomorrow = addDays(today, 1);
  if (item.kind === 'habit') {
    const habit = byId(account.habits, item.id);
    if (habit) habit.skipped = [...new Set([...(habit.skipped || []), today])].sort();
    return;
  }
  if (item.kind === 'task') {
    const task = byId(account.tasks, item.id);
    if (task) postponeTo(account, task, tomorrow, context);
    return;
  }
  const tx = byId(account.finance.tx, item.id);
  if (tx) tx.date = tomorrow;
}
