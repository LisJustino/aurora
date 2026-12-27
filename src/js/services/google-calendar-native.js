// Conectar a Agenda Google dentro dos apps: o Google recusa a janela dele em telas internas, então a autorização
// acontece no navegador do celular e volta por public/agenda-retorno.html.
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { AGENDA_RETURN_URL, parseAgendaCallback } from '../utils/native-auth-callback.js';

const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
// No Android, fechar o navegador e voltar com o código chegam quase juntos e sem ordem certa.
const CLOSE_GRACE_MS = 1500;

const base64Url = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
const randomText = () => base64Url(crypto.getRandomValues(new Uint8Array(32)));

export async function agendaAuthorizeUrl({ clientId, scope, state, verifier }) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: AGENDA_RETURN_URL,
    response_type: 'code',
    scope,
    access_type: 'offline',
    prompt: 'consent select_account',
    state,
    code_challenge: base64Url(new Uint8Array(digest)),
    code_challenge_method: 'S256',
  }).toString();
  return url.href;
}

// Outro app poderia interceptar a volta: sem o verificador, que só existe aqui, o código não serve para nada.
export async function authorizeAgendaInBrowser({ clientId, scope }) {
  const state = randomText();
  const verifier = randomText();
  const address = await agendaAuthorizeUrl({ clientId, scope, state, verifier });
  const listeners = [];
  try {
    return await new Promise((resolve, reject) => {
      const listen = async () => {
        listeners.push(
          await App.addListener('appUrlOpen', ({ url }) => {
            const callback = parseAgendaCallback(url);
            if (!callback || callback.state !== state) return;
            if (callback.code) resolve({ code: callback.code, codeVerifier: verifier });
            else reject(new Error('A autorização do Google Calendar foi cancelada.'));
          }),
          await Browser.addListener('browserFinished', () => {
            setTimeout(() => reject(new Error('A autorização do Google Calendar foi cancelada.')), CLOSE_GRACE_MS);
          }),
        );
        await Browser.open({ url: address, presentationStyle: 'popover' });
      };
      listen().catch(reject);
    });
  } finally {
    listeners.forEach((listener) => void listener.remove());
    void Browser.close().catch(() => {});
  }
}
