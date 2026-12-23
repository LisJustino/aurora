// @ts-check
// A conta na nuvem: abre, grava só o que mudou e junta o que veio de outro aparelho.
import { isSame, mergeAccounts } from './merge-accounts.js';
import { RelationalAccountStore } from './relational-account-store.js';

const SAVE_LIMIT = 30_000;

/**
 * @typedef {object} CloudOptions
 * @property {any} client
 * @property {string} userId
 * @property {boolean} includeCycle
 * @property {() => Promise<void>} [checkOwner] lança se a sessão do navegador não for mais desta pessoa
 * @property {number} [limit] quanto esperar por uma gravação, em milissegundos
 */

/** @param {CloudOptions} options */
export function createCloudAccount({ client, userId, includeCycle, checkOwner = async () => {}, limit = SAVE_LIMIT }) {
  /** @type {any} */
  let store = null;

  async function read(prefetchedAccountLoad = null) {
    await checkOwner();
    const fresh = new RelationalAccountStore(client, userId, { prefetchedAccountLoad });
    return { store: fresh, account: await fresh.load({ includeCycle }) };
  }

  async function send(target, next, previous) {
    await checkOwner();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), limit);
    try {
      await target.save(next, previous, { signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    /** @param {any} [early] leitura que já tinha começado */
    async open(early) {
      const latest = await read(early);
      store = latest.store;
      return latest.account;
    },

    /** Lê de novo. A leitura só passa a valer se `accept` devolver verdadeiro. */
    async refresh(accept) {
      const latest = await read();
      if (accept(latest.account)) store = latest.store;
    },

    async save(next, previous) {
      try {
        await send(store, next, previous);
        return next;
      } catch (error) {
        if (/** @type {any} */ (error).code !== 'version_conflict') throw error;
      }
      const latest = await read();
      const merged = mergeAccounts(previous, next, latest.account);
      if (!isSame(merged, latest.account)) await send(latest.store, merged, latest.account);
      store = latest.store;
      return merged;
    },
  };
}
