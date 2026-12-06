import assert from 'node:assert/strict';
import { accountFormBalance } from '../src/js/features/finance/accounts.js';
import { accountBalance, cardInfo, invoiceDueDate, invoiceMonth } from '../src/js/features/finance/calculations.js';
import { pk, shiftMonth } from '../src/js/utils/dates.js';

const card = {
  id: 'card',
  type: 'credit',
  initialCents: accountFormBalance('credit', 50000),
  limitCents: 300000,
  closingDay: 20,
  dueDay: 27,
};
const tx = ['2026-12-04', '2027-01-04', '2027-02-04'].map((date, index) => ({
  id: `p${index}`,
  type: 'out',
  accountId: 'card',
  cents: 10000,
  date,
  paid: true,
  groupId: 'g',
}));
const info = cardInfo({ tx }, card, '2026-12-04', {
  shiftMonth,
  parseDate: pk,
  accountBalance: (account) => accountBalance(account, tx),
});

assert.equal(info.used, 80000, 'dívida inicial e todas as parcelas consomem o limite');
assert.equal(info.avail, 220000);
assert.equal(accountFormBalance('credit', card.initialCents), 50000);
assert.equal(accountFormBalance('checking', 1500), 1500);
assert.ok(Object.is(accountFormBalance('credit', 0), 0));

for (const days of [{ closingDay: 2, dueDay: 9 }, { closingDay: 0, dueDay: 2 }, { closingDay: 2, dueDay: 0 }]) {
  assert.equal(invoiceMonth(days, '2026-12-05', shiftMonth, pk), '2027-01', 'compra depois do corte vai à próxima fatura');
}
assert.equal(invoiceDueDate({ closingDay: 0, dueDay: 2 }, '2027-01', shiftMonth), '2027-01-02');
assert.equal(invoiceMonth({ closingDay: 0, dueDay: 2 }, '2026-12-02', shiftMonth, pk), '2026-12');
