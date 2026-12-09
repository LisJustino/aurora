import { hasSupabaseConfig, getSupabaseClient } from '../data/supabase-client.js';
import { isAccountDeletionConfirmed } from './account-errors.js';

let clientPromise;

export async function getAccountClient() {
  if (!hasSupabaseConfig()) {
    throw new Error('O projeto de contas não está configurado com uma URL HTTPS e uma chave pública.');
  }
  if (!clientPromise) {
    clientPromise = Promise.resolve()
      .then(() => getSupabaseClient())
      .catch((error) => {
        clientPromise = null;
        throw error;
      });
  }
  return clientPromise;
}

// Único ponto de sign-out local do app. Retorna o erro do Supabase (ou null)
// sem lançar, para cada chamador decidir a mensagem; quem precisa interromper
// o fluxo pode lançar o erro retornado.
export async function signOutLocal(client) {
  if (!client?.auth?.signOut) return new Error('O cliente de contas não está disponível.');
  try {
    const { error } = await client.auth.signOut({ scope: 'local' });
    return error || null;
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }
}

export async function requestAccountDeletionWithDetails(client) {
  const { data, error } = await client.functions.invoke('delete-account');
  if (!isAccountDeletionConfirmed(error, data)) {
    console.error('Aurora: a exclusão segura da conta não foi confirmada.', error);
    return { deleted: false, googleRevocationWarning: false };
  }
  return {
    deleted: true,
    googleRevocationWarning: data?.googleRevocationWarning === true,
  };
}

export async function requestAccountDeletion(client) {
  const { deleted } = await requestAccountDeletionWithDetails(client);
  return deleted;
}

export async function exportAccountSnapshotJson(client, { includeCycle = false } = {}) {
  if (typeof client?.rpc !== 'function') {
    throw new Error('A exportação dos dados não está disponível neste ambiente.');
  }
  const { data, error } = await client.rpc('load_relational_account', { p_include_cycle: Boolean(includeCycle) });
  if (error || !data || typeof data !== 'object') {
    throw new Error('Não foi possível preparar a cópia dos seus dados. Verifique sua conexão e tente novamente.');
  }
  return {
    exportedAt: new Date().toISOString(),
    source: 'aurora',
    includeCycle: Boolean(includeCycle),
    account: data,
  };
}
