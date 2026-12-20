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

export async function handleSuggestionSubmit(form, send) {
  const submit = form.querySelector('button[type="submit"]');
  const errorMessage = form.querySelector('[data-suggestion-error]');
  const status = form.querySelector('[data-suggestion-status]');
  try {
    if (!(submit instanceof HTMLButtonElement)) throw new Error('O botão de envio da sugestão não está disponível.');
    submit.disabled = true;
    submit.setAttribute('aria-busy', 'true');
    if (errorMessage) errorMessage.hidden = true;
    if (status) status.textContent = 'Enviando…';
    await send(form.elements.message.value);
    form.reset();
    if (status) status.textContent = 'Sugestão enviada. Obrigada por ajudar o Aurora a melhorar.';
  } catch (error) {
    console.error('Aurora: não foi possível enviar a sugestão.', error);
    if (errorMessage) {
      errorMessage.textContent =
        error instanceof TypeError
          ? error.message
          : 'Não foi possível enviar agora. Confira sua conexão e tente novamente.';
      errorMessage.hidden = false;
    }
    if (status) status.textContent = '';
  } finally {
    if (submit instanceof HTMLButtonElement) {
      submit.disabled = false;
      submit.removeAttribute('aria-busy');
    }
  }
}
