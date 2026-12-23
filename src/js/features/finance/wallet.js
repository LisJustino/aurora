// @ts-check
// Contas, objetivos e contas fixas: o que existe, criar, mudar e apagar.
import { shiftMonth } from '../../utils/dates.js';
import { newId } from '../../utils/ids.js';
import { moveToTrash } from '../trash/move.js';
import { accountBalance, isCreditAccount, isPaid, linkedGoalProgressCents } from './calculations.js';
import { normalizePayCode, withMonthBalance } from './extras.js';
import { openNextMonths } from './fixed-bills.js';
import { MEI_CONTROLS } from './insights.js';
import { splitInstallment } from './entry.js';

export const NAME_LENGTH = { account: 40, goal: 50, fixed: 80 };

export const isSaved = ({ type }) => type === 'savings' || type === 'investment';
const byId = (list, id) => (list || []).find((record) => record.id === id);
const tidy = (name, length) => name.replace(/\s+/g, ' ').trim().slice(0, length);

/** As contas em grupos, cada uma com o saldo. */
export function accountGroups(finance) {
  const withBalance = finance.accounts
    .filter((account) => !isCreditAccount(account))
    .map((account) => ({ account, cents: accountBalance(account, finance.tx) }));
  const group = (test) => {
    const items = withBalance.filter(({ account }) => test(account));
    return { items, cents: items.reduce((sum, { cents }) => sum + cents, 0) };
  };
  return {
    everyday: group((account) => !account.pj && !isSaved(account)),
    saved: group((account) => !account.pj && isSaved(account)),
    business: group((account) => account.pj === true),
  };
}

/**
 * @typedef {object} AccountDraft
 * @property {string} name
 * @property {string} type
 * @property {number} cents quanto tem agora; no cartão, quanto já deve
 * @property {boolean} [business]
 * @property {boolean} [mei]
 * @property {number} [limitCents]
 * @property {number} [closingDay]
 * @property {number} [dueDay]
 * @property {string} [bank]
 * @property {string} [linkedAccountId] de onde sai o pagamento da fatura
 */

/**
 * Cria ou muda a conta. O saldo digitado é o de agora: a diferença entra no saldo inicial, sem mexer nos lançamentos.
 * @param {any} account
 * @param {string} id vazio cria
 * @param {AccountDraft} draft
 * @param {{ today: string }} context
 */
export function saveAccount({ finance }, id, draft, { today }) {
  const isCard = draft.type === 'credit';
  const record = byId(finance.accounts, id) || { id: newId(), initialCents: 0 };
  if (!id) finance.accounts.push(record);
  const now = isCard ? -Math.abs(draft.cents) : draft.cents;
  record.initialCents += now - accountBalance(record, finance.tx);
  Object.assign(record, {
    name: tidy(draft.name, NAME_LENGTH.account),
    type: draft.type,
    bank: draft.bank ?? record.bank ?? '',
    limitCents: isCard ? draft.limitCents || 0 : 0,
    closingDay: isCard ? draft.closingDay || 0 : 0,
    dueDay: isCard ? draft.dueDay || 0 : 0,
  });
  if (isCard && draft.linkedAccountId) record.linkedAccountId = draft.linkedAccountId;
  else delete record.linkedAccountId;
  if (draft.business || draft.mei) record.pj = true;
  else delete record.pj;
  if (draft.mei) record.mei ||= MEI_CONTROLS.map(([key]) => key);
  else delete record.mei;
  if (draft.type === 'investment') {
    const balances = withMonthBalance(record.balances, today.slice(0, 7), draft.cents);
    if (balances) record.balances = balances;
  } else delete record.balances;
}

/** @returns {string} por que a conta não pode sair agora, ou vazio */
export const accountInUse = ({ finance }, id) =>
  finance.goals.some((goal) => goal.linkedAccountId === id) ? 'Ela guarda um objetivo. Apague o objetivo antes.' : '';

export const entriesOf = ({ finance }, id) =>
  finance.tx.filter((tx) => tx.accountId === id || tx.toAccountId === id).length;

/** Conta, lançamentos e contas fixas dela vão juntos para a lixeira. */
export function removeAccount(account, id, now) {
  const { finance } = account;
  const label = `Conta e lançamentos: ${byId(finance.accounts, id)?.name || ''}`;
  const isOwn = (record) => record.accountId === id || record.toAccountId === id;
  const remove = (collection, records) =>
    moveToTrash(account, { label, collection, ids: records.map((record) => record.id), now });
  remove('finance.tx', finance.tx.filter(isOwn));
  remove('finance.recurring', (finance.recurring || []).filter(isOwn));
  remove('finance.accounts', [byId(finance.accounts, id)].filter(Boolean));
}

