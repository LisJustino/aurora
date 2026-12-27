// @ts-check
// Buscar em tudo o que a conta tem, sem ligar para acento nem maiúscula. Todas as palavras precisam estar.
import { eventItem, isDatedMoney, isEventMirror, isListItem, taskItem } from '../day/describe.js';
import { undatedTasks, upcomingBills } from '../day/items.js';
import { capitalize, dayAndTime, doneLabel, relativeDay } from '../day/labels.js';
import { isPaid } from '../finance/calculations.js';
import { goalsOf, plannedYears } from '../planning/goals.js';
import { listsOf } from '../planning/lists.js';
import { isoDay } from '../../utils/dates.js';

const LEAST = 2;
const BEFORE = 30;
const AFTER = 60;

/**
 * @typedef {object} Found
 * @property {'task' | 'event' | 'habit' | 'money' | 'list' | 'goal' | 'diary' | 'page'} kind
 * @property {string} id
 * @property {string} title
 * @property {string} note
 * @property {string} [day]
 * @property {number} [cents]
 * @property {boolean} [isIncome]
 * @property {string} [icon]
 * @property {string} [href]
 *
 * @typedef {{ title: string, words: string, icon?: string, href: string }} Page
 * @typedef {{ today: string, events?: any[], pages?: Page[], lists?: import('../planning/lists.js').List[] }} Context
 */

