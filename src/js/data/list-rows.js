// @ts-check
// As listas no banco: ele aceita um nome por conta, contando as apagadas.

/** @typedef {{ id: string, legacy_id: string | null, deleted_at?: string | null }} ListRow `legacy_id` é o nome */

/**
 * O item que ficou diz o nome da lista, e ela parece valer. No banco continua apagada, até ser gravada de novo.
 * @param {ListRow} row
 * @param {Map<string, ListRow>} stored
 */
export const isDeletedInStore = ({ id, deleted_at: deletedAt }, stored) =>
  !deletedAt && Boolean(stored.get(id)?.deleted_at);

/** Cada nome fica com uma lista só. A apagada continua com o dela enquanto nenhuma outra o usa. */
function withOneOwner(changed, stored) {
  const rows = new Map(changed.map((row) => [row.id, row]));
  const held = [...stored.values()];
  const owners = new Map(held.map((row) => [row.legacy_id, row.id]));
  for (const row of changed) if (!row.deleted_at || !owners.has(row.legacy_id)) owners.set(row.legacy_id, row.id);
  for (const { id } of [...held, ...changed]) {
    const row = rows.get(id) || stored.get(id);
    if (row.legacy_id && owners.get(row.legacy_id) !== id) rows.set(id, { ...row, legacy_id: null });
  }
  return [...rows.values()];
}

/**
 * Quem vai usar um nome entra depois de ele ficar livre.
 * @param {ListRow[]} changed
 * @param {Map<string, ListRow>} stored
 * @returns {ListRow[]}
 */
export function inNameOrder(changed, stored) {
  const waiting = withOneOwner(changed, stored);
  const ordered = [];
  while (waiting.length) {
    const isFree = ({ id, legacy_id: name }) =>
      !name || !waiting.some((other) => other.id !== id && stored.get(other.id)?.legacy_id === name);
    const index = waiting.findIndex(isFree);
    const [row] = waiting.splice(Math.max(0, index), 1);
    // Duas listas trocando de nome entre si: uma fica sem o nome antigo até a próxima mudança.
    ordered.push(index < 0 ? { ...row, legacy_id: null } : row);
  }
  return ordered;
}
