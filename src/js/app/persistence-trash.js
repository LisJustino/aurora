import { $ } from '../utils/dom.js';
import { newId } from '../utils/ids.js';
import { isPlainObject } from '../core/data-integrity.js';
import { isTrashExpired } from '../features/trash/model.js';
import { cyclePeriodKey } from '../features/cycle/period.js';
import { applyWeightToWaterHabits } from '../features/habits/model.js';
import { estimateWaterGoal } from '../features/habits/water-goal.js';
import { isValidTrashEntry, S, showToast as toast, ui } from './state.js';
import { cloneSlice, saveSlicesWithRollback, snapshotSlices } from './persistence.js';

export function syncLatestCycleWeight() {
  const latest = Object.entries(S.cycleLog)
    .filter(([, log]) => Number.isFinite(log?.weightKg))
    .sort(([dayA], [dayB]) => dayB.localeCompare(dayA))[0];
  if (!latest) return false;
  const [, log] = latest;
  if (!estimateWaterGoal({ weightKg: log.weightKg, age: S.settings.profile.age })) return false;
  S.settings.profile.weightKg = log.weightKg;
  applyWeightToWaterHabits(S.habits, log.weightKg, S.settings.profile.age);
  return true;
}

// Lixeira: mover, restaurar e apagar registros
function trashSlice(collection) {
  if (collection === 'cycleLog') return 'cycleLog';
  return collection.startsWith('finance.') ? 'finance' : collection;
}
export function createTrashRecord(collection, key, index, value) {
  return { collection, key, index, value: JSON.parse(JSON.stringify(value)) };
}
export function moveRecordsToTrash(label, records, sourceSlices, removeRecords) {
  if (!records.length) return null;
  const slices = [...new Set([...sourceSlices, 'settings'])];
  if (slices.some((slice) => ui.persistBlocked.has(slice))) {
    toast('Não foi possível usar a lixeira porque os dados desta área estão bloqueados para gravação.', 'error');
    return null;
  }
  const snapshot = snapshotSlices(slices);
  const entry = {
    id: newId(),
    deletedAt: Date.now(),
    label: label.slice(0, 120),
    records: JSON.parse(JSON.stringify(records)),
  };
  S.settings.prefs.trash = [...S.settings.prefs.trash.filter((item) => !isTrashExpired(item)), entry];
  removeRecords();
  return saveSlicesWithRollback(slices, snapshot) ? entry : null;
}
export function moveFinanceTransactionsToTrash(transactions) {
  const removed = transactions.filter((transaction) => S.finance.tx.includes(transaction));
  if (!removed.length) return false;
  const records = removed.map((transaction) =>
    createTrashRecord('finance.tx', transaction.id, S.finance.tx.indexOf(transaction), transaction),
  );
  const first = removed[0];
  const label =
    removed.length > 1
      ? `Lançamentos financeiros (${removed.length})`
      : `Lançamento: ${first.desc || first.category || 'Finanças'}`;
  const entry = moveRecordsToTrash(label, records, ['finance'], () => {
    const ids = new Set(removed.map((transaction) => transaction.id));
    S.finance.tx = S.finance.tx.filter((transaction) => !ids.has(transaction.id));
    ui.dlg = null;
  });
  if (entry)
    toast(
      removed.length > 1 ? 'Lançamentos movidos para a lixeira.' : 'Lançamento movido para a lixeira.',
      'action',
      () => restoreTrashEntry(entry.id),
    );
  return Boolean(entry);
}
function trashCollection(draft, collection) {
  if (collection === 'cycleLog') return draft.cycleLog;
  if (collection === 'finance.budgets') return draft.finance.budgets;
  if (collection.startsWith('finance.')) return draft.finance[collection.slice('finance.'.length)];
  return draft[collection];
}
export function restoreTrashEntry(id) {
  const entry = S.settings.prefs.trash.find((item) => item.id === id);
  if (!entry) return false;
  if (isTrashExpired(entry)) {
    const snapshot = snapshotSlices(['settings']);
    S.settings.prefs.trash = S.settings.prefs.trash.filter((item) => item.id !== id);
    saveSlicesWithRollback(['settings'], snapshot);
    toast('O prazo de 30 dias terminou; o item foi removido da lixeira.', 'success');
    return false;
  }
  if (!isValidTrashEntry(entry)) {
    console.error('Aurora: o item da lixeira não passou pela validação antes da restauração.', id);
    toast('Este item não pode ser restaurado com segurança. Ele continua na lixeira.', 'error');
    return false;
  }
  const dataSlices = [...new Set(entry.records.map((record) => trashSlice(record.collection)))];
  const restoresCycleWeight = entry.records.some(
    (record) => record.collection === 'cycleLog' && Number.isFinite(record.value.weightKg),
  );
  const slices = [...new Set([...dataSlices, 'settings', ...(restoresCycleWeight ? ['habits'] : [])])];
  if (slices.some((slice) => ui.persistBlocked.has(slice))) {
    toast('Não é possível restaurar enquanto os dados de destino estiverem bloqueados para gravação.', 'error');
    return false;
  }
  const snapshot = snapshotSlices(slices);
  const drafts = Object.fromEntries(dataSlices.map((slice) => [slice, cloneSlice(slice)]));
  const records = [...entry.records].sort((a, b) => {
    const rank = (record) =>
      record.collection === 'finance.accounts'
        ? 0
        : record.collection === 'finance.tx'
          ? 1
          : record.collection === 'finance.recurring'
            ? 2
            : 3;
    return rank(a) - rank(b) || a.index - b.index;
  });
  for (const record of records) {
    const target = trashCollection(drafts, record.collection);
    if (Array.isArray(target)) {
      const alreadyExists =
        record.collection === 'cycle'
          ? target.some((item) => cyclePeriodKey(item) === record.key)
          : record.collection === 'diary'
            ? target.some((item) => item.date === record.key)
            : target.some((item) => item.id === record.key);
      if (alreadyExists) {
        toast('Um registro com o mesmo identificador já existe. O item continua na lixeira.', 'info');
        return false;
      }
      target.splice(Math.min(record.index, target.length), 0, record.value);
    } else if (isPlainObject(target)) {
      if (Object.hasOwn(target, record.key)) {
        toast('Já existe um registro com a mesma chave. O item continua na lixeira.', 'info');
        return false;
      }
      Object.defineProperty(target, record.key, {
        value: record.value,
        enumerable: true,
        writable: true,
        configurable: true,
      });
    } else {
      console.error('Aurora: destino inválido para restauração da lixeira.', record.collection);
      toast('Este item não pode ser restaurado com segurança. Ele continua na lixeira.', 'error');
      return false;
    }
  }
  const accounts = new Set(drafts.finance?.accounts.map((account) => account.id) || []);
  for (const record of entry.records) {
    if (record.collection === 'finance.tx') {
      const transaction = record.value;
      if (
        !accounts.has(transaction.accountId) ||
        (transaction.type === 'tr' && !accounts.has(transaction.toAccountId))
      ) {
        toast('Restaure primeiro a conta vinculada. O item continua na lixeira.', 'info');
        return false;
      }
    }
    if (record.collection === 'finance.recurring' && !accounts.has(record.value.accountId)) {
      toast('Restaure primeiro a conta vinculada. O item continua na lixeira.', 'info');
      return false;
    }
    if (record.collection === 'finance.goals' && record.value.linkedAccountId) {
      if (!accounts.has(record.value.linkedAccountId)) {
        toast('Restaure primeiro a conta vinculada. O objetivo continua na lixeira.', 'info');
        return false;
      }
      if (drafts.finance.goals.some((goal) => goal.linkedAccountId === record.value.linkedAccountId)) {
        toast('A conta já acompanha outro objetivo. Desvincule-a primeiro; o item continua na lixeira.', 'info');
        return false;
      }
    }
  }
  dataSlices.forEach((slice) => {
    S[slice] = drafts[slice];
  });
  S.settings.prefs.trash = S.settings.prefs.trash.filter((item) => item.id !== id);
  if (restoresCycleWeight) syncLatestCycleWeight();
  if (!saveSlicesWithRollback(slices, snapshot)) return false;
  toast(`${entry.label} restaurado.`, 'success');
  requestAnimationFrame(() => {
    const heading = $('#trash-title');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  });
  return true;
}
export function deleteTrashEntryPermanently(id) {
  const entry = S.settings.prefs.trash.find((item) => item.id === id);
  if (!entry) return false;
  if (ui.persistBlocked.has('settings')) {
    toast('Não é possível excluir da lixeira enquanto as preferências estiverem bloqueadas para gravação.', 'error');
    return false;
  }
  const snapshot = snapshotSlices(['settings']);
  S.settings.prefs.trash = S.settings.prefs.trash.filter((item) => item.id !== id);
  if (!saveSlicesWithRollback(['settings'], snapshot, true, 'a exclusão definitiva da lixeira')) return false;
  toast('Item excluído permanentemente.', 'info');
  requestAnimationFrame(() => {
    const heading = $('#trash-title');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  });
  return true;
}
export function emptyTrashEntries(ids = null) {
  if (ui.persistBlocked.has('settings')) {
    toast('Não é possível esvaziar a lixeira enquanto as preferências estiverem bloqueadas para gravação.', 'error');
    return 0;
  }
  const current = S.settings.prefs.trash;
  if (!current.length) return 0;
  const targetIds = Array.isArray(ids) ? new Set(ids) : null;
  const remaining = targetIds ? current.filter((entry) => !targetIds.has(entry.id)) : [];
  const removedCount = current.length - remaining.length;
  if (!removedCount) return 0;
  const snapshot = snapshotSlices(['settings']);
  S.settings.prefs.trash = remaining;
  if (!remaining.length) {
    ui.trashFilter = 'all';
    ui.trashQuery = '';
  }
  if (!saveSlicesWithRollback(['settings'], snapshot, true, 'a limpeza da lixeira')) return 0;
  toast(
    targetIds && remaining.length
      ? `${removedCount} ${removedCount === 1 ? 'item excluído' : 'itens excluídos'} permanentemente.`
      : 'Lixeira esvaziada.',
    'info',
  );
  requestAnimationFrame(() => {
    const heading = $('#trash-title');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  });
  return removedCount;
}
export function restoreTrashEntries(ids) {
  const idSet = new Set(Array.isArray(ids) ? ids : []);
  if (!idSet.size) return { restored: 0, skipped: 0 };
  const candidates = S.settings.prefs.trash
    .filter((entry) => idSet.has(entry.id) && !isTrashExpired(entry) && isValidTrashEntry(entry))
    .sort((a, b) => {
      const rank = (entry) =>
        entry.records.some((record) => record.collection === 'finance.accounts')
          ? 0
          : entry.records.some((record) => record.collection.startsWith('finance.'))
            ? 1
            : 2;
      return rank(a) - rank(b) || a.deletedAt - b.deletedAt;
    });
  if (!candidates.length) return { restored: 0, skipped: 0 };

  const allDataSlices = [
    ...new Set(candidates.flatMap((entry) => entry.records.map((record) => trashSlice(record.collection)))),
  ];
  const restoresAnyCycleWeight = candidates.some((entry) =>
    entry.records.some((record) => record.collection === 'cycleLog' && Number.isFinite(record.value.weightKg)),
  );
  const slices = [...new Set([...allDataSlices, 'settings', ...(restoresAnyCycleWeight ? ['habits'] : [])])];
  if (slices.some((slice) => ui.persistBlocked.has(slice))) {
    toast('Não é possível restaurar enquanto os dados de destino estiverem bloqueados para gravação.', 'error');
    return { restored: 0, skipped: candidates.length };
  }

  const snapshot = snapshotSlices(slices);
  const drafts = Object.fromEntries(allDataSlices.map((slice) => [slice, cloneSlice(slice)]));
  const restoredIds = new Set();
  let skipped = 0;

  for (const entry of candidates) {
    const entrySlices = [...new Set(entry.records.map((record) => trashSlice(record.collection)))];
    const entryDrafts = Object.fromEntries(
      entrySlices.map((slice) => [slice, JSON.parse(JSON.stringify(drafts[slice]))]),
    );
    const records = [...entry.records].sort((a, b) => {
      const rank = (record) =>
        record.collection === 'finance.accounts'
          ? 0
          : record.collection === 'finance.tx'
            ? 1
            : record.collection === 'finance.recurring'
              ? 2
              : 3;
      return rank(a) - rank(b) || a.index - b.index;
    });
    let ok = true;
    for (const record of records) {
      const target = trashCollection(entryDrafts, record.collection);
      if (Array.isArray(target)) {
        const alreadyExists =
          record.collection === 'cycle'
            ? target.some((item) => cyclePeriodKey(item) === record.key)
            : record.collection === 'diary'
              ? target.some((item) => item.date === record.key)
              : target.some((item) => item.id === record.key);
        if (alreadyExists) {
          ok = false;
          break;
        }
        target.splice(Math.min(record.index, target.length), 0, record.value);
      } else if (isPlainObject(target)) {
        if (Object.hasOwn(target, record.key)) {
          ok = false;
          break;
        }
        Object.defineProperty(target, record.key, {
          value: record.value,
          enumerable: true,
          writable: true,
          configurable: true,
        });
      } else {
        ok = false;
        break;
      }
    }
    if (ok && entryDrafts.finance) {
      const accounts = new Set(entryDrafts.finance.accounts.map((account) => account.id));
      for (const record of entry.records) {
        if (record.collection === 'finance.tx') {
          const tx = record.value;
          if (!accounts.has(tx.accountId) || (tx.type === 'tr' && !accounts.has(tx.toAccountId))) {
            ok = false;
            break;
          }
        }
        if (record.collection === 'finance.recurring' && !accounts.has(record.value.accountId)) {
          ok = false;
          break;
        }
        if (record.collection === 'finance.goals' && record.value.linkedAccountId) {
          if (
            !accounts.has(record.value.linkedAccountId) ||
            entryDrafts.finance.goals.filter((goal) => goal.linkedAccountId === record.value.linkedAccountId).length > 1
          ) {
            ok = false;
            break;
          }
        }
      }
    }
    if (ok) {
      entrySlices.forEach((slice) => {
        drafts[slice] = entryDrafts[slice];
      });
      restoredIds.add(entry.id);
    } else {
      skipped++;
    }
  }

  if (!restoredIds.size) {
    toast('Não foi possível restaurar os itens selecionados. Eles continuam na lixeira.', 'info');
    return { restored: 0, skipped };
  }

  allDataSlices.forEach((slice) => {
    S[slice] = drafts[slice];
  });
  S.settings.prefs.trash = S.settings.prefs.trash.filter((item) => !restoredIds.has(item.id));
  if (!S.settings.prefs.trash.length) {
    ui.trashFilter = 'all';
    ui.trashQuery = '';
  }
  if (restoresAnyCycleWeight) syncLatestCycleWeight();
  if (!saveSlicesWithRollback(slices, snapshot)) return { restored: 0, skipped: candidates.length };

  const count = restoredIds.size;
  toast(
    skipped
      ? `${count} ${count === 1 ? 'item restaurado' : 'itens restaurados'}; ${skipped} ${skipped === 1 ? 'permaneceu' : 'permaneceram'} na lixeira.`
      : `${count} ${count === 1 ? 'item restaurado' : 'itens restaurados'}.`,
    'success',
  );
  requestAnimationFrame(() => {
    const heading = $('#trash-title');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  });
  return { restored: count, skipped };
}
export function purgeExpiredTrash() {
  const current = S.settings.prefs.trash;
  const remaining = current.filter((entry) => !isTrashExpired(entry));
  if (remaining.length === current.length || ui.persistBlocked.has('settings')) return;
  const snapshot = snapshotSlices(['settings']);
  S.settings.prefs.trash = remaining;
  saveSlicesWithRollback(['settings'], snapshot, false);
}
