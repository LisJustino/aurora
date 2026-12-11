import {
  MINIMUM_ACCOUNT_AGE,
  PRIVACY_POLICY_VERSION,
  TERMS_DOCUMENT_VERSION,
  createLegalConsentMetadata,
  hasCompleteProfile,
  hasCurrentLegalConsent,
  hasSocialIdentity,
  recordLegalConsentEvents,
} from './account-consent.js';
import { setSubmitPending } from './account-form-fields.js';
import { requestAccountDeletionWithDetails, signOutLocal } from './account-client.js';
import { flagGoogleRevocationWarning } from '../features/footer/storage-notice.js';
import { showAuthPage } from './auth-page.js';
import { ACCOUNT_DELETE_WORD, isAccountDeleteWord } from '../constants/account-deletion.js';
export async function recordCurrentLegalConsentAudit(client) {
  await recordLegalConsentEvents(client, [
    { documentType: 'terms', documentVersion: TERMS_DOCUMENT_VERSION, action: 'accepted' },
    { documentType: 'privacy', documentVersion: PRIVACY_POLICY_VERSION, action: 'accepted' },
  ]);
}

export async function deleteAccountAfterRefusal(ctx, user) {
  const { client, onAccountDeleted } = ctx;
  let message = '';
  for (;;) {
    const result = await showAuthPage(ctx, 'delete-account', user.email, message, null, '', user);
    if (result.nextMode === 'legal-consent') return false;
    if (!isAccountDeleteWord(result.deleteConfirmation)) {
      message = `Digite ${ACCOUNT_DELETE_WORD} para confirmar a exclusão permanente.`;
      continue;
    }
    setSubmitPending(result.submit, true);
    const deletion = await requestAccountDeletionWithDetails(client);
    if (!deletion.deleted) {
      setSubmitPending(result.submit, false);
      message =
        'A exclusão da conta não foi confirmada. Você poderá criar uma conta nova com este e-mail assim que a exclusão for concluída. Tente novamente ou volte para aceitar os termos.';
      continue;
    }
    if (deletion.googleRevocationWarning) flagGoogleRevocationWarning();

    const signOutError = await signOutLocal(client);
    if (signOutError)
      console.error('Aurora: a conta foi excluída, mas a sessão local não foi encerrada.', signOutError);
    onAccountDeleted?.();
    return true;
  }
}

export async function requireCurrentProfile(ctx, user) {
  const { client, allowPublicReturn, onPublicReturn } = ctx;
  if (!hasSocialIdentity(user) || hasCompleteProfile(user)) return user;
  const metadata = user.user_metadata || {};
  const providerName = metadata.full_name || metadata.name || '';
  const profileDraft = {
    name: metadata.name || providerName,
    preferredName: metadata.preferred_name || providerName,
  };
  let message = '';
  for (;;) {
    const result = await showAuthPage(ctx, 'oauth-profile', user.email, message, profileDraft);
    if (result.nextMode === 'oauth-profile-cancel') {
      const error = await signOutLocal(client);
      if (error)
        throw new Error('Não foi possível encerrar a sessão. Tente novamente antes de compartilhar este dispositivo.');
      if (allowPublicReturn) onPublicReturn?.();
      else location.reload();
      return null;
    }
    const profile = result.signupProfile;
    if (!profile || !profile.name || !profile.ageConfirmed) {
      message = `Preencha seu nome e confirme que você tem pelo menos ${MINIMUM_ACCOUNT_AGE} anos.`;
      continue;
    }
    if (!result.termsAccepted) {
      message = 'Marque a caixa para aceitar os Termos de Uso e a Política de Privacidade.';
      continue;
    }

    setSubmitPending(result.submit, true);
    const { data, error } = await client.auth.updateUser({
      data: {
        name: profile.name.slice(0, 50),
        preferred_name: profile.preferredName.slice(0, 50),
        age_confirmed: true,
        ...createLegalConsentMetadata(),
      },
    });
    if (error || !data.user) {
      console.error('Aurora: não foi possível salvar o perfil e o aceite da conta social.', error);
      setSubmitPending(result.submit, false);
      message = 'Não foi possível salvar seus dados e seu aceite. A conta não será aberta; tente novamente.';
      continue;
    }
    await recordCurrentLegalConsentAudit(client);
    return data.user;
  }
}

export async function requireCurrentLegalConsent(ctx, user) {
  const { client } = ctx;
  user = await requireCurrentProfile(ctx, user);
  if (!user || hasCurrentLegalConsent(user)) return user;
  let message = '';
  for (;;) {
    const result = await showAuthPage(ctx, 'legal-consent', user.email, message);
    if (result.nextMode === 'delete-account') {
      if (await deleteAccountAfterRefusal(ctx, user)) return null;
      continue;
    }
    if (!result.termsAccepted) {
      message = 'Marque a caixa para aceitar os documentos ou escolha recusar para revisar a exclusão da conta.';
      continue;
    }

    setSubmitPending(result.submit, true);
    const consent = createLegalConsentMetadata();
    const { data, error } = await client.auth.updateUser({ data: consent });
    if (error || !data.user) {
      console.error('Aurora: o aceite atualizado não pôde ser salvo na conta.', error);
      setSubmitPending(result.submit, false);
      message = 'Não foi possível registrar seu aceite. A conta não será aberta; tente novamente.';
      continue;
    }
    await recordCurrentLegalConsentAudit(client);
    return data.user;
  }
}
