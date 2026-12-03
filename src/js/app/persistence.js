import { clearOfflinePending, readOfflinePending, writeOfflinePending } from '../data/offline-queue.js';
import { hasCurrentCycleDataConsent } from '../services/cycle-consent.js';
import { createBirthdayReferenceFromParts } from '../features/profile/birthday.js';
import { render } from './render.js';
import { toast } from './samples-backup.js';
import {
  accountSession,
  defaults,
  normalizeSlice,
  S,
  sameJsonValue,
  setS,
  SLICES,
  stamps,
  syncState,
  ui,
} from './state.js';

// Persistência (local e relacional)
export const Persist = {
  userId: '',
  store: null,
  inFlight: null,
  pendingSnapshot: null,
  offlineQueuedCount: 0,
  offlineQueuedSlices: new Set(),
  confirmedState: null,
  rawTables: null,
  replacing: false,
  async attach({ client, user, prefetchedAccountLoad = null }) {
    const { RelationalAccountStore } = await import('../data/relational-account-store.js');
    this.userId = user.id;
    this.store = new RelationalAccountStore(client, user.id, { prefetchedAccountLoad });
    this.confirmedState = null;
    this.offlineQueuedCount = 0;
    this.offlineQueuedSlices.clear();
    ui.persistError = '';
  },
  save(slice) {
    return this.saveMany([slice]);
  },
  saveMany(slices) {
    if (this.replacing || !this.store || slices.some((slice) => !SLICES.includes(slice))) return false;
    if (ui.persistBlocked.size || Object.keys(ui.integrityIssues).length) {
      slices.forEach((slice) => ui.persistFailed.add(slice));
      toast('Há dados que precisam de revisão antes de salvar. Nenhuma área foi enviada para a nuvem.', 'error');
      return false;
    }
    ui.persistError = '';
    const timestamp = Date.now();
    slices.forEach((slice) => {
      stamps[slice] = timestamp;
      ui.persistFailed.delete(slice);
      syncState.pending.add(slice);
      syncState.failed.delete(slice);
      syncState.conflicts.delete(slice);
    });
    this.pendingSnapshot = JSON.parse(JSON.stringify(S));
    if (navigator.onLine === false) {
      const wasEmpty = this.offlineQueuedCount === 0;
      this.offlineQueuedCount += 1;
      slices.forEach((slice) => this.offlineQueuedSlices.add(slice));
      void writeOfflinePending(this.userId, {
        snapshot: this.pendingSnapshot,
        slices: [...this.offlineQueuedSlices],
        count: this.offlineQueuedCount,
      });
      if (wasEmpty) {
        toast('Sem conexão: alteração salva neste aparelho e será sincronizada ao reconectar.', 'info');
      }
      return true;
    }
    void this.flush();
    return true;
  },
  async flush() {
    if (this.inFlight) return this.inFlight;
    if (!this.store) return false;
    if (!this.pendingSnapshot) {
      return (
        syncState.pending.size === 0 &&
        syncState.failed.size === 0 &&
        ui.persistFailed.size === 0 &&
        ui.persistBlocked.size === 0
      );
    }
    if (navigator.onLine === false) {
      if (this.userId) {
        void writeOfflinePending(this.userId, {
          snapshot: this.pendingSnapshot,
          slices: [...(this.offlineQueuedSlices.size ? this.offlineQueuedSlices : syncState.pending)],
          count: Math.max(1, this.offlineQueuedCount),
        });
      }
      return false;
    }
    const hadOfflineQueue = this.offlineQueuedCount > 0;
    const task = (async () => {
      let supersededRetries = 0;
      while (this.pendingSnapshot) {
        const snapshot = this.pendingSnapshot;
        this.pendingSnapshot = null;
        try {
          const controller = typeof AbortController === 'function' ? new AbortController() : null;
          let saveTimer = 0;
          const saveTimeout = new Promise((_, reject) => {
            saveTimer = setTimeout(() => {
              controller?.abort();
              reject(new Error('A nuvem não respondeu a tempo. Verifique sua conexão e tente novamente.'));
            }, 30000);
          });
          try {
            await Promise.race([
              this.store.save(snapshot, this.confirmedState, { signal: controller?.signal }),
              saveTimeout,
            ]);
          } finally {
            clearTimeout(saveTimer);
          }
          this.confirmedState = JSON.parse(JSON.stringify(snapshot));
          supersededRetries = 0;
          this.offlineQueuedCount = 0;
          this.offlineQueuedSlices.clear();
          void clearOfflinePending(this.userId);
          syncState.pending.clear();
          syncState.failed.clear();
          syncState.conflicts.clear();
          ui.persistFailed.clear();
          ui.persistError = '';
        } catch (error) {
          const isVersionConflict = error instanceof Error && error.code === 'version_conflict';
          if (navigator.onLine === false && !isVersionConflict) {
            if (!this.pendingSnapshot) this.pendingSnapshot = snapshot;
            this.offlineQueuedCount = Math.max(1, this.offlineQueuedCount);
            syncState.pending.forEach((slice) => this.offlineQueuedSlices.add(slice));
            void writeOfflinePending(this.userId, {
              snapshot: this.pendingSnapshot,
              slices: [...this.offlineQueuedSlices],
              count: this.offlineQueuedCount,
            });
            return false;
          }
          if (this.pendingSnapshot && !isVersionConflict && navigator.onLine !== false && supersededRetries < 2) {
            supersededRetries += 1;
            console.error('Aurora: uma gravação anterior falhou; tentando enviar a alteração mais recente.', error);
            continue;
          }
          if (!this.pendingSnapshot) {
            this.pendingSnapshot = snapshot;
            if (this.confirmedState && sameJsonValue(S, snapshot)) {
              setS(JSON.parse(JSON.stringify(this.confirmedState)));
            }
          } else if (this.confirmedState && sameJsonValue(S, this.pendingSnapshot)) {
            setS(JSON.parse(JSON.stringify(this.confirmedState)));
          }
          syncState.pending.forEach((slice) => syncState.failed.add(slice));
          syncState.failed.add('account');
          syncState.pending.clear();
          ui.persistFailed.add('account');
          ui.persistError =
            error instanceof Error
              ? error.message.replace(/^Não foi possível salvar as alterações na conta\.\s*/, '').slice(0, 200)
              : '';
          if (isVersionConflict) {
            this.offlineQueuedCount = 0;
            this.offlineQueuedSlices.clear();
            void clearOfflinePending(this.userId);
            syncState.conflicts.add('account');
          } else {
            console.error('Aurora: a gravação relacional não foi confirmada.', error);
            toast(
              error instanceof Error
                ? error.message
                : 'Não foi possível salvar. Tente novamente quando a conexão estiver estável.',
              'error',
            );
          }
          return false;
        }
      }
      if (hadOfflineQueue) {
        toast('Alterações offline sincronizadas com sucesso.', 'success');
      }
      return syncState.failed.size === 0 && ui.persistBlocked.size === 0;
    })();
    this.inFlight = task;
    try {
      return await task;
    } finally {
      this.inFlight = null;
      render();
    }
  },
  retryPending() {
    if (navigator.onLine === false) {
      toast('Ainda sem conexão. Suas alterações continuam salvas neste aparelho.', 'info');
      return;
    }
    if (this.pendingSnapshot) {
      ui.persistError = '';
      setS(JSON.parse(JSON.stringify(this.pendingSnapshot)));
      syncState.pending.add('account');
      syncState.failed.delete('account');
      ui.persistFailed.delete('account');
      void this.flush();
      render();
    }
  },
  async replaceAll() {
    if (!this.store) throw new Error('A conta não está pronta para restaurar dados.');
    if (!hasCurrentCycleDataConsent(accountSession?.user)) {
      throw new Error(
        'Para restaurar um backup e substituir os dados da conta, registre primeiro o consentimento específico de Ciclo. Assim, os registros de saúde existentes não serão alterados sem autorização.',
      );
    }
    if (navigator.onLine === false) throw new Error('Sem conexão: o backup não foi restaurado.');
    if (this.inFlight) await this.inFlight;
    await this.store.save(JSON.parse(JSON.stringify(S)));
    this.confirmedState = JSON.parse(JSON.stringify(S));
    this.pendingSnapshot = null;
    this.offlineQueuedCount = 0;
    this.offlineQueuedSlices.clear();
    void clearOfflinePending(this.userId);
    syncState.pending.clear();
    syncState.failed.clear();
    syncState.conflicts.clear();
    ui.persistFailed.clear();
    ui.persistBlocked.clear();
    ui.integrityIssues = {};
  },
  async clear() {
    if (!this.store) throw new Error('A conta não está pronta para apagar os dados.');
    await this.store.clear();
    this.pendingSnapshot = null;
    this.offlineQueuedCount = 0;
    this.offlineQueuedSlices.clear();
    void clearOfflinePending(this.userId);
    this.rawTables = null;
    this.confirmedState = JSON.parse(JSON.stringify(defaults()));
    syncState.pending.clear();
    syncState.failed.clear();
    syncState.conflicts.clear();
  },
  wipe() {
    const previousUserId = this.userId;
    this.pendingSnapshot = null;
    this.offlineQueuedCount = 0;
    this.offlineQueuedSlices.clear();
    if (previousUserId) void clearOfflinePending(previousUserId);
    this.rawTables = null;
    this.store = null;
    this.userId = '';
    this.confirmedState = null;
  },
};
export async function loadAccountData() {
  const loaded = await Persist.store.load({
    includeCycle: hasCurrentCycleDataConsent(accountSession?.user),
  });
  const next = defaults();
  const integrityIssues = {};
  const persistBlocked = new Set();
  const persistFailed = new Set();
  for (const slice of SLICES) {
    const normalized = normalizeSlice(slice, loaded[slice] ?? next[slice]);
    next[slice] = normalized.value;
    if (normalized.invalidCount) {
      integrityIssues[slice] = normalized.invalidCount;
      persistBlocked.add(slice);
      persistFailed.add(slice);
    }
  }
  Object.assign(S, next);
  ui.financeValuesHidden = S.settings.prefs.financeValuesHidden;
  Persist.rawTables = Persist.store.rawTables;
  for (const slice of SLICES) stamps[slice] = Date.now();
  ui.integrityIssues = integrityIssues;
  ui.persistBlocked = persistBlocked;
  ui.persistFailed = persistFailed;
  syncState.failed.clear();
  persistFailed.forEach((slice) => syncState.failed.add(slice));
  Persist.confirmedState = JSON.parse(JSON.stringify(S));
  if (Persist.userId && !persistBlocked.size) {
    const queued = await readOfflinePending(Persist.userId);
    if (queued?.snapshot) {
      const targetSlices = queued.slices.length ? queued.slices.filter((slice) => SLICES.includes(slice)) : SLICES;
      let appliedAny = false;
      for (const slice of targetSlices) {
        if (!Object.hasOwn(queued.snapshot, slice)) continue;
        const normalized = normalizeSlice(slice, queued.snapshot[slice]);
        if (!normalized.invalidCount) {
          S[slice] = normalized.value;
          Persist.offlineQueuedSlices.add(slice);
          syncState.pending.add(slice);
          appliedAny = true;
        }
      }
      if (appliedAny) {
        ui.financeValuesHidden = S.settings.prefs.financeValuesHidden;
        Persist.offlineQueuedCount = queued.count;
        Persist.pendingSnapshot = JSON.parse(JSON.stringify(S));
        if (navigator.onLine !== false) void Persist.flush();
      } else {
        void clearOfflinePending(Persist.userId);
      }
    }
  }
}
export function initializeBirthdayFromMetadata(user) {
  const prefs = S.settings.prefs;
  const metadata = user?.user_metadata || {};
  if (prefs.birthday || prefs.birthdayCorrectionUsed) return;
  const birthday = createBirthdayReferenceFromParts({
    month: metadata.birthday_month,
    day: metadata.birthday_day,
    ageAtReference: S.settings.profile.age,
    referenceDate: metadata.birthday_reference_date,
  });
  if (!birthday) return;
  prefs.birthday = birthday;
  saveSlices('settings');
}
export const saveSlices = (...ks) => {
  if (ui.preview) return true;
  const saved = Persist.saveMany([...new Set(ks)]);
  if (!saved && navigator.onLine !== false) {
    toast('Não foi possível preparar a gravação. Os dados originais continuam na tela; tente novamente.', 'error');
  }
  return saved;
};
export const commit = (...ks) => {
  if (saveSlices(...ks)) render();
};
export const cloneSlice = (slice) => JSON.parse(JSON.stringify(S[slice]));
export function snapshotSlices(slices) {
  return Object.fromEntries(slices.map((slice) => [slice, cloneSlice(slice)]));
}
export function restoreSliceSnapshot(snapshot) {
  Object.entries(snapshot).forEach(([slice, value]) => {
    S[slice] = value;
  });
}
export function saveSlicesWithRollback(slices, snapshot, shouldRender = true, context = 'a lixeira') {
  const blocked = slices.filter((slice) => ui.persistBlocked.has(slice));
  if (blocked.length) {
    restoreSliceSnapshot(snapshot);
    toast(
      `Não foi possível salvar ${context} porque os dados de ${blocked.join(', ')} estão bloqueados para gravação.`,
      'error',
    );
    if (shouldRender) render();
    return false;
  }
  if (!ui.preview && !Persist.saveMany(slices)) {
    restoreSliceSnapshot(snapshot);
    toast(`Não foi possível preparar ${context} para salvar; os dados originais foram mantidos.`, 'error');
    if (shouldRender) render();
    return false;
  }
  if (shouldRender) render();
  return true;
}

export {
  createTrashRecord,
  deleteTrashEntryPermanently,
  emptyTrashEntries,
  moveFinanceTransactionsToTrash,
  moveRecordsToTrash,
  purgeExpiredTrash,
  restoreTrashEntries,
  restoreTrashEntry,
} from './persistence-trash.js';
