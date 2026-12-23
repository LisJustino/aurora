// @ts-check
// Apagar é mandar para a lixeira: o registro sai da vista e fica guardado por 30 dias.
import { newId } from '../../utils/ids.js';
import { isTrashExpired } from './model.js';

const LABEL = 120;

const listIn = (account, collection) =>
  collection.startsWith('finance.') ? account.finance[collection.slice('finance.'.length)] : account[collection];

/**
 * Tira os registros da conta e guarda todos numa entrada só.
 * @param {any} account
 * @param {{ label: string, collection: string, ids: string[], now: Date, keyOf?: (value: any) => string }} removal
 *   `keyOf` é para o registro que não tem id
 */
export function moveToTrash(account, { label, collection, ids, now, keyOf = ({ id }) => id }) {
  const list = listIn(account, collection);
  const records = list.flatMap((value, index) =>
    ids.includes(keyOf(value)) ? [{ collection, key: keyOf(value), index, value: structuredClone(value) }] : [],
  );
  if (!records.length) return;
  const { prefs } = account.settings;
  const kept = (prefs.trash || []).filter((entry) => !isTrashExpired(entry, now.getTime()));
  prefs.trash = [...kept, { id: newId(), deletedAt: now.getTime(), label: label.slice(0, LABEL), records }];
  list.splice(0, list.length, ...list.filter((value) => !ids.includes(keyOf(value))));
}