/** Os objetivos com quanto já tem em cada um. */
export const goalsWithProgress = (finance) =>
  finance.goals.map((goal) => {
    const cents = linkedGoalProgressCents(goal, finance.accounts, finance.tx);
    return { goal, cents, share: goal.targetCents ? Math.min(1, cents / goal.targetCents) : 0 };
  });

/** @param {any} account @param {string} id vazio cria @param {{ name: string, targetCents: number, savedCents: number, deadline: string }} draft */
export function saveGoal({ finance }, id, { name, targetCents, savedCents, deadline }) {
  const goal = byId(finance.goals, id) || { id: newId() };
  Object.assign(goal, { name: tidy(name, NAME_LENGTH.goal), targetCents, deadline });
  if (!goal.linkedAccountId) goal.savedCents = savedCents;
  if (!id) finance.goals.push(goal);
}

/** Negativo tira. Nunca fica abaixo de zero. */
export function addToGoal({ finance }, id, cents) {
  const goal = byId(finance.goals, id);
  if (goal) goal.savedCents = Math.max(0, (goal.savedCents || 0) + cents);
}

export const removeGoal = (account, id, now) =>
  moveToTrash(account, {
    label: `Objetivo: ${byId(account.finance.goals, id)?.name || ''}`,
    collection: 'finance.goals',
    ids: [id],
    now,
  });

/** O que se repete todo mês: contas fixas e parcelas que ainda não acabaram. */
export function monthlyItems(finance, today) {
  const month = today.slice(0, 7);
  const fixed = (finance.recurring || [])
    .filter(({ endYM }) => !endYM || endYM >= month)
    .map((item) => ({ ...item, note: item.paused ? 'Pausada' : '', kind: 'fixed' }));
  const installments = finance.tx
    .filter((tx) => tx.groupId && !tx.recId && tx.type !== 'in' && tx.date.startsWith(month))
    .map((tx) => {
      const { title, number, total } = splitInstallment(tx.desc);
      const note = total ? `Parcela ${number} de ${total}` : 'Parcelado';
      return { ...tx, desc: title, day: Number(tx.date.slice(8)), note, kind: 'installment' };
    });
  const items = [...fixed, ...installments].sort((a, b) => a.day - b.day);
  const of = (test) => {
    const list = items.filter(test);
    return { items: list, cents: list.filter(({ paused }) => !paused).reduce((sum, { cents }) => sum + cents, 0) };
  };
  return { income: of(({ type }) => type === 'in'), expenses: of(({ type }) => type !== 'in') };
}

const waitingMonths = (finance, id, today) =>
  finance.tx.filter((tx) => tx.recId === id && tx.date >= today && (!isPaid(tx) || tx.date > today));

/**
 * Muda a conta fixa e os meses que ainda não chegaram. O que já foi pago fica como estava.
 * @param {any} account
 * @param {string} id
 * @param {{ desc: string, cents: number, day: number, category: string, accountId: string, paused: boolean, payCode: string }} draft
 * @param {{ today: string, now: Date }} context
 */
export function saveFixed({ finance }, id, draft, { today, now }) {
  const fixed = byId(finance.recurring, id);
  if (!fixed) return;
  const waiting = waitingMonths(finance, id, today);
  const wasPaused = fixed.paused === true;
  const { payCode, ...values } = draft;
  Object.assign(fixed, values, { desc: tidy(draft.desc, NAME_LENGTH.fixed) });
  const code = normalizePayCode(payCode);
  if (code) fixed.payCode = code;
  else delete fixed.payCode;
  // O tempo parado não vira conta atrasada.
  const lastMonth = shiftMonth(today.slice(0, 7), -1);
  if (wasPaused && !draft.paused && (fixed.lastYM || '') < lastMonth) fixed.lastYM = lastMonth;
  if (!waiting.length) return void openNextMonths(finance, { today, now });
  // Os meses que ainda não chegaram são refeitos a partir do primeiro que faltava.
  const first = waiting.map(({ date }) => date.slice(0, 7)).sort()[0];
  finance.tx = finance.tx.filter((tx) => !waiting.includes(tx));
  fixed.lastYM = shiftMonth(first, -1);
  openNextMonths(finance, { today, now });
}

/** A conta fixa e os meses que ainda não chegaram saem. Os pagos ficam. */
export function removeFixed(account, id, { today, now }) {
  const { finance } = account;
  const label = `Conta fixa: ${byId(finance.recurring, id)?.desc || ''}`;
  const ids = waitingMonths(finance, id, today).map((tx) => tx.id);
  moveToTrash(account, { label, collection: 'finance.tx', ids, now });
  moveToTrash(account, { label, collection: 'finance.recurring', ids: [id], now });
}
