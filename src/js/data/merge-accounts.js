// @ts-check
// Junta duas versões da conta que saíram do mesmo ponto: a daqui e a que mudou em outro aparelho.
// Também serve para desfazer uma ação sem perder o que veio depois dela.
import { settleFinance } from '../features/finance/settle-finance.js';
import { settleLists } from '../features/planning/lists.js';
import { isInPlace } from '../features/trash/restore.js';

const isList = Array.isArray;
const isRecord = (value) => Boolean(value) && typeof value === 'object' && !isList(value);

export function isSame(first, second) {
  if (first === second) return true;
  if (isList(first) && isList(second))
    return first.length === second.length && first.every((item, index) => isSame(item, second[index]));
  if (!isRecord(first) || !isRecord(second)) return false;
  return [...new Set([...Object.keys(first), ...Object.keys(second)])].every((key) => isSame(first[key], second[key]));
}

const identityOf = (record) => record.id ?? record.key ?? record.date ?? record.start ?? record.name;

/** Os registros da lista pela identidade de cada um. Nulo quando não dá para saber quem é quem. */
function byIdentity(list) {
  if (!list.every(isRecord)) return null;
  const records = new Map(list.map((record) => [identityOf(record), record]));
  return records.has(undefined) || records.size !== list.length ? null : records;
}

function mergeRecordLists(base, mine, theirs) {
  const changedSinceBase = (key, record) => !base.has(key) || !isSame(base.get(key), record);
  const result = [];
  for (const [key, record] of theirs) {
    if (mine.has(key)) result.push(merge(base.get(key), mine.get(key), record));
    else if (changedSinceBase(key, record)) result.push(record);
  }
  for (const [key, record] of mine) if (!theirs.has(key) && changedSinceBase(key, record)) result.push(record);
  return result;
}

const ascending = (first, second) => (first < second ? -1 : Number(first > second));
const isSorted = (list) => list.every((item, index) => !index || list[index - 1] <= item);

function mergeValueLists(base, mine, theirs) {
  const kept = theirs.filter((item) => mine.includes(item) || !base.includes(item));
  const result = [...kept, ...mine.filter((item) => !base.includes(item) && !kept.includes(item))];
  return isSorted(mine) && isSorted(theirs) ? result.sort(ascending) : result;
}

function mergeLists(base, mine, theirs) {
  if (![base, mine, theirs].flat().some((item) => item && typeof item === 'object'))
    return mergeValueLists(base, mine, theirs);
  const [before, here, there] = [base, mine, theirs].map(byIdentity);
  return before && here && there ? mergeRecordLists(before, here, there) : mine;
}

function mergeRecords(base, mine, theirs) {
  const result = {};
  for (const key of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const value = merge(base[key], mine[key], theirs[key]);
    if (value !== undefined) result[key] = value;
  }
  return result;
}

function merge(base, mine, theirs) {
  if (isSame(mine, theirs) || isSame(base, theirs)) return mine;
  if (isSame(base, mine)) return theirs;
  if (isList(mine) && isList(theirs)) return mergeLists(isList(base) ? base : [], mine, theirs);
  if (isRecord(mine) && isRecord(theirs)) return mergeRecords(isRecord(base) ? base : {}, mine, theirs);
  // Registro inteiro apagado de um lado e mexido do outro: fica o que foi mexido.
  return mine === undefined && isRecord(theirs) ? theirs : mine;
}

const listed = (key) => (record) => record.id === key;
const TRASHED = {
  cycle: (key) => (record) => `${record.start}|${record.end || ''}` === key,
  diary: (key) => (record) => record.date === key,
};

const trashOf = (account) => account.settings?.prefs?.trash || [];

/** O que foi para a lixeira de um lado sai, mesmo mexido do outro. O que foi criado de novo depois de apagado fica. */
function withoutTrashed(account, versions) {
  const trashed = trashOf(account).flatMap(({ id, records }) => {
    const later = versions.filter((version) => trashOf(version).some((entry) => entry.id === id));
    return (records || []).filter((record) => !later.some((version) => isInPlace(version, record)));
  });
  if (!trashed.length) return account;
  const result = { ...account, finance: { ...account.finance } };
  for (const { collection, key } of trashed) {
    const [area, field] = collection.includes('.') ? [result.finance, collection.split('.')[1]] : [result, collection];
    const isTrashed = (TRASHED[collection] || listed)(key);
    if (isList(area[field])) area[field] = area[field].filter((record) => !isTrashed(record));
    else if (isRecord(area[field]))
      area[field] = Object.fromEntries(Object.entries(area[field]).filter(([name]) => name !== key));
  }
  return result;
}

/**
 * @param {any} base a versão de onde as duas partiram
 * @param {any} mine o que mudou aqui; no mesmo campo, é o que vale
 * @param {any} theirs o que mudou lá
 */
export function mergeAccounts(base, mine, theirs) {
  const merged = merge(base, mine, theirs);
  if (merged === mine || merged === theirs) return merged;
  const versions = [theirs, mine, base];
  return settleLists(settleFinance(withoutTrashed(merged, versions), versions), versions);
}
