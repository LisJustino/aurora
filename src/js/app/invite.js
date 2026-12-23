// @ts-check
// O convite de uma lista: sai do endereço, espera a pessoa entrar na conta e então pergunta se ela quer entrar na lista.
import { isInviteCode, splitInvite } from '../features/planning/shared-lists.js';
import { sharingProblem } from './list-sharing.js';
import { askInSheet } from './sheet.js';

// A mesma chave do app anterior: quem cria a conta por lá volta para cá com o convite.
const KEY = 'aurora-list-invite';
const MAX_AGE = 7 * 24 * 60 * 60_000;
// Recusas que não mudam se a pessoa tentar de novo: convite usado, vencido ou da própria dona.
const FINAL = new Set(['P0001', 'P0002', '22023']);

const QUESTION = {
  label: 'Convite',
  title: 'Entrar na lista?',
  text: 'Alguém dividiu uma lista com você. Quem entra vê, marca e adiciona itens, só nesta lista. A dona vê o seu nome.',
  options: [
    { value: 'enter', title: 'Entrar na lista', kind: 'primary' },
    { value: '', title: 'Agora não' },
  ],
};

/** Vale mesmo quando o navegador não deixa guardar nada. */
let kept = '';

/** Guarda o código e limpa o endereço. Chamar antes de decidir para onde a pessoa vai. */
export function keepInvite() {
  const { hasInvite, code } = splitInvite(window.location.href);
  if (!hasInvite) return;
  window.history.replaceState(null, '', '/planejar?tela=listas');
  if (!code) return;
  kept = code;
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() }));
  } catch {
    // Fica só nesta visita.
  }
}

function pendingInvite() {
  try {
    const { code, at } = JSON.parse(window.localStorage.getItem(KEY) || '{}');
    return isInviteCode(code) && Date.now() - Number(at) < MAX_AGE ? code : kept;
  } catch {
    return kept;
  }
}

function forgetInvite() {
  kept = '';
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nada foi guardado.
  }
}

/** @param {import('./app.js').App} app */
export async function offerInvite(app) {
  const code = pendingInvite();
  if (!code) return;
  if ((await askInSheet(QUESTION)) !== 'enter') return forgetInvite();
  try {
    const listId = await app.sharing.accept(code);
    forgetInvite();
    app.openScreen('listas', listId);
  } catch (/** @type {any} */ error) {
    if (FINAL.has(error?.code)) forgetInvite();
    app.say(sharingProblem(error));
  }
}
