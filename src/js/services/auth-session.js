import { genericAuthError } from './account-errors.js';
import { hasCompleteProfile, hasCurrentLegalConsent, hasSocialIdentity } from './account-consent.js';
import { hasCurrentCycleDataConsent } from './cycle-consent.js';
import { getAccountClient } from './account-client.js';
import { takeEarlyAccountLoad } from './early-account-load.js';

// Lê a sessão atual sem abrir tela. Devolve null sem sessão salva e lança o erro do Supabase
// quando a sessão existe mas não valida. Se a sessão já parecer completa, a leitura antecipada
// de load_relational_account vem junto para o chamador reaproveitar.
export async function readCurrentSession(client, { passwordRecoveryRequested = false } = {}) {
  const {
    data: { session },
    error,
  } = await client.auth.getSession();
  if (error) throw error;
  if (!session?.user) return null;
  const canSpeculativelyLoad =
    !passwordRecoveryRequested &&
    hasCurrentLegalConsent(session.user) &&
    (!hasSocialIdentity(session.user) || hasCompleteProfile(session.user)) &&
    typeof client.rpc === 'function';
  const prefetchedIncludeCycle = canSpeculativelyLoad ? hasCurrentCycleDataConsent(session.user) : false;
  const loadNow = () =>
    Promise.resolve(client.rpc('load_relational_account', { p_include_cycle: prefetchedIncludeCycle }));
  // Reaproveita a leitura que já começou na abertura da página, se for da mesma pessoa.
  const prefetchedPromise = canSpeculativelyLoad
    ? takeEarlyAccountLoad(session.user.id, prefetchedIncludeCycle)
        .then((earlyLoad) => (earlyLoad ? earlyLoad.then((result) => result || loadNow()) : loadNow()))
        .catch(() => null)
    : null;
  const {
    data: { user },
    error: userError,
  } = await client.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error(genericAuthError());
  return { sessionUser: session.user, user, prefetchedPromise, prefetchedIncludeCycle };
}

export function reusablePrefetch(currentSession, currentUser) {
  const { sessionUser, prefetchedPromise, prefetchedIncludeCycle } = currentSession;
  const canReuse =
    Boolean(prefetchedPromise) &&
    currentUser.id === sessionUser.id &&
    hasCurrentCycleDataConsent(currentUser) === prefetchedIncludeCycle;
  return canReuse ? { includeCycle: prefetchedIncludeCycle, promise: prefetchedPromise } : null;
}

export function prefetchAccountLoad(client, includeCycle) {
  if (typeof client.rpc !== 'function') return null;
  return {
    includeCycle,
    promise: Promise.resolve(client.rpc('load_relational_account', { p_include_cycle: includeCycle })).catch(
      () => null,
    ),
  };
}

// Para quem só precisa saber se há sessão válida (landing); lança se a leitura falhar.
export async function hasValidSession() {
  const client = await getAccountClient();
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  return Boolean(data.session?.user);
}
