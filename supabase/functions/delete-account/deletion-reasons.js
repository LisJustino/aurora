// Motivos que a pessoa pode escolher ao apagar a conta. Só o código do motivo é guardado,
// sem nada que identifique quem apagou (nem id, nem e-mail, nem hora exata).
export const ACCOUNT_DELETION_REASONS = Object.freeze([
  'not-using',
  'other-app',
  'hard-to-use',
  'missing-feature',
  'privacy',
  'other',
]);

export function normalizeDeletionReason(value) {
  const reason = typeof value === 'string' ? value.trim() : '';
  return ACCOUNT_DELETION_REASONS.includes(reason) ? reason : '';
}

// Lê o corpo do pedido sem falhar: corpo vazio, grande demais ou inválido vira "sem motivo".
export async function readDeletionReason(request, maxBytes = 1024) {
  try {
    const text = await request.text();
    if (!text || text.length > maxBytes) return '';
    const body = JSON.parse(text);
    return normalizeDeletionReason(body?.reason);
  } catch {
    return '';
  }
}

// Guarda o motivo depois que a conta já foi apagada. Uma falha aqui não desfaz nem bloqueia a exclusão.
export async function recordDeletionReason(adminClient, reason) {
  if (!reason) return false;
  const { data, error } = await adminClient.rpc('record_account_deletion_reason', { p_reason: reason });
  return !error && data === true;
}
