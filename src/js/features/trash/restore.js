// @ts-check
// Tirar da lixeira: de volta para o lugar ou de vez. As funções alteram a conta recebida.
import { cyclePeriodKey } from '../cycle/period.js';
import { accountIdsOf, keepBalancesWith, keepBalancesWithout } from '../finance/kept-balance.js';
import { returnList } from '../planning/lists.js';
import { isTrashExpired, trashDaysRemaining, trashEntryDisplay } from './model.js';

// A conta volta antes do lançamento que está nela.
const ACCOUNTS = 'finance.accounts';
const ENTRIES = 'finance.tx';
const FIRST = [ACCOUNTS, ENTRIES, 'finance.recurring'];
const orderOf = ({ collection }) => (FIRST.includes(collection) ? FIRST.indexOf(collection) : FIRST.length);
const KEYS = { cycle: cyclePeriodKey, diary: ({ date }) => date };
const HAS_CYCLE = ({ records }) => records.some(({ collection }) => ['cycle', 'cycleLog'].includes(collection));

const placeOf = (account, collection) =>
  collection.startsWith('finance.') ? account.finance[collection.slice('finance.'.length)] : account[collection];

/** Já tem um igual valendo na conta? @param {any} account @param {{ collection: string, key: string }} record */
export function isInPlace(account, { collection, key }) {
  const place = placeOf(account, collection);
  const keyOf = KEYS[collection] || ((value) => value.id);
  return Array.isArray(place) ? place.some((value) => keyOf(value) === key) : Object.hasOwn(place || {}, key);
}

/** Do que saiu por último ao primeiro. @param {any} account @param {{ now: Date, hasCycle: boolean }} options */
export const trashItems = ({ settings }, { now, hasCycle }) =>
  (settings.prefs.trash || [])
    .filter((entry) => !isTrashExpired(entry, now.getTime()) && (hasCycle || !HAS_CYCLE(entry)))
    .sort((a, b) => b.deletedAt - a.deletedAt)
    .map((entry) => ({
      id: entry.id,
      title: trashEntryDisplay(entry).title,
      kind: trashEntryDisplay(entry).badgeLabel,
      collection: entry.records[0].collection,
      daysLeft: trashDaysRemaining(entry, now.getTime()),
    }));

const without = ({ settings: { prefs } }, id) => {
  prefs.trash = prefs.trash.filter((entry) => entry.id !== id);
};

const valuesOf = (records, collection) =>
  records.filter((record) => record.collection === collection).map(({ value }) => value);

/** As contas que estes registros usam e que não estão valendo. */
function awayAccounts({ finance }, values) {
  const ids = new Set(values.flatMap(accountIdsOf));
  for (const { id } of finance.accounts) ids.delete(id);
  return [...ids];
}
const entryWithAccount = ({ settings }, id) =>
  (settings.prefs.trash || []).find(({ records }) => valuesOf(records, ACCOUNTS).some((other) => other.id === id));

/** A conta que volta traz as transferências dela. As outras, inclusive as que estão na lixeira, seguem com o saldo. */
function keepOtherBalances({ finance, settings }, records) {
  if (!valuesOf(records, ACCOUNTS).length) return;
  const trashed = settings.prefs.trash.flatMap((entry) => valuesOf(entry.records, ACCOUNTS));
  keepBalancesWith([...finance.accounts, ...trashed], valuesOf(records, ENTRIES));
}

/** A outra ponta também foi apagada: a transferência espera por ela na lixeira, e o saldo daqui não muda. */
function waitForOtherEnd(account, records) {
  const { finance } = account;
  const waiting = valuesOf(records, ENTRIES).filter((tx) => awayAccounts(account, [tx]).length);
  if (!waiting.length) return;
  keepBalancesWithout(finance.accounts, waiting);
  finance.tx = finance.tx.filter((tx) => !waiting.includes(tx));
  for (const record of records.filter(({ value }) => waiting.includes(value)))
    entryWithAccount(account, awayAccounts(account, [record.value])[0])?.records.push(record);
}

function putBack(account, entry) {
  without(account, entry.id);
  const records = entry.records.filter((record) => !isInPlace(account, record));
  keepOtherBalances(account, records);
  for (const record of records.sort((a, b) => orderOf(a) - orderOf(b) || a.index - b.index)) {
    const { collection, key, index, value } = record;
    const place = placeOf(account, collection);
    if (Array.isArray(place)) place.splice(Math.min(index, place.length), 0, value);
    else place[key] = value;
    if (collection === 'tasks') returnList(account, record);
  }
  waitForOtherEnd(account, records);
}

/**
 * O lançamento não vale sem a conta dele. Se ela também está na lixeira, volta antes, com tudo que saiu com ela.
 * @param {any} account
 * @param {string} id
 * @returns {{ entries: any[], accounts: string[], problem: string }} o que volta, as contas que vêm junto e o que impede
 */
export function restorePlan(account, id) {
  const entry = (account.settings.prefs.trash || []).find((other) => other.id === id);
  if (!entry) return { entries: [], accounts: [], problem: 'Não está mais na lixeira' };
  // Uma conta não chama as outras: a transferência entre elas espera.
  const isAccount = valuesOf(entry.records, ACCOUNTS).length > 0;
  const away = isAccount
    ? []
    : awayAccounts(
        account,
        entry.records.map(({ value }) => value),
      );
  const before = [...new Set(away.map((other) => entryWithAccount(account, other)))];
  const isTaken = entry.records.some((record) => isInPlace(account, record));
  return {
    entries: [...before, entry],
    accounts: before.flatMap((other) => (other ? valuesOf(other.records, ACCOUNTS) : [])).map(({ name }) => name),
    problem: isTaken
      ? 'Já existe um igual na sua conta'
      : before.includes(undefined)
        ? 'A conta usada não existe mais'
        : '',
  };
}

/** @returns {boolean} falso quando algo impede, e então nada muda */
export function restoreFromTrash(account, id) {
  const { entries, problem } = restorePlan(account, id);
  if (problem) return false;
  for (const entry of entries) putBack(account, entry);
  return true;
}

/**
 * A conta que algo ainda usa volta inteira da lixeira. Acontece quando um aparelho a apaga e o outro lança nela.
 * @param {any} account
 * @returns {boolean} se alguma voltou
 */
export function returnUsedAccounts(account) {
  const { tx = [], recurring = [], goals = [] } = account.finance;
  const entries = new Set(
    awayAccounts(account, [...tx, ...recurring, ...goals]).map((id) => entryWithAccount(account, id)),
  );
  entries.delete(undefined);
  for (const entry of entries) putBack(account, entry);
  return entries.size > 0;
}

export const deleteForever = without;

export function emptyTrash({ settings: { prefs } }, hasCycle) {
  prefs.trash = (prefs.trash || []).filter((entry) => !hasCycle && HAS_CYCLE(entry));
}

/** Depois de 30 dias, sai sozinho. @returns {boolean} se algo saiu */
export function dropExpiredTrash({ settings: { prefs } }, now) {
  const kept = (prefs.trash || []).filter((entry) => !isTrashExpired(entry, now.getTime()));
  if (kept.length === (prefs.trash || []).length) return false;
  prefs.trash = kept;
  return true;
}