export const plain = (text) =>
  String(text || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('pt-BR');
const wordsOf = (query) => plain(query).split(/\s+/).filter(Boolean);

/**
 * O texto em três partes, com o pedaço encontrado no meio.
 * @param {string} text
 * @param {string} query
 * @returns {[string, string, string]}
 */
export function highlight(text, query) {
  const whole = text.normalize('NFC');
  const searched = plain(whole);
  const hits = wordsOf(query)
    .map((word) => ({ at: searched.indexOf(word), length: word.length }))
    .filter(({ at }) => at >= 0)
    .sort((a, b) => a.at - b.at);
  if (!hits.length || searched.length !== whole.length) return [whole, '', ''];
  const [{ at, length }] = hits;
  return [whole.slice(0, at), whole.slice(at, at + length), whole.slice(at + length)];
}

/** Um pedaço do texto em volta do que foi encontrado. */
function excerpt(text, query) {
  const [before, hit, after] = highlight(text.replace(/\s+/g, ' ').trim(), query);
  if (!hit) return before.slice(0, BEFORE + AFTER);
  const start = before.length > BEFORE ? before.indexOf(' ', before.length - BEFORE) + 1 : 0;
  return `${start ? '…' : ''}${before.slice(start)}${hit}${after.slice(0, AFTER)}${after.length > AFTER ? '…' : ''}`;
}

const dated = (day, today) => capitalize(relativeDay(day, today));

/** O mesmo nome aparece uma vez só. */
const oncePerTitle = (rows) => {
  const seen = new Set();
  return rows.filter(({ title }) => !seen.has(plain(title)) && seen.add(plain(title)));
};

/**
 * Falta fazer, do mais perto para o mais longe; sem data; hábitos; e o que já foi, do mais novo para o mais velho.
 * @param {any} account
 * @param {(text: string) => boolean} matches
 * @param {Context} context
 */
function dayRows({ tasks, habits, settings }, matches, { today, events = [] }) {
  const textOf = ({ title, tags = [], notes = '' }) => [title, ...tags, notes].join(' ');
  const own = tasks.filter((task) => !isListItem(task) && !isEventMirror(task) && matches(textOf(task)));
  const row = (item) => ({ kind: item.kind, id: item.id, title: item.title, icon: item.icon, day: item.day });
  const open = own
    .filter((task) => !task.done && task.dueDate)
    .map((task) => taskItem(task, today))
    .concat(
      events.filter((event) => event.day >= today && matches(event.title)).map((event) => eventItem(event, tasks)),
    )
    .filter((item) => !item.done)
    .sort((a, b) => a.day.localeCompare(b.day) || (a.hour ?? 24) - (b.hour ?? 24))
    .map((item) => ({ ...row(item), note: dayAndTime(item, today) }));
  const undated = undatedTasks({ tasks: own }, today).map((item) => ({ ...row(item), note: 'Sem data' }));
  const routine = settings.areas.habits
    ? habits
        .filter((habit) => habit.status !== 'archived' && matches(habit.name))
        .map(({ id, name, icon }) => ({ kind: 'habit', id, title: name, note: 'Hábito', icon }))
    : [];
  const done = own
    .filter((task) => task.done)
    .map((task) => ({ task, day: isoDay(task.doneAt || task.dueDate || '') }))
    .sort((a, b) => b.day.localeCompare(a.day))
    .map(({ task, day }) => ({
      ...row(taskItem(task, today)),
      note: day ? doneLabel(day, today) : 'Feito',
    }));
  const waiting = [...oncePerTitle(open), ...undated, ...routine];
  return oncePerTitle([...waiting, ...done]);
}

/** Do mais novo para o mais velho. Da conta fixa, que já tem os próximos meses lançados, entra só a próxima. */
function moneyRows({ finance, settings }, matches, { today }) {
  if (!settings.areas.finances) return [];
  const accountName = (id) => finance.accounts.find((account) => account.id === id)?.name || '';
  const nextOf = new Map();
  for (const tx of finance.tx) {
    const next = nextOf.get(tx.recId);
    if (tx.recId && !isPaid(tx) && tx.date >= today && (!next || tx.date < next.date)) nextOf.set(tx.recId, tx);
  }
  const isLater = (tx) => tx.recId && !isPaid(tx) && tx.date >= today && nextOf.get(tx.recId) !== tx;
  return finance.tx
    .filter((tx) => (tx.type === 'in' || tx.type === 'out') && !isLater(tx))
    .filter((tx) => matches(`${tx.desc || ''} ${tx.category || ''} ${accountName(tx.accountId)}`))
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((tx) => ({
      kind: 'money',
      id: isDatedMoney(finance, tx) ? tx.id : '',
      title: tx.desc || tx.category || 'Lançamento',
      note: dated(tx.date, today),
      cents: tx.cents,
      isIncome: tx.type === 'in',
    }));
}

const listRows = (lists, matches) =>
  lists.flatMap(({ id, name, items, done }) => [
    ...(matches(name) ? [{ kind: 'list', id, title: name, note: `${done} de ${items.length}` }] : []),
    ...items.filter((item) => matches(item.title)).map((item) => ({ kind: 'list', id, title: item.title, note: name })),
  ]);

const goalRows = (account, matches, { today }) =>
  plannedYears(account).flatMap((year) =>
    goalsOf(account, year, today)
      .filter((goal) => matches(goal.title))
      .map(({ title }) => ({ kind: 'goal', id: year, title, note: year })),
  );

const diaryRows = ({ diary = [] }, matches, { today }, query) =>
  diary
    .filter((entry) => matches(entry.text))
    .sort((a, b) => b.date.localeCompare(a.date))
    .map(({ date, text }) => ({ kind: 'diary', id: date, title: dated(date, today), note: excerpt(text, query) }));

const pageRows = (pages, matches) =>
  pages
    .filter(({ title, words }) => matches(`${title} ${words}`))
    .map(({ title, icon, href }) => ({ kind: 'page', id: href, title, note: '', icon, href }));

/**
 * @param {any} account
 * @param {string} query
 * @param {Context} context `lists` já com as que outras pessoas dividiram
 * @returns {{ title: string, rows: Found[] }[]} só os grupos que acharam algo
 */
export function findAll(account, query, context) {
  const words = wordsOf(query);
  if (words.join('').length < LEAST) return [];
  const matches = (text) => words.every((word) => plain(text).includes(word));
  const groups = [
    { title: 'No seu dia', rows: dayRows(account, matches, context) },
    { title: 'Dinheiro', rows: moneyRows(account, matches, context) },
    { title: 'Listas', rows: listRows(context.lists || listsOf(account), matches) },
    { title: 'Ano', rows: goalRows(account, matches, context) },
    { title: 'Diário', rows: diaryRows(account, matches, context, query) },
    { title: 'Páginas', rows: pageRows(context.pages || [], matches) },
  ];
  return /** @type {{ title: string, rows: Found[] }[]} */ (groups.filter(({ rows }) => rows.length));
}

/** Por onde começar: o que esta conta tem, e uma página que pouca gente acha sozinha. */
export const searchIdeas = (account, today) =>
  [
    listsOf(account)[0]?.name,
    upcomingBills(account, today, 1)[0]?.title,
    account.settings.areas.habits && account.habits.find((habit) => habit.status === 'active')?.name,
    'Tema escuro',
  ].filter(Boolean);
