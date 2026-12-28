// @ts-check
// A transferência sai e volta junto com a conta que está numa das pontas. A conta da outra ponta continua com o mesmo
// saldo: a diferença entra no saldo inicial, como quando a pessoa corrige o saldo à mão.
import { isPaid, signedAmount } from './calculations.js';

/** @typedef {{ id: string, initialCents: number }} Account */

/** As contas que um lançamento, uma conta fixa, um objetivo ou um cartão usa. */
export const accountIdsOf = ({ accountId, toAccountId, linkedAccountId }) =>
  [accountId, toAccountId, linkedAccountId].filter(Boolean);

/** Quanto os lançamentos já pagos somam no saldo desta conta. */
const partOf = ({ id }, transactions) =>
  transactions
    .filter((tx) => isPaid(tx) && accountIdsOf(tx).includes(id))
    .reduce((sum, tx) => sum + signedAmount(tx, id), 0);

/** @param {Account[]} accounts as contas que ficam @param {any[]} leaving o que sai da conta de todo mundo */
export function keepBalancesWithout(accounts, leaving) {
  for (const account of accounts) account.initialCents += partOf(account, leaving);
}

/** @param {Account[]} accounts as contas que já estavam @param {any[]} returning o que volta */
export function keepBalancesWith(accounts, returning) {
  for (const account of accounts) account.initialCents -= partOf(account, returning);
}
