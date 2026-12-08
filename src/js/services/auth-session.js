import { genericAuthError } from './account-errors.js';
import { hasCompleteProfile, hasCurrentLegalConsent, hasSocialIdentity } from './account-consent.js';
import { hasCurrentCycleDataConsent } from './cycle-consent.js';
import { getAccountClient } from './account-client.js';

// Le a sessao atual sem abrir nenhuma tela. Retorna null quando nao ha sessao
// salva; lanca o erro do Supabase quando a sessao existe mas nao valida.
// O prefetch especulativo de load_relational_account (quando a sessao ja
// parece completa) vem junto para o chamador reutilizar apos os gates.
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
  const prefetchedPromise = canSpeculativelyLoad
    ? Promise.resolve(client.rpc('load_relational_account', { p_include_cycle: prefetchedIncludeCycle })).catch(
        () => null,
      )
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

// Helper para quem so precisa saber se existe sessao valida (landing).
// Retorna true quando ha usuario na sessao; lanca em erro de leitura.
export async function hasValidSession() {
  const client = await getAccountClient();
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  return Boolean(data.session?.user);
}
