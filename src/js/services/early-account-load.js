// Com uma sessão salva, a leitura da conta e das conexões do Google Agenda começa enquanto o resto do
// app ainda baixa, em vez de esperar o app inteiro carregar para só então ir ao servidor.
// Cada resultado serve uma única vez, só para a mesma pessoa e só por pouco tempo; se não servir,
// o app faz a leitura normal, como antes.
import { getAccountClient } from './account-client.js';
import { hasCompleteProfile, hasCurrentLegalConsent, hasSocialIdentity } from './account-consent.js';
import { hasCurrentCycleDataConsent } from './cycle-consent.js';

const MAX_AGE_MS = 60_000;
let early = null;

const googleConfigured = () => Boolean(import.meta.env?.VITE_GOOGLE_CALENDAR_CLIENT_ID?.trim());

function invokeGoogle(client, body) {
  return Promise.resolve(client.functions.invoke('google-calendar', { body }))
    .then(({ data, error }) => (error ? null : data))
    .catch(() => null);
}

export function startEarlyAccountLoad() {
  if (early) return;
  const startedAt = Date.now();
  const pending = (async () => {
    const client = await getAccountClient();
    const {
      data: { session },
      error,
    } = await client.auth.getSession();
    const user = session?.user;
    if (error || !user || typeof client.rpc !== 'function') return null;
    // Mesmas condições da leitura antecipada de readCurrentSession: termos aceitos e perfil completo.
    if (!hasCurrentLegalConsent(user) || (hasSocialIdentity(user) && !hasCompleteProfile(user))) return null;
    const includeCycle = hasCurrentCycleDataConsent(user);
    const account = Promise.resolve(client.rpc('load_relational_account', { p_include_cycle: includeCycle })).catch(
      () => null,
    );
    let google = null;
    if (googleConfigured() && client.functions?.invoke) {
      // A lista das contas Google e o acesso de cada uma saem juntos, sem esperar o resto da abertura.
      google = invokeGoogle(client, { action: 'list' }).then((data) => {
        if (!Array.isArray(data?.accounts)) return null;
        return data.accounts.map((connection) => ({
          connection,
          token: connection?.id ? invokeGoogle(client, { action: 'token', id: connection.id }) : Promise.resolve(null),
        }));
      });
    }
    return { userId: user.id, includeCycle, account, google };
  })().catch(() => null);
  early = { startedAt, pending };
}

async function current(userId) {
  if (!early || Date.now() - early.startedAt > MAX_AGE_MS) {
    early = null;
    return null;
  }
  const value = await early.pending;
  return value && value.userId === userId ? value : null;
}

// Leitura da conta feita na abertura. Devolve null quando não há leitura antecipada que sirva.
export async function takeEarlyAccountLoad(userId, includeCycle) {
  const value = await current(userId);
  if (!value?.account || value.includeCycle !== includeCycle) return null;
  const promise = value.account;
  value.account = null;
  return promise;
}

// Contas Google e o primeiro acesso de cada uma, lidos na abertura. Devolve null quando não servem.
export async function takeEarlyGoogleConnections(userId) {
  const value = await current(userId);
  if (!value?.google) return null;
  const promise = value.google;
  value.google = null;
  return promise;
}
