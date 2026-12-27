// @ts-check
// O que a folha de uma conta ou entrada muda. Vale só para ela: a conta fixa e os outros meses continuam iguais.
import { moveToTrash } from '../trash/move.js';

export const ENTRY_NAME_LENGTH = 100;

/** Nome apagado por inteiro não vale. */
export function renameEntry(tx, name) {
  const next = String(name || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (next) tx.desc = next.slice(0, ENTRY_NAME_LENGTH);
}

/** @param {any} tx @param {number} cents valor que não se entende, ou zero, não vale */
export function setEntryAmount(tx, cents) {
  if (Number.isSafeInteger(cents) && cents > 0) tx.cents = cents;
}

/**
 * Conta importante aparece antes na lista do dia. Na conta fixa, vale também para os próximos meses.
 * @param {any} account @param {any} tx @param {boolean} isImportant
 */
export function setEntryImportant({ finance }, tx, isImportant) {
  const fixed = tx.recId ? (finance.recurring || []).filter(({ id }) => id === tx.recId) : [];
  const next = tx.recId ? finance.tx.filter(({ recId, date }) => recId === tx.recId && date > tx.date) : [];
  for (const record of [tx, ...next, ...fixed]) {
    if (isImportant) record.important = true;
    else delete record.important;
  }
}

/** O mês da conta fixa já foi lançado, então ela não volta sozinha. */
export function removeEntry(account, tx, now) {
  moveToTrash(account, {
    label: `Lançamento: ${tx.desc || tx.category || 'Finanças'}`,
    collection: 'finance.tx',
    ids: [tx.id],
    now,
  });
}
