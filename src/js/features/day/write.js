// @ts-check
// Lê o que foi escrito na barra de Hoje e guarda como tarefa, conta ou entrada.
// A prévia e o que é salvo usam esta mesma leitura.
import { addDays, isDay } from '../../utils/dates.js';
import { newId } from '../../utils/ids.js';
import { amountWordsToDigits } from '../finance/amount-words.js';
import { isCreditAccount } from '../finance/calculations.js';
import { guessCategory } from '../finance/entry.js';
import { saveAccount } from '../finance/wallet.js';
import { parseQuickDate } from '../planning/quick-date.js';
import { parseQuickRepeat } from '../planning/recurrence.js';

/**
 * @typedef {object} DayEntry
 * @property {'task' | 'bill' | 'income'} kind
 * @property {string} title
 * @property {string} day
 * @property {string} time `HH:MM`, ou vazio
 * @property {'' | 'manha' | 'tarde' | 'noite'} moment só tarefa tem, e só quando não há hora
 * @property {number} cents
 * @property {boolean} [happened] dinheiro que já saiu ou já caiu, como em "mercado 54,90 ontem"
 * @property {boolean} important só tarefa tem prioridade na conta
 * @property {string} [repeat]
 * @property {any} [repeatRule]
 */

// Número solto não é dinheiro: precisa de R$, "reais" ou centavos.
const MONEY =
  /(?:^|\s)(?:r\$\s*(\d[\d.]*)(?:,(\d{1,2}))?|(\d[\d.]*)(?:,(\d{1,2}))?\s*reais|(\d[\d.]*),(\d{2}))(?=[\s.!]|$)/i;
const TIME = /(?:^|\s)(?:às?\s+|as\s+|ao?\s+)?(\d{1,2})(?:h(\d{2})?|:(\d{2}))(?=[\s,.!]|$)/i;
const SPOKEN_TIME = /(\d{1,2})(?:h(\d{2})?|:(\d{2}))\s+da\s+(manhã|tarde|noite)(?=[\s,.!]|$)/i;
// "Café da manhã" é nome de coisa. "De manhã" e "à noite" são quando.
const MOMENT = /(?:^|\s)(?:à|a|de|pela)\s+(manhã|tarde|noite)(?=[\s,.!]|$)/i;
/** @type {Record<string, DayEntry['moment']>} */
const MOMENTS = { manhã: 'manha', tarde: 'tarde', noite: 'noite' };
// Só vale com dinheiro: "devolver o livro de ontem" é o nome da tarefa.
const PAST = /(?:^|\s)(?:de\s+)?(anteontem|ontem)(?:\s+(?:à|a|de|pela)\s+(?:manhã|tarde|noite))?(?=[\s,.!]|$)/i;
const IMPORTANT = /(?:^|\s)!+(?=\s|$)/;
const INCOME =
  /^(?:recebi|receber|entrou|sal[áa]rio|adiantamento|d[ée]cimo|freela|bolsa|comiss[ãa]o|aposentadoria|rendimento|pix de|reembolso|venda)(?=\s|$)/i;
const LOOSE_END = /(?:\s+(?:de|da|do|na|no|em|para|pra|até|às|à|a))?[\s,.]*$/i;

const tidy = (text) => text.replace(/\s+/g, ' ').trim().replace(LOOSE_END, '');
const capitalize = (text) => text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1);

function take(text, pattern) {
  const match = pattern.exec(text);
  return match ? { match, rest: `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}` } : null;
}

/** "8h da noite" vira "20h". */
const withClockTime = (text) =>
  text.replace(SPOKEN_TIME, (_match, hour, minute, otherMinute, part) => {
    const isAfternoon = part.toLowerCase() !== 'manhã' && Number(hour) < 12;
    return `${Number(hour) + (isAfternoon ? 12 : 0)}h${minute || otherMinute || ''}`;
  });

