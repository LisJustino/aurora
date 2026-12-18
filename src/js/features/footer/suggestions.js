export const CONTACT_EMAIL = 'contato@aurora-rotinas.com.br';

export function normalizeSuggestionMessage(value) {
  if (typeof value !== 'string') {
    throw new TypeError('Escreva uma sugestão antes de enviar.');
  }
  const message = value.trim();
  if (message.length < 10 || message.length > 2000) {
    throw new TypeError('A sugestão deve ter entre 10 e 2.000 caracteres.');
  }
  return message;
}

export async function submitSuggestion(client, value) {
  const message = normalizeSuggestionMessage(value);
  if (typeof client?.functions?.invoke !== 'function') {
    throw new Error('O envio de sugestões não está disponível.');
  }
  const { error } = await client.functions.invoke('submit-suggestion', { body: { message } });
  if (error) throw error;
}
