// Apagar a conta em passos: o motivo (opcional), a cópia dos dados e a palavra final.
// Os códigos dos motivos são os mesmos aceitos pela função delete-account e pela tabela account_deletion_reasons.
export const ACCOUNT_DELETE_WORD = 'APAGAR';

export const ACCOUNT_DELETION_REASONS = Object.freeze([
  { id: 'not-using', label: 'Não uso mais' },
  { id: 'other-app', label: 'Vou usar outro app' },
  { id: 'hard-to-use', label: 'Achei difícil de usar' },
  { id: 'missing-feature', label: 'Falta algo que eu preciso' },
  { id: 'privacy', label: 'Preocupação com meus dados' },
  { id: 'other', label: 'Outro motivo' },
]);

export const ACCOUNT_DELETE_STEPS = 3;

// Aceita minúsculas e espaços nas pontas: o teclado do celular costuma pôr a primeira letra maiúscula.
export function isAccountDeleteWord(value) {
  return (
    String(value ?? '')
      .trim()
      .toLocaleUpperCase('pt-BR') === ACCOUNT_DELETE_WORD
  );
}

export function accountDeletionReason(value) {
  return ACCOUNT_DELETION_REASONS.some((reason) => reason.id === value) ? value : '';
}

export function accountDeleteDraft(now = Date.now()) {
  return { step: 1, reason: '', openedAt: now, pending: false };
}

export function accountDeleteStep(draft) {
  const step = Number(draft?.step);
  return Number.isInteger(step) && step >= 1 && step <= ACCOUNT_DELETE_STEPS ? step : 1;
}
