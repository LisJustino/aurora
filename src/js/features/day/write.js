// @ts-check
// Lê o que foi escrito na barra de Hoje e guarda como tarefa, conta ou entrada.
// A prévia e o que é salvo usam esta mesma leitura.
import { addDays, dk, isDay } from '../../utils/dates.js';
import { newId } from '../../utils/ids.js';
import { amountWordsToDigits } from '../finance/amount-words.js';
import { isCreditAccount } from '../finance/calculations.js';
import { addEntry, guessCategory } from '../finance/entry.js';
import { keywordCategory } from '../finance/statement-read.js';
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
 * @property {number} [times] em quantas vezes, na compra parcelada. `cents` é o total
 * @property {boolean} [monthly] conta ou entrada que volta todo mês
 * @property {boolean} important tarefa ou conta a pagar
 * @property {string} [repeat]
 * @property {any} [repeatRule]
 */

// Com R$, "reais" ou centavos é sempre dinheiro. O número solto depende do resto da frase: veja `readBareMoney`.
const MONEY =
  /(?:^|\s)(?:r\$\s*(\d[\d.]*)(?:,(\d{1,2}))?|(\d[\d.]*)(?:,(\d{1,2}))?\s*reais|(\d[\d.]*),(\d{2}))(?=[\s.!]|$)/i;
const BARE = '\\d{1,3}(?:\\.\\d{3})+|\\d{1,6}';
const BARE_END = new RegExp(`^(.*\\S)\\s+(${BARE})[\\s.!]*$`);
// "gastei 50 no mercado" é dinheiro; "paguei 2 contas", não.
const SPENT = new RegExp(
  `^(?:gastei|paguei|recebi)\\s+(${BARE})(?=\\s+(?:n[oa]s?|em|com|d[eoa]s?|pr[oa]|para)\\s|\\s*$)`,
  'i',
);
const PAYING = /^(?:pagar|paguei|gastei|gasto|conta de|luz|g[áa]s|fatura|boleto|presta[çc][ãa]o|parcela)(?=\s|$)/i;
const PLACES = ['Moradia', 'Alimentação', 'Transporte', 'Saúde', 'Lazer', 'Compras', 'Educação', 'Cuidados pessoais'];
// Até 23 o número pode ser a hora ("cinema 20"). Nestas categorias, quase sempre é o preço.
const EVERYDAY_PLACES = new Set(['Alimentação', 'Transporte']);
// "Ônibus 107" é a linha.
const NUMBERED = /^(?:[ôo]nibus|metr[ôo]|trem)(?=\s|$)/i;
const LAST_HOUR = 23;
const isYear = (digits) => /^20[23]\d$/.test(digits);
const TIMES =
  /(?:^|\s)(?:parcelad[oa]\s+)?(em\s+)?(\d{1,2})\s*(?:x|vezes)(?:\s+de\s+(r\$\s*)?(\d[\d.]*)(?:,(\d{1,2}))?(\s*reais)?)?(?:\s+sem\s+juros)?(?=[\s.!]|$)/i;
const MOST_TIMES = 48;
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

const toCents = (whole, cents = '') => Number(whole.replace(/\./g, '')) * 100 + Number(cents.padEnd(2, '0'));

/** O número solto é dinheiro quando a frase começa por um pagamento, uma entrada ou um lugar conhecido. */
function soundsLikeMoney(title, value) {
  if (NUMBERED.test(title)) return false;
  const place = keywordCategory(title.split(/\s+/)[0], 'out', PLACES);
  if (value <= LAST_HOUR) return EVERYDAY_PLACES.has(place);
  return Boolean(place) || PAYING.test(title) || INCOME.test(title);
}

/** "uber 23", "aluguel 1450", "gastei 50 no mercado". @param {string} text @param {boolean} isSure já se sabe que é compra */
function readBareMoney(text, isSure) {
  const spent = SPENT.exec(text);
  if (spent) return { text: text.replace(spent[1], ' '), cents: toCents(spent[1]) };
  const past = take(text, PAST);
  const body = readTime(past ? past.rest : text).text;
  const [, title, digits] = BARE_END.exec(body) || [];
  if (!digits || isYear(digits) || !(isSure || soundsLikeMoney(title.trim(), toCents(digits) / 100)))
    return { text, cents: 0 };
  const at = text.lastIndexOf(digits);
  return { text: `${text.slice(0, at)} ${text.slice(at + digits.length)}`, cents: toCents(digits) };
}

