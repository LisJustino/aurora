export const NATIVE_AUTH_REDIRECT_URL = 'br.com.aurora.rotinas://auth/callback';

export function parseNativeAuthCallback(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (url.protocol !== 'br.com.aurora.rotinas:' || url.hostname !== 'auth' || url.pathname !== '/callback') return null;

  const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
  const code = url.searchParams.get('code') || hash.get('code') || '';
  const error = url.searchParams.get('error') || hash.get('error') || '';
  const type = url.searchParams.get('type') || hash.get('type') || '';
  return {
    code: code.length <= 2048 ? code : '',
    error: error ? 'access_denied' : '',
    recovery: type === 'recovery',
  };
}

// Volta da Agenda Google: o site recebe o código do Google e o devolve ao app por este endereço.
export const AGENDA_RETURN_URL = 'https://aurora-rotinas.com.br/agenda-retorno';

export function parseAgendaCallback(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'br.com.aurora.rotinas:' || url.hostname !== 'agenda' || url.pathname !== '/callback')
    return null;
  const code = url.searchParams.get('code') || '';
  return { code: code.length <= 2048 ? code : '', state: url.searchParams.get('state') || '' };
}