function readTime(text) {
  const found = take(text, TIME);
  if (!found) return { text, time: '' };
  const hour = Number(found.match[1]);
  const minute = Number(found.match[2] || found.match[3] || 0);
  if (hour > 23 || minute > 59) return { text, time: '' };
  return { text: found.rest, time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}` };
}

function readMoney(text) {
  const found = take(amountWordsToDigits(text), MONEY);
  if (!found) return { text, cents: 0 };
  const [, ...groups] = found.match;
  const at = groups.findIndex(Boolean);
  const cents = Number(groups[at].replace(/\./g, '')) * 100 + Number((groups[at + 1] || '').padEnd(2, '0'));
  return Number.isSafeInteger(cents) && cents > 0 ? { text: found.rest, cents } : { text, cents: 0 };
}

/**
 * @param {string} input
 * @param {{ today: string, day?: string, finances?: boolean }} options `day` vale quando a frase não diz o dia
 * @returns {DayEntry | null}
 */
export function readDayEntry(input, { today, day = today, finances = true }) {
  let text = String(input || '').trim();
  if (!text) return null;
  const mark = take(text, IMPORTANT);
  if (mark) text = mark.rest.trim();
  text = withClockTime(text);

  const repeated = parseQuickRepeat(text, day);
  if (repeated) text = repeated.title;
  const dated = parseQuickDate(text, today);
  if (dated.recognized) text = dated.title;
  const money = finances ? readMoney(text) : { text, cents: 0 };
  const past = money.cents && !dated.recognized && !repeated ? take(money.text, PAST) : null;
  const timed = readTime(past ? past.rest : money.text);
  const time = dated.time || repeated?.time || timed.time;
  const part = time || money.cents ? null : take(timed.text, MOMENT);
  const title = capitalize(tidy(part ? part.rest : timed.text));
  if (!title) return null;
  const pastDay = past && addDays(today, past.match[1].toLowerCase() === 'ontem' ? -1 : -2);

  return {
    kind: !money.cents ? 'task' : INCOME.test(title) ? 'income' : 'bill',
    title,
    day: pastDay ? pastDay : dated.recognized && isDay(dated.date) ? dated.date : repeated?.date || day,
    time,
    moment: part ? MOMENTS[part.match[1].toLowerCase()] : '',
    cents: money.cents,
    ...(pastDay ? { happened: true } : {}),
    important: Boolean(mark) && !money.cents,
    ...(repeated && !money.cents ? { repeat: repeated.repeat } : {}),
    ...(repeated?.repeatRule && !money.cents ? { repeatRule: repeated.repeatRule } : {}),
  };
}

const everydayAccount = (finance) => finance.accounts.find((account) => !isCreditAccount(account));

/** Dinheiro escrito por quem ainda não disse onde ele fica. @param {any} account @param {DayEntry} entry */
export const needsAccount = ({ finance }, entry) => entry.cents > 0 && !everydayAccount(finance);

/** Guarda a entrada na conta e devolve o id criado. Sem conta em Finanças, dinheiro vira tarefa: veja `needsAccount`. */
export function addDayEntry(account, entry, now) {
  const { finance, tasks } = account;
  const id = newId();
  const createdAt = now.getTime();
  const bank = entry.cents ? everydayAccount(finance) : null;
  if (bank) {
    const type = entry.kind === 'income' ? 'in' : 'out';
    finance.tx.push({
      id,
      type,
      accountId: bank.id,
      cents: entry.cents,
      date: entry.day,
      desc: entry.title,
      category: guessCategory(account, entry.title, type),
      paid: entry.happened === true,
      ...(entry.happened ? { settledDate: entry.day } : {}),
      createdAt,
    });
    return id;
  }
  tasks.push({
    id,
    title: entry.title,
    done: false,
    dueDate: entry.day || null,
    priority: entry.important ? 'high' : 'normal',
    createdAt,
    order: createdAt,
    focusSeconds: 0,
    ...(entry.time ? { time: entry.time } : {}),
    ...(entry.moment ? { moment: entry.moment } : {}),
    ...(entry.repeat ? { repeat: entry.repeat } : {}),
    ...(entry.repeatRule ? { repeatRule: entry.repeatRule } : {}),
  });
  return id;
}

/**
 * Cria a primeira conta e já guarda nela o que foi escrito. O saldo digitado é o de agora, então um gasto que já
 * aconteceu não sai dele outra vez.
 * @param {any} account
 * @param {DayEntry} entry
 * @param {import('../finance/wallet.js').AccountDraft} draft
 * @param {{ today: string, now: Date }} context
 * @returns {string} o id do que foi escrito
 */
export function addWithAccount(account, entry, draft, context) {
  saveAccount(account, '', draft, context);
  const { id: accountId } = account.finance.accounts.at(-1);
  const id = addDayEntry(account, entry, context.now);
  saveAccount(account, accountId, draft, context);
  return id;
}