/** "tênis 300 em 3x" e "tênis em 3x de 100". Sem dinheiro na frase, "alongar 3x" continua sendo o nome. */
function readInstallments(text) {
  const found = take(text, TIMES);
  const times = Number(found?.match[2]);
  if (!found || times < 2 || times > MOST_TIMES) return null;
  const [, isSplit, , sign, each, cents, word] = found.match;
  if (each) {
    const isMoney = isSplit || sign || cents || word || soundsLikeMoney(found.rest.trim(), Number(each));
    return isMoney ? { text: found.rest, cents: toCents(each, cents) * times, times } : null;
  }
  const money = readMoney(found.rest);
  const total = money.cents ? money : readBareMoney(found.rest, Boolean(isSplit));
  return total.cents ? { ...total, times } : null;
}

/** @returns {{ text: string, cents: number, times?: number }} */
function readAmount(text, repeated) {
  const split = repeated ? null : readInstallments(text);
  if (split) return split;
  const money = readMoney(text);
  // Só o que volta todo mês vira conta fixa. "Mercado 50 toda sexta" segue como tarefa que se repete.
  return money.cents || (repeated && !isMonthly(repeated)) ? money : readBareMoney(text, false);
}

const isMonthly = (repeated) => repeated?.repeat === 'month' && !repeated.repeatRule;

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
  const money = finances ? readAmount(text, repeated) : { text, cents: 0 };
  const past = money.cents && !dated.recognized && !repeated ? take(money.text, PAST) : null;
  const timed = readTime(past ? past.rest : money.text);
  const time = dated.time || repeated?.time || timed.time;
  const part = time || money.cents ? null : take(timed.text, MOMENT);
  const title = capitalize(tidy(part ? part.rest : timed.text));
  if (!title) return null;
  const pastDay = past && addDays(today, past.match[1].toLowerCase() === 'ontem' ? -1 : -2);

  const kind = !money.cents ? 'task' : INCOME.test(title) ? 'income' : 'bill';

  return {
    kind,
    title,
    day: pastDay ? pastDay : dated.recognized && isDay(dated.date) ? dated.date : repeated?.date || day,
    time,
    moment: part ? MOMENTS[part.match[1].toLowerCase()] : '',
    cents: money.cents,
    ...(pastDay ? { happened: true } : {}),
    ...(money.times ? { times: money.times } : {}),
    ...(money.cents && isMonthly(repeated) ? { monthly: true } : {}),
    important: Boolean(mark) && kind !== 'income' && !pastDay,
    ...(repeated && !money.cents ? { repeat: repeated.repeat } : {}),
    ...(repeated?.repeatRule && !money.cents ? { repeatRule: repeated.repeatRule } : {}),
  };
}

const everydayAccount = (finance) => finance.accounts.find((account) => !isCreditAccount(account));

/**
 * O cartão que recebe a compra parcelada: o usado por último. Sem cartão, ela vira contas a pagar.
 * @param {any} finance @param {DayEntry} entry
 */
export function cardFor(finance, entry) {
  if (!entry.times || entry.kind === 'income') return undefined;
  const cards = finance.accounts.filter(isCreditAccount);
  const lastUse = ({ id }) =>
    Math.max(0, ...finance.tx.filter((tx) => tx.accountId === id).map((tx) => tx.createdAt || 0));
  return cards.sort((a, b) => lastUse(b) - lastUse(a))[0];
}

/** Dinheiro escrito por quem ainda não disse onde ele fica. @param {any} account @param {DayEntry} entry */
export const needsAccount = ({ finance }, entry) =>
  entry.cents > 0 && !everydayAccount(finance) && !cardFor(finance, entry);

/** Todas as parcelas, ou a conta fixa com os meses já lançados. */
function markImportant(finance, { recId, groupId }) {
  const isSame = (tx) => (recId ? tx.recId === recId : groupId && tx.groupId === groupId);
  for (const record of [...finance.tx.filter(isSame), ...(finance.recurring || []).filter(({ id }) => id === recId)])
    record.important = true;
}

/** Guarda a entrada na conta e devolve o id criado. Sem conta em Finanças, dinheiro vira tarefa: veja `needsAccount`. */
export function addDayEntry(account, entry, now) {
  const { finance, tasks } = account;
  const id = newId();
  const createdAt = now.getTime();
  const bank = entry.cents ? cardFor(finance, entry) || everydayAccount(finance) : null;
  if (bank) {
    const type = entry.kind === 'income' ? 'in' : 'out';
    if (entry.times || entry.monthly) {
      const { cents, title, day: date, times, monthly, happened } = entry;
      const category = guessCategory(account, title, type);
      const draft = { type, cents, title, accountId: bank.id, category, date, times, monthly, isPending: !happened };
      addEntry(account, /** @type {import('../finance/entry.js').EntryDraft} */ (draft), { today: dk(now), now });
      const added = finance.tx.at(-1);
      if (entry.important) markImportant(finance, added);
      return added.id;
    }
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
      ...(entry.important ? { important: true } : {}),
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
