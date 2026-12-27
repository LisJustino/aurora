// Agenda dos lembretes: o que avisar, quando e com que texto. Só contas, sem tela nem rede.
import { addDays, dk } from '../../utils/dates.js';
import { isOwnNotice, NO_NOTICE, noticeAt, noticeOf } from './notices.js';

export const REMINDER_DEFAULTS = Object.freeze({
  on: false,
  summary: false,
  bills: true,
  tasks: true,
  habits: false,
  cycle: false,
  quiet: true,
  hide: true,
  summaryAt: '08:00',
  billsAt: '09:00',
  tasksBefore: 10,
  habitsAt: '20:00',
});
export const REMINDER_KINDS = Object.freeze(['summary', 'bills', 'tasks', 'habits', 'cycle']);
export const SUMMARY_TIMES = Object.freeze(['07:00', '08:00', '09:00']);
export const BILLS_TIMES = Object.freeze(['07:00', '08:00', '09:00', '12:00', '18:00', '20:00']);
export const HABITS_TIMES = Object.freeze(['18:00', '19:00', '20:00', '21:00']);
export const TASKS_BEFORE = Object.freeze([0, 10, 30, 60]);
const MAX_REMINDERS_PER_DAY = 3;

const HORIZON_DAYS = 30;
// Sem abrir o app por uma semana, o aviso de hábitos para: insistir todo dia vira incômodo.
const HABITS_HORIZON_DAYS = 7;
const SUMMARY_HORIZON_DAYS = 7;
const MAX_ITEMS = 100;
// Quando passa do limite do dia, estes entram primeiro. O que a pessoa pediu na própria tarefa ou hábito sai sempre.
const PRIORITY = { summary: 0, bills: 1, cycle: 2, tasks: 3, habits: 4 };
const ASKED = -1;

export function normalizeReminders(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const out = { ...REMINDER_DEFAULTS };
  for (const key of ['on', ...REMINDER_KINDS, 'quiet', 'hide']) {
    if (typeof source[key] === 'boolean') out[key] = source[key];
  }
  if (SUMMARY_TIMES.includes(source.summaryAt)) out.summaryAt = source.summaryAt;
  if (BILLS_TIMES.includes(source.billsAt)) out.billsAt = source.billsAt;
  if (HABITS_TIMES.includes(source.habitsAt)) out.habitsAt = source.habitsAt;
  if (TASKS_BEFORE.includes(source.tasksBefore)) out.tasksBefore = source.tasksBefore;
  return out;
}

const at = (day, time) => new Date(`${day}T${time}:00`);
const isQuiet = (date) => date.getHours() >= 22 || date.getHours() < 7;
export const hourLabel = (time) => {
  const [hour, minute] = time.split(':');
  return `${Number(hour)}h${minute === '00' ? '' : minute}`;
};
const clip = (text, max) => {
  const value = String(text || '').trim();
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
};

const counted = (count, one, many) => (count ? `${count} ${count === 1 ? one : many}` : '');

// Só quantidades: nada de nome ou valor, mesmo com os detalhes à mostra.
function summaryItem(day, { bills, tasks, habits }) {
  const parts = [
    counted(bills, 'conta', 'contas'),
    counted(tasks, 'tarefa', 'tarefas'),
    counted(habits, 'hábito', 'hábitos'),
  ].filter(Boolean);
  if (!parts.length) return null;
  const last = parts.pop();
  return {
    key: `summary:${day}`,
    kind: 'summary',
    url: '/inicio',
    title: `Hoje: ${parts.length ? `${parts.join(', ')} e ${last}` : last}`,
    body: 'Toque para ver o seu dia.',
  };
}

function billsItem(day, bills, hide, formatMoney) {
  const many = bills.length > 1;
  const base = { key: `bills:${day}`, kind: 'bills', url: '/financas' };
  if (hide || many) {
    return {
      ...base,
      title: many ? `${bills.length} contas vencem amanhã` : 'Uma conta vence amanhã',
      body: hide ? 'Toque para ver em Finanças.' : clip(bills.map((bill) => bill.label).join(', '), 160),
    };
  }
  return { ...base, title: clip(`${bills[0].label} vence amanhã`, 110), body: formatMoney(bills[0].cents) };
}

const NOTICE_TEXT = {
  0: { body: 'Agora' },
  60: { body: 'Daqui a 1 hora' },
  '0d': { body: 'Para hoje', when: ' hoje' },
  '1d': { body: 'Amanhã', when: ' amanhã' },
  '3d': { body: 'Daqui a três dias', when: ' em três dias' },
};

function taskItem(task, notice, isAsked, hide) {
  const at = task.time ? ` às ${hourLabel(task.time)}` : '';
  const { body, when = '' } = NOTICE_TEXT[notice] || { body: `Daqui a ${notice} minutos` };
  return {
    key: ['tasks', task.id, task.dueDate, task.time || '', ...(isAsked ? [notice] : [])].join(':'),
    kind: 'tasks',
    url: '/inicio',
    title: hide ? `Você tem uma tarefa${when}${at}` : `${clip(task.title, 90)}${at}`,
    body: hide ? 'Toque para ver o seu dia.' : body,
  };
}

