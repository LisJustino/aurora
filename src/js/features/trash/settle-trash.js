// @ts-check
// Arruma a lixeira sem mexer no resto da conta.
import { mapTrash } from './model.js';
import { isInPlace } from './restore.js';

/** Muda cada registro da lixeira. Sem nada de volta, ele sai. @param {any} account @param {(record: any) => any} change */
export function withTrash(account, change) {
  const { prefs } = account.settings;
  return { ...account, settings: { ...account.settings, prefs: { ...prefs, trash: mapTrash(prefs.trash, change) } } };
}

/**
 * O banco guarda uma linha por registro, então cada um fica num lugar só: o que vale na conta não está na lixeira, e o
 * que saiu nos dois aparelhos está nela uma vez.
 * @param {any} account
 * @returns {any} a mesma conta, se a lixeira está vazia
 */
export function settleTrash(account) {
  if (!account.settings?.prefs?.trash?.length) return account;
  const kept = new Set();
  return withTrash(account, (record) => {
    const name = `${record.collection}|${record.key}`;
    if (kept.has(name) || isInPlace(account, record)) return null;
    kept.add(name);
    return record;
  });
}
