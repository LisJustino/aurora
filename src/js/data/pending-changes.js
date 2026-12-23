// @ts-check
// O que ainda não chegou à nuvem fica no aparelho, para fechar o app sem internet não apagar nada.
import { hasStoredAuthSession } from './supabase-client.js';
import { isSame } from './merge-accounts.js';

export const PENDING_KEY = 'aurora.pending-changes';
export const KEEP_DAYS = 7;
const DAY = 86_400_000;
const NO_SESSION = { getItem: () => null };

/** Dados do Ciclo são de saúde e não ficam no aparelho. */
function withoutCycle(key, value) {
  if (key !== 'settings' || !value?.prefs) return value;
  const { cycleGoal: _cycleGoal, trash = [], ...prefs } = value.prefs;
  const kept = trash.filter((entry) => !(entry.records || []).some(({ collection }) => collection === 'cycle'));
  return { ...value, prefs: { ...prefs, trash: kept } };
}

/**
 * Só as partes da conta que mudaram.
 * @param {any} base
 * @param {any} mine
 */
export function changedParts(base, mine) {
  const parts = { base: {}, mine: {} };
  for (const key of Object.keys(mine)) {
    if (key === 'cycle') continue;
    const before = withoutCycle(key, base[key]);
    const after = withoutCycle(key, mine[key]);
    if (isSame(before, after)) continue;
    parts.base[key] = before;
    parts.mine[key] = after;
  }
  return Object.keys(parts.mine).length ? parts : null;
}

const cycleOf = (account) => [account.cycle, account.settings?.prefs?.cycleGoal];

/** Sem “Manter conectado”, nada fica no aparelho. */
export function createPendingChanges(userId, { storage = window.localStorage, now = Date.now, url = undefined } = {}) {
  let wrote = false;

  function clear() {
    try {
      storage.removeItem(PENDING_KEY);
    } catch {
      // Navegação privada sem armazenamento: não há o que apagar.
    }
    wrote = false;
  }

  return {
    clear,

    /** @returns {boolean} se tudo o que falta salvar ficou guardado */
    keep({ base, mine }) {
      const parts = changedParts(base, mine);
      try {
        if (!parts || !hasStoredAuthSession({ localStorage: storage, sessionStorage: NO_SESSION }, url)) return false;
        storage.setItem(PENDING_KEY, JSON.stringify({ userId, at: now(), ...parts }));
        wrote = true;
        return isSame(cycleOf(base), cycleOf(mine));
      } catch {
        return false;
      }
    },

    /** Tudo chegou à nuvem. Só apaga o que esta aba guardou, para não levar o de outra. */
    settle() {
      if (wrote) clear();
    },

    /** @returns {{ base: any, mine: any } | null} */
    read() {
      try {
        const kept = JSON.parse(storage.getItem(PENDING_KEY) || 'null');
        if (!kept) return null;
        if (kept.userId !== userId || now() - kept.at > KEEP_DAYS * DAY) {
          clear();
          return null;
        }
        wrote = true;
        return { base: kept.base, mine: kept.mine };
      } catch {
        return null;
      }
    },
  };
}
