import { isValidBirthdayReference } from '../features/profile/birthday.js';

export const TERMS_DOCUMENT_VERSION = '2.1';

export const PRIVACY_POLICY_VERSION = '3.2';

/** O que mudou na última versão, para a tela do novo aceite. Troca junto com o número. */
export const LEGAL_CHANGE =
  'A Política de Privacidade agora conta que os seus dados ficam guardados nos Estados Unidos, também os do Ciclo. O lugar é o mesmo de antes. O que mudou foi o texto, que não dizia o país.';

export { MINIMUM_AGE as MINIMUM_ACCOUNT_AGE } from '../features/account/access.js';

export function createLegalConsentMetadata(acceptedAt = new Date()) {
  if (!(acceptedAt instanceof Date) || Number.isNaN(acceptedAt.getTime())) {
    throw new TypeError('A data de aceite dos documentos legais é inválida.');
  }
  return {
    terms_accepted_at: acceptedAt.toISOString(),
    terms_version: TERMS_DOCUMENT_VERSION,
    privacy_policy_version: PRIVACY_POLICY_VERSION,
  };
}

function hasCurrentLegalConsent(user) {
  const metadata = user?.user_metadata;
  return Boolean(
    metadata &&
    metadata.terms_version === TERMS_DOCUMENT_VERSION &&
    metadata.privacy_policy_version === PRIVACY_POLICY_VERSION &&
    typeof metadata.terms_accepted_at === 'string' &&
    Number.isFinite(Date.parse(metadata.terms_accepted_at)),
  );
}

function hasCompleteProfile(user) {
  const metadata = user?.user_metadata;
  return Boolean(
    metadata &&
    typeof metadata.name === 'string' &&
    metadata.name.trim() &&
    typeof metadata.preferred_name === 'string' &&
    metadata.preferred_name.trim() &&
    (metadata.age_confirmed === true ||
      isValidBirthdayReference({
        month: metadata.birthday_month,
        day: metadata.birthday_day,
        ageAtReference: metadata.age,
        referenceDate: metadata.birthday_reference_date,
      })),
  );
}

function hasSocialIdentity(user) {
  const providers = [
    user?.app_metadata?.provider,
    ...(Array.isArray(user?.app_metadata?.providers) ? user.app_metadata.providers : []),
    ...(Array.isArray(user?.identities) ? user.identities.map((identity) => identity?.provider) : []),
  ];
  return providers.some((provider) => provider === 'google' || provider === 'apple');
}

/**
 * O que ainda falta aceitar ou contar antes de abrir a conta. Nulo quando não falta nada.
 * @returns {{ isUpdate: boolean, needsProfile: boolean, name: string } | null}
 */
export function pendingConsent(user) {
  const needsProfile = hasSocialIdentity(user) && !hasCompleteProfile(user);
  if (!needsProfile && hasCurrentLegalConsent(user)) return null;
  const metadata = user?.user_metadata || {};
  return {
    isUpdate: Boolean(metadata.terms_version),
    needsProfile,
    name: metadata.preferred_name || metadata.name || metadata.full_name || '',
  };
}

/** Guarda no histórico o aceite dos documentos atuais. */
export const recordCurrentConsent = (client) =>
  recordLegalConsentEvents(client, [
    { documentType: 'terms', documentVersion: TERMS_DOCUMENT_VERSION },
    { documentType: 'privacy', documentVersion: PRIVACY_POLICY_VERSION },
  ]);

export function getOAuthRedirectUrl(origin) {
  return new URL('/', origin).href;
}

export async function recordLegalConsentEvents(client, events) {
  if (typeof client?.rpc !== 'function' || !Array.isArray(events) || !events.length) return false;
  let allRecorded = true;
  for (const event of events) {
    if (!event?.documentType || !event?.documentVersion) continue;
    try {
      const { error } = await client.rpc('record_legal_consent_event', {
        p_document_type: event.documentType,
        p_document_version: event.documentVersion,
        p_action: event.action || 'accepted',
      });
      if (error) allRecorded = false;
    } catch {
      allRecorded = false;
    }
  }
  return allRecorded;
}
