import { recordLegalConsentEvents } from './account-consent.js';

export const CYCLE_DATA_CONSENT_VERSION = '2.2';

export function createCycleDataConsentMetadata(acceptedAt = new Date()) {
  if (!(acceptedAt instanceof Date) || Number.isNaN(acceptedAt.getTime())) {
    throw new TypeError('A data de consentimento para dados de Ciclo é inválida.');
  }
  return {
    cycle_data_consent_at: acceptedAt.toISOString(),
    cycle_data_consent_version: CYCLE_DATA_CONSENT_VERSION,
    cycle_data_consent_revoked_at: null,
  };
}

export function createCycleDataConsentRevocationMetadata(revokedAt = new Date()) {
  if (!(revokedAt instanceof Date) || Number.isNaN(revokedAt.getTime())) {
    throw new TypeError('A data de revogação do consentimento para dados de Ciclo é inválida.');
  }
  return { cycle_data_consent_revoked_at: revokedAt.toISOString() };
}

export function hasCurrentCycleDataConsent(user) {
  const metadata = user?.user_metadata;
  return Boolean(
    metadata &&
    metadata.cycle_data_consent_version === CYCLE_DATA_CONSENT_VERSION &&
    typeof metadata.cycle_data_consent_at === 'string' &&
    Number.isFinite(Date.parse(metadata.cycle_data_consent_at)) &&
    !metadata.cycle_data_consent_revoked_at,
  );
}

async function saveConsent(client, user, metadata, isAllowed) {
  const { data, error } = await client.auth.updateUser({ data: metadata });
  if (error) throw error;
  if (data?.user?.id !== user.id || hasCurrentCycleDataConsent(data.user) !== isAllowed)
    throw new Error('A autorização do Ciclo não foi confirmada.');
  await recordLegalConsentEvents(client, [
    {
      documentType: 'cycle',
      documentVersion: CYCLE_DATA_CONSENT_VERSION,
      action: isAllowed ? 'accepted' : 'revoked',
    },
  ]);
  return data.user;
}

/** @returns {Promise<any>} a pessoa, com a autorização gravada */
export const allowCycle = (client, user) => saveConsent(client, user, createCycleDataConsentMetadata(), true);

/** Com `erase`, apaga de vez o que o Ciclo guardou antes de retirar a autorização. */
export async function revokeCycle(client, user, { erase }) {
  if (erase) {
    const { error } = await client.rpc('purge_cycle_data');
    if (error) throw error;
  }
  return saveConsent(client, user, createCycleDataConsentRevocationMetadata(), false);
}
