// Apagar e restaurar contas e lançamentos: nenhum saldo muda à toa, e nada volta sem a conta dele.
import assert from 'node:assert/strict';
import test from 'node:test';
import { payInvoice } from '../src/js/features/finance/card.js';
import { removeEntries } from '../src/js/features/finance/entry.js';
import { accountIdsOf } from '../src/js/features/finance/kept-balance.js';
import { removeAccount } from '../src/js/features/finance/wallet.js';
import { deleteForever, restoreFromTrash, restorePlan, trashItems } from '../src/js/features/trash/restore.js';
import { balancesOf, context, launch, openAccount } from './support/finance-account.mjs';

const trashOf = ({ settings }) => settings.prefs.trash;
const remove = (account, ...ids) => ids.forEach((id) => removeAccount(account, id, context.now));

/** Salário na empresa, parte dele transferida, e uma fatura paga. */
function busyAccount() {
  const account = openAccount();
  launch(account, { type: 'in', title: 'salário', accountId: 'pj', cents: 600000 });
  launch(account, { type: 'tr', title: '', accountId: 'pj', toAccountId: 'pf', cents: 200000 });
  launch(account, { accountId: 'card', cents: 30000 });
  payInvoice(account, { cardId: 'card', fromId: 'pf', cents: 30000 }, context);
  return account;
}
const BALANCES = { pf: 180000, pj: 400000, card: 0 };

/** O que está valendo tem o saldo de sempre, e nenhum lançamento ficou sem conta. */
function checkBalances(account, when) {
  const balances = balancesOf(account);
  for (const id of account.finance.tx.flatMap(accountIdsOf)) assert.ok(id in balances, `${when}: sem a conta ${id}`);
  for (const [id, cents] of Object.entries(balances)) assert.equal(cents, BALANCES[id], `${when}: ${id}`);
}

test('apagar uma conta ou um cartão não muda o saldo das outras', () => {
  assert.deepEqual(balancesOf(busyAccount()), BALANCES);
  for (const ids of [
    ['pj', 'card'],
    ['pj', 'pf'],
    ['pf', 'card'],
  ]) {
    const account = busyAccount();
    for (const id of ids) {
      remove(account, id);
      checkBalances(account, `${ids}, sem ${id}`);
    }
    const items = trashItems(account, { now: context.now, hasCycle: true });
    assert.deepEqual(
      items.map(({ kind }) => kind),
      ['Conta', 'Conta'],
      'uma entrada para cada conta',
    );
  }
});

test('restaurar as contas devolve tudo, em qualquer ordem', () => {
  // As duas contas da transferência saem, e ela espera pela segunda.
  for (const [ids, order] of [
    [
      ['pj', 'card'],
      [0, 1],
    ],
    [
      ['pj', 'pf'],
      [0, 1],
    ],
    [
      ['pj', 'pf'],
      [1, 0],
    ],
    [
      ['pf', 'card'],
      [1, 0],
    ],
  ]) {
    const account = busyAccount();
    remove(account, ...ids);
    const entries = trashOf(account).map(({ id }) => id);
    for (const index of order) {
      assert.equal(restoreFromTrash(account, entries[index]), true);
      checkBalances(account, `${ids}, ${ids[index]} de volta`);
    }
    assert.deepEqual(balancesOf(account), BALANCES);
    assert.equal(account.finance.tx.length, busyAccount().finance.tx.length);
  }
});

test('o lançamento restaurado traz a conta dele, que também estava na lixeira', () => {
  const transfer = { type: 'tr', title: '', accountId: 'pj', toAccountId: 'pf', cents: 5000 };
  for (const [draft, gone, returning] of [
    [{ title: 'Feira', cents: 3000 }, ['pf'], ['Pessoal']],
    [transfer, ['pf'], ['Pessoal']],
    [transfer, ['pf', 'pj'], ['Empresa', 'Pessoal']],
  ]) {
    const account = openAccount();
    launch(account, { title: 'Luz', cents: 9000 });
    launch(account, { ...transfer, accountId: 'pf', toAccountId: 'pj', cents: 1000 });
    launch(account, draft);
    const before = balancesOf(account);
    removeEntries(account, account.finance.tx.at(-1).id, context);
    remove(account, ...gone);
    const [{ id }] = trashOf(account);
    assert.deepEqual(restorePlan(account, id).accounts.sort(), returning);
    assert.equal(restoreFromTrash(account, id), true);
    assert.deepEqual(balancesOf(account), before);
    assert.equal(account.finance.tx.length, 3);
    assert.deepEqual(trashOf(account), []);
  }
});

test('o lançamento de uma conta que não existe mais não volta, e nada muda', () => {
  const account = openAccount();
  launch(account, { title: 'Feira', cents: 3000 });
  removeEntries(account, account.finance.tx[0].id, context);
  remove(account, 'pf');
  const [entry, withAccount] = trashOf(account);
  deleteForever(account, withAccount.id);
  assert.equal(restorePlan(account, entry.id).problem, 'A conta usada não existe mais');
  assert.equal(restoreFromTrash(account, entry.id), false);
  assert.deepEqual([account.finance.tx, trashOf(account)], [[], [entry]]);
});
