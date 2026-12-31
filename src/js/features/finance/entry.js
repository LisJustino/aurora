// @ts-check
// Lançar e mudar um gasto, uma entrada ou uma transferência.
import { addMonths } from '../../utils/dates.js';
import { newId } from '../../utils/ids.js';
import { moveToTrash } from '../trash/move.js';
import { buildBulkRecords } from './bulk-entry.js';
import { isCreditAccount, isPaid } from './calculations.js';
import { matchCategoryRule } from './category-rules.js';
import { ENTRY_NAME_LENGTH } from './edit-entry.js';
import { openNextMonths } from './fixed-bills.js';
import { lastCategoryFor } from './month-plans.js';
import { keywordCategory } from './statement-read.js';

/**
 * @typedef {object} EntryDraft
 * @property {'out' | 'in' | 'tr'} type
 * @property {number} cents na compra parcelada, o total
 * @property {string} title
 * @property {string} accountId de onde sai, ou onde cai
 * @property {string} [toAccountId] só na transferência
 * @property {string} [category]
 * @property {string} date
 * @property {number} [times] em quantas vezes, no cartão
 * @property {boolean} [monthly] repete todo mês
 * @property {boolean} [isPending] ainda não foi pago, mesmo que o dia seja hoje ou já tenha passado
 */

const STARTING_CATEGORIES = {
  out: ['Moradia', 'Alimentação', 'Transporte', 'Saúde', 'Lazer', 'Compras', 'Outros'],
  in: ['Salário', 'Freela', 'Outros'],
};
const FALLBACK = 'Outros';

const accountOf = (finance, id) => finance.accounts.find((account) => account.id === id);
export const everydayAccounts = ({ accounts }) => accounts.filter((account) => !isCreditAccount(account));

/** @param {any} settings @param {'out' | 'in'} type @returns {string[]} */
export function categoryNames(settings, type) {
  const saved = (settings.cats?.[type] || [])
    .map((category) => (typeof category === 'string' ? category : category?.name))
    .filter(Boolean);
  return saved.length ? saved : STARTING_CATEGORIES[type];
}

/** As categorias para escolher, com a de agora junto mesmo que tenha saído da lista. */
export function categoryChoices(settings, type, current) {
  const names = categoryNames(settings, type);
  return current && !names.includes(current) ? [current, ...names] : names;
}

/** A regra que a pessoa criou, a última escolha para o mesmo nome ou o que o nome sugere. */
export function guessCategory({ finance, settings }, title, type) {
  const names = categoryNames(settings, type);
  const known = [
    matchCategoryRule(title, type, settings.prefs.financeCategoryRules)?.category,
    lastCategoryFor(finance.tx, title, type),
    keywordCategory(title, type, names),
  ].find((name) => name && names.includes(name.split(' > ')[0]));
  return known || names.find((name) => name === FALLBACK) || names[names.length - 1];
}

/** A conta usada por último para o mesmo tipo de lançamento. */
export function usualAccount(finance, type) {
  const allowed = type === 'out' ? finance.accounts : everydayAccounts(finance);
  const latest = finance.tx
    .filter((tx) => tx.type === type && allowed.some(({ id }) => id === tx.accountId))
    .reduce((last, tx) => ((tx.createdAt || 0) >= (last?.createdAt || 0) ? tx : last), null);
  return latest?.accountId || everydayAccounts(finance)[0]?.id || allowed[0]?.id || '';
}

/** @param {EntryDraft} draft @param {string} today @returns {{ field: string, text: string } | null} o que falta */
export function entryProblem({ type, cents, title, accountId, toAccountId, date, isPending }, today) {
  if (!(cents > 0)) return { field: 'amount', text: 'Falta o valor.' };
  if (type === 'tr') {
    if (!accountId || !toAccountId || accountId === toAccountId)
      return { field: 'amount', text: 'Escolha duas contas diferentes.' };
    // A transferência muda os saldos na hora. Só a parcela da fatura espera o dia dela.
    return date > today && !isPending ? { field: 'day', text: 'Escolha hoje ou um dia que já passou.' } : null;
  }
  if (!title.trim())
    return { field: 'title', text: type === 'out' ? 'Falta dizer o que foi.' : 'Falta dizer de onde veio.' };
  return accountId ? null : { field: 'amount', text: 'Falta escolher a conta.' };
}

const tidy = (title) => title.replace(/\s+/g, ' ').trim().slice(0, ENTRY_NAME_LENGTH);
const capitalize = (text) => text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1);

/**
 * @param {any} account
 * @param {EntryDraft} draft
 * @param {{ today: string, now: Date }} context
 */
