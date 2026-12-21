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
// scope 'global' encerra a sessão em todos os aparelhos da conta; o padrão encerra só neste.
export async function signOutLocal(client, scope = 'local') {
  if (!client?.auth?.signOut) return new Error('O cliente de contas não está disponível.');
  try {
    const { error } = await client.auth.signOut({ scope: scope === 'global' ? 'global' : 'local' });
    return error || null;
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }
}

// O motivo é opcional e vai só como código da lista fixa; sem motivo, o corpo segue vazio como antes.
export async function requestAccountDeletionWithDetails(client, { reason = '' } = {}) {
  const { data, error } = await client.functions.invoke('delete-account', reason ? { body: { reason } } : undefined);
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

// Troca de e-mail: o provedor envia confirmação para o e-mail novo (e para o atual);
// a troca só vale depois que a pessoa confirma pelo link. Retorna { data, error } sem lançar.
export async function requestEmailChange(client, email) {
  if (!client?.auth?.updateUser) {
    return { data: null, error: new Error('O cliente de contas não está disponível.') };
  }
  const { data, error } = await client.auth.updateUser({ email });
  return { data, error };
}
