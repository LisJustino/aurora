import { missingConsent } from '../features/account/access.js';
import { createLegalConsentMetadata, recordCurrentConsent } from '../services/account-consent.js';
import { isConnectionError, isOffline, OFFLINE_MESSAGE } from '../services/account-errors.js';
import { $ } from '../utils/dom.js';
import { consentScreen } from './screens/sign-in.js';
import { openLegalLinks } from './sheets/legal.js';
import { openReadingSheet } from './sheets/reading.js';
import { showProblem, whileBusy } from './sign-in.js';

function missing({ needsProfile }, { name, age, terms }) {
  if (needsProfile && !name.trim()) return { field: 'name', message: 'Falta o seu nome ou apelido.' };
  return missingConsent({ age: needsProfile ? age : '1', terms });
}

async function accept(client, name) {
  const profile = name ? { name, preferred_name: name, age_confirmed: true } : {};
  const { data, error } = await client.auth.updateUser({ data: { ...profile, ...createLegalConsentMetadata() } });
  if (error) throw error;
  await recordCurrentConsent(client);
  return data.user;
}

/**
 * Pede o aceite dos termos antes de abrir a conta. Quem veio do Google também conta o nome e a idade mínima.
 * @param {HTMLElement} root
 * @param {{ client: any, pending: any, onAccepted: (user: any, name: string) => void, onLeave: () => void }} options
 */
export function openConsent(root, { client, pending, onAccepted, onLeave }) {
  root.innerHTML = consentScreen(pending).s;
  document.title = 'Termos | aurora';
  window.scrollTo(0, 0);
  $('h1', root).focus({ preventScroll: true });

  const form = $('form', root);
  const links = new AbortController();
  openLegalLinks(root, links.signal);
  $('[data-action=leave]', form).addEventListener('click', () => {
    links.abort();
    onLeave();
  });
  $('[data-action=reading]', root).addEventListener('click', openReadingSheet);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (form.hasAttribute('aria-busy')) return;
    const answers = Object.fromEntries(new FormData(form));
    const problem = isOffline() ? { field: '', message: OFFLINE_MESSAGE } : missing(pending, answers);
    if (problem) return showProblem(form, problem);
    const name = pending.needsProfile ? answers.name.trim() : '';
    try {
      const user = await whileBusy(form, 'Guardando…', () => accept(client, name));
      links.abort();
      onAccepted(user, name);
    } catch (error) {
      console.error('aurora: o aceite não foi gravado.', error);
      const message = isConnectionError(error) ? OFFLINE_MESSAGE : 'Não deu para guardar o seu aceite. Tente de novo.';
      showProblem(form, { field: '', message });
    }
  });
}
