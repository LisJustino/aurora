// @ts-check
// Apagar é mandar para a lixeira: o registro sai da vista e fica guardado por 30 dias.
import { newId } from '../../utils/ids.js';
import { isTrashExpired, mapTrash } from './model.js';

const LABEL = 120;

const listIn = (account, collection) =>
  collection.startsWith('finance.') ? account.finance[collection.slice('finance.'.length)] : account[collection];

/** @typedef {{ collection: string, ids: string[], keyOf?: (value: any) => string }} Part `keyOf` é para o que não tem id */

/** O item guarda também qual é a lista dele: até ele voltar, ela pode sair ou mudar de nome em outro aparelho. */
function listOf({ settings }, { list: name }) {
  const list = name && settings.lists?.find((other) => other.name === name);
  return list ? { listId: list.id } : {};
}

/** Tira os registros da lista e os devolve como a lixeira guarda. @param {any} account @param {Part} part */
function takeOut(account, { collection, ids, keyOf = ({ id }) => id }) {
  if (!ids.length) return [];
  const list = listIn(account, collection);
  const records = list.flatMap((value, index) =>
    ids.includes(keyOf(value))
      ? [{ collection, key: keyOf(value), index, value: structuredClone(value), ...listOf(account, value) }]
      : [],
  );
  list.splice(0, list.length, ...list.filter((value) => !ids.includes(keyOf(value))));
  return records;
}

/**
 * Registros de tipos diferentes que saem juntos e voltam juntos. A lixeira mostra o tipo do primeiro.
 * @param {any} account
 * @param {{ label: string, parts: Part[], now: Date }} removal
 */
export function moveTogetherToTrash(account, { label, parts, now }) {
  const records = parts.flatMap((part) => takeOut(account, part));
  if (!records.length) return;
  const { prefs } = account.settings;
  const kept = (prefs.trash || []).filter((entry) => !isTrashExpired(entry, now.getTime()));
  // Apagado outra vez, fica só no item de agora.
  const isAgain = (old) => records.some(({ collection, key }) => collection === old.collection && key === old.key);
  prefs.trash = [
    ...mapTrash(kept, (record) => !isAgain(record) && record),
    { id: newId(), deletedAt: now.getTime(), label: label.slice(0, LABEL), records },
  ];
}

/**
 * Tira os registros da conta e guarda todos numa entrada só.
 * @param {any} account
 * @param {Part & { label: string, now: Date }} removal
 */
export const moveToTrash = (account, { label, now, ...part }) =>
  moveTogetherToTrash(account, { label, parts: [part], now });