const habitItem = ({ id, name, time }, day, hide) => ({
  key: ['habits', id, day, time].join(':'),
  kind: 'habits',
  url: '/habitos',
  title: hide ? 'Hora de um hábito seu' : clip(name, 110),
  body: hide ? 'Toque para marcar.' : 'Agora',
});

/**
 * @param {object} input
 * @param {object} input.settings Preferências já normalizadas.
 * @param {Date} input.now
 * @param {{date: string, label: string, cents: number}[]} [input.bills] Contas e faturas a pagar.
 * @param {(day: string) => number} [input.billsDue] Contas que vencem no dia ou estão atrasadas nele.
 * @param {{id: string, title: string, dueDate: string, time?: string, notice?: string, done?: boolean}[]} [input.tasks]
 * @param {(day: string) => { id: string, name: string, time: string }[]} [input.habitNotices] Hábitos do dia, ainda por fazer, com hora própria.
 * @param {(day: string) => number} [input.habitsMissing] Hábitos que faltam no dia.
 * @param {string|null} [input.nextPeriod] Dia previsto da próxima menstruação.
 * @param {boolean} [input.cycleDiscreet]
 * @param {(cents: number) => string} [input.formatMoney]
 */
export function buildReminderPlan({
  settings,
  now,
  bills = [],
  billsDue = () => 0,
  tasks = [],
  habitsMissing = () => 0,
  habitNotices = () => [],
  nextPeriod = null,
  cycleDiscreet = false,
  formatMoney = String,
}) {
  if (!settings.on) return [];
  const today = dk(now);
  const lastDay = addDays(today, HORIZON_DAYS);
  const items = [];
  const push = (fireAt, item, isAsked = false) => {
    if (Number.isNaN(fireAt.getTime()) || fireAt <= now) return;
    if (settings.quiet && !isAsked && isQuiet(fireAt)) return;
    items.push({ rank: isAsked ? ASKED : PRIORITY[item.kind], item, day: dk(fireAt), fireAt: fireAt.toISOString() });
  };

  if (settings.summary) {
    for (let offset = 0; offset < SUMMARY_HORIZON_DAYS; offset += 1) {
      const day = addDays(today, offset);
      const item = summaryItem(day, {
        bills: billsDue(day),
        tasks: tasks.filter((task) => !task.done && task.dueDate && task.dueDate <= day).length,
        habits: habitsMissing(day),
      });
      if (item) push(at(day, settings.summaryAt), item);
    }
  }
  if (settings.bills) {
    const byDay = new Map();
    for (const bill of bills) {
      if (bill.date > today && bill.date <= lastDay) byDay.set(bill.date, [...(byDay.get(bill.date) || []), bill]);
    }
    for (const [day, list] of byDay) {
      push(at(addDays(day, -1), settings.billsAt), billsItem(day, list, settings.hide, formatMoney));
    }
  }
  for (const task of tasks) {
    if (task.done || !task.dueDate || task.dueDate < today || task.dueDate > lastDay) continue;
    const notice = noticeOf(task, settings);
    const isAsked = isOwnNotice(task, settings);
    if (notice !== NO_NOTICE) push(noticeAt(task, notice), taskItem(task, notice, isAsked, settings.hide), isAsked);
  }
  for (let offset = 0; offset < HABITS_HORIZON_DAYS; offset += 1) {
    const day = addDays(today, offset);
    for (const habit of habitNotices(day)) push(at(day, habit.time), habitItem(habit, day, settings.hide), true);
  }
  if (settings.habits) {
    for (let offset = 0; offset < HABITS_HORIZON_DAYS; offset += 1) {
      const day = addDays(today, offset);
      const missing = habitsMissing(day);
      if (!missing) continue;
      push(at(day, settings.habitsAt), {
        key: `habits:${day}`,
        kind: 'habits',
        url: '/habitos',
        title: 'Seus hábitos de hoje',
        // A contagem só é certa para hoje; nos outros dias ela ainda vai mudar.
        body:
          settings.hide || offset > 0
            ? 'Ainda dá tempo de marcar.'
            : `${missing === 1 ? 'Falta 1' : `Faltam ${missing}`} para fechar o dia.`,
      });
    }
  }
  if (settings.cycle && nextPeriod && nextPeriod > today && nextPeriod <= lastDay) {
    const discreet = settings.hide || cycleDiscreet;
    push(at(addDays(nextPeriod, -1), '09:00'), {
      key: `cycle:${nextPeriod}`,
      kind: 'cycle',
      url: '/ciclo',
      title: discreet ? 'Você tem um lembrete' : 'Menstruação prevista para amanhã',
      body: discreet ? 'Toque para abrir o Aurora.' : 'É uma estimativa e pode variar.',
    });
  }

  const perDay = new Map();
  return items
    .sort((a, b) => a.rank - b.rank || a.fireAt.localeCompare(b.fireAt))
    .filter(({ day, rank }) => {
      const count = perDay.get(day) || 0;
      perDay.set(day, count + 1);
      return rank === ASKED || count < MAX_REMINDERS_PER_DAY;
    })
    .sort((a, b) => a.fireAt.localeCompare(b.fireAt))
    .slice(0, MAX_ITEMS)
    .map(({ item, day, fireAt }) => ({ ...item, day, fire_at: fireAt }));
}
