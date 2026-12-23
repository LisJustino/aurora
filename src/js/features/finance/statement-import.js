// @ts-check
// O extrato do banco: lê o arquivo, separa o que é novo e guarda o que a pessoa escolheu.
import { newId } from '../../utils/ids.js';
import { isCreditAccount } from './calculations.js';
import { guessCategory } from './entry.js';
import { markStatementRepeats, parseStatement } from './statement.js';
import {
  cleanStatementName,
  decodeStatement,
  isCardPayment,
  isPaymentReceived,
  pickStatementAccount,
  statementOrigin,
  statementPlaceKey,
} from './statement-read.js';

export const MAX_FILE_BYTES = 2 * 1024 * 1024;

/**
 * @typedef {object} StatementRow
 * @property {string} id
 * @property {string} date
 * @property {string} title
 * @property {string} raw como veio do banco
 * @property {number} signedCents como veio no arquivo
 * @property {'in' | 'out'} type
 * @property {number} cents
 * @property {string} category
 * @property {string} cardId a fatura que este pagamento quita
 * @property {boolean} isRepeat já parece lançado
 * @property {boolean} isOn
 * @property {boolean} [isChosen] a pessoa escolheu a categoria
 *
 * @typedef {{ accountId: string, isInverted: boolean, isTruncated: boolean, rows: StatementRow[] }} Statement
 */

/**
 * Refaz o que depende da conta escolhida e do sinal dos valores.
 * @param {any} account
 * @param {Statement} statement
 */
export function sortStatement(account, statement) {
  const { finance } = account;
  const own = finance.accounts.find(({ id }) => id === statement.accountId);
  const onCard = isCreditAccount(own);
  const cards = onCard ? [] : finance.accounts.filter(isCreditAccount);
  for (const row of statement.rows) {
    const signed = statement.isInverted ? -row.signedCents : row.signedCents;
    row.type = signed > 0 ? 'in' : 'out';
    row.cents = Math.abs(signed);
    // Pagar a fatura não é gasto novo: as compras já contam no cartão.
    const isPayment = row.type === 'out' && cards.length > 0 && isCardPayment(row.raw);
    row.cardId = isPayment ? (cards.find(({ bank }) => bank && bank === own?.bank) || cards[0]).id : '';
    if (!row.isChosen) row.category = guessCategory(account, row.title, row.type);
  }
  const repeats = markStatementRepeats(
    statement.rows.map((row) => ({
      accountId: statement.accountId,
      date: row.date,
      cents: row.cents,
      type: row.cardId ? 'tr' : row.type,
      desc: row.title,
    })),
    finance.tx,
  );
  statement.rows.forEach((row, index) => {
    row.isRepeat = Boolean(repeats[index]);
    row.isOn = !row.isRepeat && !(onCard && row.type === 'in' && isPaymentReceived(row.raw));
  });
  return statement;
}

/** @param {any} account @param {ArrayBuffer} buffer @param {string} name @returns {Statement | null} nulo sem lançamentos */
export function readStatement(account, buffer, name) {
  const { accounts } = account.finance;
  const text = decodeStatement(buffer);
  const { transactions, truncated } = parseStatement(text, name);
  if (!transactions.length) return null;
  const chosen = pickStatementAccount(accounts, statementOrigin(text), isCreditAccount);
  return sortStatement(account, {
    accountId: chosen.id,
    // Fatura em CSV costuma trazer as compras como valores positivos.
    isInverted:
      isCreditAccount(chosen) && transactions.filter(({ cents }) => cents > 0).length > transactions.length / 2,
    isTruncated: Boolean(truncated),
    rows: transactions.map((row, index) => ({
      id: String(index),
      date: row.date,
      title: cleanStatementName(row.desc).slice(0, 80),
      raw: row.desc,
      signedCents: row.cents,
      type: 'out',
      cents: 0,
      category: '',
      cardId: '',
      isRepeat: false,
      isOn: true,
    })),
  });
}

/** A escolha vale para as outras linhas do mesmo lugar que a pessoa ainda não mudou. */
export function chooseCategory({ rows }, id, category) {
  const row = rows.find((other) => other.id === id);
  if (!row) return;
  const place = statementPlaceKey(row.title);
  for (const other of rows) {
    const isSame = place.length > 3 && statementPlaceKey(other.title) === place && other.type === row.type;
    if (other === row || (isSame && !other.isChosen)) other.category = category;
  }
  row.isChosen = true;
}

/** @param {any} account @param {Statement} statement @param {{ today: string, now: Date }} context */
export function importStatement({ finance }, { accountId, rows }, { today, now }) {
  const onCard = isCreditAccount(finance.accounts.find(({ id }) => id === accountId));
  rows
    .filter(({ isOn }) => isOn)
    .forEach((row, index) => {
      const paid = onCard || row.date <= today;
      finance.tx.push({
        id: newId(),
        type: row.cardId ? 'tr' : row.type,
        accountId,
        ...(row.cardId ? { toAccountId: row.cardId } : {}),
        category: row.cardId ? 'Transferência' : row.category,
        desc: row.cardId ? 'Pagamento da fatura' : row.title,
        cents: row.cents,
        date: row.date,
        paid,
        ...(paid && !onCard && !row.cardId ? { settledDate: row.date } : {}),
        createdAt: now.getTime() + index,
      });
    });
}
