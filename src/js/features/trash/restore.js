// @ts-check
// Tirar da lixeira: de volta para o lugar ou de vez. As funções alteram a conta recebida.
import { cyclePeriodKey } from '../cycle/period.js';
import { isTrashExpired, trashDaysRemaining, trashEntryDisplay } from './model.js';

// A conta volta antes do lançamento que está nela.
const FIRST = ['finance.accounts', 'finance.tx', 'finance.recurring'];
const orderOf = ({ collection }) => (FIRST.includes(collection) ? FIRST.indexOf(collection) : FIRST.length);
const KEYS = { cycle: cyclePeriodKey, diary: ({ date }) => date };
const HAS_CYCLE = ({ records }) => records.some(({ collection }) => ['cycle', 'cycleLog'].includes(collection));

const placeOf = (account, collection) =>
  collection.startsWith('finance.') ? account.finance[collection.slice('finance.'.length)] : account[collection];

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

/** @returns {boolean} falso quando já existe um igual na conta, e então nada muda */
export function restoreFromTrash(account, id) {
  const entry = (account.settings.prefs.trash || []).find((other) => other.id === id);
  if (!entry) return false;
  const isTaken = entry.records.some(({ collection, key }) => {
    const place = placeOf(account, collection);
    const keyOf = KEYS[collection] || ((value) => value.id);
    return Array.isArray(place) ? place.some((value) => keyOf(value) === key) : Object.hasOwn(place || {}, key);
  });
  if (isTaken) return false;
  for (const { collection, key, index, value } of [...entry.records].sort(
    (a, b) => orderOf(a) - orderOf(b) || a.index - b.index,
  )) {
    const place = placeOf(account, collection);
    if (Array.isArray(place)) place.splice(Math.min(index, place.length), 0, value);
    else place[key] = value;
  }
  without(account, id);
  return true;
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
