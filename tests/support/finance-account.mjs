// Uma conta pessoal, uma da empresa e um cartão, sem nenhum lançamento, num dia fixo.
import { accountBalance } from '../../src/js/features/finance/calculations.js';
import { addEntry } from '../../src/js/features/finance/entry.js';

export const today = '2026-12-23';
export const context = { today, now: new Date('2026-12-23T12:00:00') };

export const openAccount = () => ({
  settings: { prefs: {}, cats: { out: [], in: [] }, areas: { finances: true } },
  finance: {
    accounts: [
      { id: 'pf', name: 'Pessoal', type: 'checking', initialCents: 10000 },
      { id: 'pj', name: 'Empresa', type: 'checking', initialCents: 0, pj: true, mei: ['revenue', 'das'] },
      { id: 'card', name: 'Cartão', type: 'credit', initialCents: 0, limitCents: 100000, closingDay: 20, dueDay: 28 },
    ],
    tx: [],
    budgets: {},
    goals: [],
    recurring: [],
  },
});
export const launch = (account, draft) =>
  addEntry(
    account,
    { type: 'out', title: 'Algo', accountId: 'pf', category: 'Outros', date: today, ...draft },
    context,
  );
export const balancesOf = ({ finance }) =>
  Object.fromEntries(finance.accounts.map((account) => [account.id, accountBalance(account, finance.tx)]));
