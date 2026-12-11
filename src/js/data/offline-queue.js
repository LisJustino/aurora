/* Fila de alterações feitas sem internet, só na memória da aba e separada por conta.
   Nada vai para o armazenamento do aparelho: se o Aurora for fechado antes de a internet voltar, essas alterações se perdem. */

// Nome do banco que versões anteriores criavam no aparelho. Hoje só é usado para apagá-lo.
const LEGACY_DB_NAME = 'aurora-offline-queue-v1';

const memoryFallback = new Map();
let legacyCleanup = null;

// Versões anteriores guardavam aqui uma cópia completa dos dados (Ciclo incluído) enquanto o aparelho ficava
// sem internet. A Política de Privacidade promete que o app só mantém os dados em memória, então a cópia
// antiga é apagada na primeira vez que a fila é usada.
export function removeLegacyOfflineCopy() {
  if (legacyCleanup) return legacyCleanup;
  legacyCleanup = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined' || typeof indexedDB.deleteDatabase !== 'function') {
      resolve(true);
      return;
    }
    try {
      const request = indexedDB.deleteDatabase(LEGACY_DB_NAME);
      request.onsuccess = () => resolve(true);
      request.onerror = () => resolve(false);
      request.onblocked = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
  return legacyCleanup;
}

function normalizePendingRecord(userId, record) {
  if (!record || typeof record !== 'object' || record.userId !== userId) return null;
  if (!record.snapshot || typeof record.snapshot !== 'object') return null;
  const slices = Array.isArray(record.slices)
    ? [...new Set(record.slices.filter((item) => typeof item === 'string' && item.trim()))]
    : [];
  const count = Number.isInteger(record.count) && record.count > 0 ? record.count : Math.max(1, slices.length);
  const updatedAt = Number.isFinite(record.updatedAt) ? record.updatedAt : Date.now();
  const baseSlices =
    record.baseSlices && typeof record.baseSlices === 'object' && !Array.isArray(record.baseSlices)
      ? JSON.parse(JSON.stringify(record.baseSlices))
      : null;
  return {
    userId,
    snapshot: JSON.parse(JSON.stringify(record.snapshot)),
    slices,
    count,
    updatedAt,
    ...(baseSlices ? { baseSlices } : {}),
  };
}

export async function readOfflinePending(userId) {
  if (!userId || typeof userId !== 'string') return null;
  void removeLegacyOfflineCopy();
  return normalizePendingRecord(userId, memoryFallback.get(userId));
}

export async function writeOfflinePending(userId, { snapshot, slices = [], count = 1, baseSlices = null }) {
  if (!userId || typeof userId !== 'string' || !snapshot || typeof snapshot !== 'object') return false;
  void removeLegacyOfflineCopy();
  const record = normalizePendingRecord(userId, {
    userId,
    snapshot,
    slices,
    count,
    updatedAt: Date.now(),
    baseSlices,
  });
  if (!record) return false;
  memoryFallback.set(userId, record);
  return true;
}

export async function clearOfflinePending(userId) {
  if (!userId || typeof userId !== 'string') return false;
  memoryFallback.delete(userId);
  void removeLegacyOfflineCopy();
  return true;
}
