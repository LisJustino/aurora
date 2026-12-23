// @ts-check
// Lê a sessão guardada e já começa a buscar a conta, sem esperar o servidor conferir o acesso.
import { pendingConsent } from './account-consent.js';
import { hasCurrentCycleDataConsent } from './cycle-consent.js';

/**
 * @typedef {object} EarlyLoad
 * @property {boolean} includeCycle
 * @property {Promise<any>} promise
 */

/** @returns {EarlyLoad} */
export function startAccountLoad(client, user) {
  const includeCycle = hasCurrentCycleDataConsent(user);
  const promise = Promise.resolve(client.rpc('load_relational_account', { p_include_cycle: includeCycle }));
  return { includeCycle, promise: promise.catch(() => null) };
}

/**
 * Nulo quando não há sessão. Lança o erro do Supabase quando ela existe e não pôde ser conferida.
 * @returns {Promise<{ user: any, early: EarlyLoad | null } | null>}
 */
export async function readSession(client) {
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  const known = data.session?.user;
  if (!known) return null;
  const early = pendingConsent(known) ? null : startAccountLoad(client, known);
  const checked = await client.auth.getUser();
  if (checked.error) throw checked.error;
  const { user } = checked.data;
  // A autorização do Ciclo pode ter mudado em outro aparelho: a leitura só serve se pediu a mesma coisa.
  return { user, early: early?.includeCycle === hasCurrentCycleDataConsent(user) ? early : null };
}