export function addEntry({ finance }, draft, { today, now }) {
  const { type, cents, accountId, toAccountId, date, times = 1, monthly = false } = draft;
  if (type === 'tr') {
    finance.tx.push({
      id: newId(),
      type,
      accountId,
      toAccountId,
      category: 'Transferência',
      desc: tidy(draft.title),
      cents,
      date,
      paid: true,
      createdAt: now.getTime(),
    });
    return;
  }
  const row = {
    name: capitalize(tidy(draft.title)),
    kind: type,
    repeat: monthly ? 'fixed' : times > 1 ? 'parcel' : 'single',
    amountCents: cents,
    amountMode: 'total',
    date,
    currentInstallment: 1,
    totalInstallments: times,
    paidFlag: draft.isPending ? 'pending' : '',
  };
  const { transactions, recurring } = buildBulkRecords(row, {
    newId,
    addMonths,
    account: accountOf(finance, accountId),
    isCredit: isCreditAccount,
    today,
    category: draft.category || FALLBACK,
    now: now.getTime(),
  });
  finance.tx.push(...transactions);
  if (!recurring) return;
  finance.recurring = [...(finance.recurring || []), recurring];
  openNextMonths(finance, { today, now });
}

/** @param {any} account @param {string} id @param {EntryDraft} draft @param {{ today: string }} context */
export function updateEntry({ finance }, id, draft, { today, now = new Date() }) {
  const tx = finance.tx.find((entry) => entry.id === id);
  if (!tx) return;
  // Lançamento avulso que passa a repetir todo mês vira a série, a partir da data dele.
  if (draft.monthly && draft.type !== 'tr' && !tx.groupId && !tx.recId) {
    finance.tx.splice(finance.tx.indexOf(tx), 1);
    addEntry({ finance }, { ...draft, times: 1, monthly: true, isPending: tx.paid === false }, { today, now });
    return;
  }
  const onCard = isCreditAccount(accountOf(finance, draft.accountId));
  Object.assign(tx, {
    cents: draft.cents,
    date: draft.date,
    accountId: draft.accountId,
    desc: tidy(draft.title),
    ...(draft.type === 'tr' ? { toAccountId: draft.toAccountId } : { category: draft.category }),
  });
  if (draft.type === 'tr') return;
  if (onCard) {
    tx.paid = true;
    delete tx.settledDate;
  } else if (draft.date > today) {
    tx.paid = false;
    delete tx.settledDate;
  } else if (isPaid(tx)) tx.settledDate = draft.date;
}

/** Muda só a categoria. Transferência não tem. @param {any} account @param {string} id @param {string} category */
export function setEntryCategory({ finance }, id, category) {
  const tx = finance.tx.find((entry) => entry.id === id);
  if (tx && tx.type !== 'tr' && category) tx.category = category;
}

/** Parcela seguinte à parcela aberta, da mesma compra. */
export const nextInstallments = (finance, tx) =>
  tx.groupId && !tx.recId
    ? finance.tx.filter((other) => other.groupId === tx.groupId && other.date > tx.date).length
    : 0;

/** @param {any} account @param {string} id @param {{ now: Date, withNext?: boolean }} options */
export function removeEntries(account, id, { now, withNext = false }) {
  const { finance } = account;
  const tx = finance.tx.find((entry) => entry.id === id);
  if (!tx) return;
  const ids = withNext
    ? finance.tx.filter((other) => other.groupId === tx.groupId && other.date >= tx.date).map((other) => other.id)
    : [id];
  moveToTrash(account, {
    label: `Lançamento: ${tx.desc || tx.category || 'Finanças'}`,
    collection: 'finance.tx',
    ids,
    now,
  });
}

/** "Tênis (3/10)" vira { title: 'Tênis', number: 3, total: 10 }. */
export function splitInstallment(desc) {
  const [, title, number, total] = /^(.*?)\s*\((\d+)\/(\d+)\)$/.exec(desc || '') || [];
  return total ? { title, number: Number(number), total: Number(total) } : { title: desc || '', number: 0, total: 0 };
}

/**
 * @param {any} finance
 * @param {{ type?: string, accountId?: string, category?: string, today: string }} filter
 */
export const listEntries = (finance, { type = '', accountId = '', category = '', today }) =>
  finance.tx
    .filter(
      (tx) =>
        (!type || tx.type === type) &&
        (!accountId || tx.accountId === accountId || tx.toAccountId === accountId) &&
        (!category || tx.category === category || tx.category?.startsWith(`${category} > `)) &&
        tx.date <= today,
    )
    .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
