import Toast from 'bootstrap/js/dist/toast';
import { icon } from '../ui/icons.js';
import { $ } from '../utils/dom.js';

const WITH_BUTTON = 5000;
const PLAIN = 2400;
let act = null;
let timer = 0;
let isLeaving = false;
let hasNext = false;
let isPatient = false;

const area = `<div class="toast-area"><div class="toast" id="toast" role="status" aria-live="polite"><div>
  <span id="toast-text"></span><button class="btn btn-link" type="button" id="toast-button"></button>
  <button class="icon-button" type="button" id="toast-close" aria-label="Fechar o aviso" hidden>${icon('x-lg').s}</button>
</div></div></div>`;

/** Põe o aviso na página uma vez. Ele fica fora das telas para não sumir quando elas trocam. */
export function prepareToast() {
  document.body.insertAdjacentHTML('beforeend', area);
  const toast = $('#toast');
  toast.addEventListener('hide.bs.toast', () => (isLeaving = true));
  toast.addEventListener('hidden.bs.toast', () => {
    isLeaving = false;
    if (!hasNext) return;
    hasNext = false;
    Toast.getInstance('#toast').show();
  });
  $('#toast-button').addEventListener('click', () => {
    const chosen = act;
    act = null;
    hideToast();
    chosen?.();
  });
  $('#toast-close').addEventListener('click', hideToast);
}

/** Avisos sem pressa: ficam até a pessoa fechar. @param {boolean} value */
export function keepToasts(value) {
  isPatient = value;
}

/**
 * @param {string} message
 * @param {{ onButton?: () => void, button?: string, spoken?: string }} [options] `spoken` só o leitor de tela ouve
 */
export function showToast(message, { onButton, button = 'Desfazer', spoken = '' } = {}) {
  act = onButton || null;
  const text = $('#toast-text');
  text.textContent = message;
  if (spoken) {
    const extra = document.createElement('span');
    extra.className = 'visually-hidden';
    extra.textContent = `. ${spoken}`;
    text.append(extra);
  }
  $('#toast-button').textContent = button;
  $('#toast-button').hidden = !act;
  const toast = Toast.getOrCreateInstance('#toast', { autohide: false });
  // Mostrar no meio da saída não adianta: quando ela acaba, o Bootstrap esconde o aviso novo.
  if (isLeaving) hasNext = true;
  else toast.show();
  $('#toast-close').hidden = !isPatient;
  if (isPatient) clearTimeout(timer);
  else hideAfter(act ? WITH_BUTTON : PLAIN);
}

export function hideToast() {
  clearTimeout(timer);
  hasNext = false;
  // Pedir para sair duas vezes esconderia também o aviso seguinte.
  if (!isLeaving) Toast.getInstance('#toast')?.hide();
}

/** Enquanto o ponteiro ou o foco estiver no aviso, ele espera. */
function hideAfter(delay) {
  clearTimeout(timer);
  timer = setTimeout(() => ($('#toast').matches(':hover, :focus-within') ? hideAfter(delay) : hideToast()), delay);
}
