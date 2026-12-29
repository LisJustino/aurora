// A barra de baixo. Cada tela diz o que ela guarda; sem isso, a barra não aparece.
import { $ } from '../utils/dom.js';
import { hideToast } from './toast.js';

/**
 * @typedef {object} Capture
 * @property {string} placeholder
 * @property {string} [button] o nome do botão que abre o campo no celular
 * @property {string[]} [examples] frases que aparecem ao tocar no campo vazio; tocar numa preenche o campo
 * @property {number} [maxLength]
 * @property {(text: string) => string[]} [preview] o que foi entendido, em pedaços curtos
 * @property {(text: string) => boolean | void} add falso quando não deu para guardar: o texto fica no campo
 * @property {boolean} [isSeries] quem escreve um costuma escrever outro, então o campo continua ativo
 * @property {boolean} [takesLines] várias linhas coladas entram de uma vez
 */

const MAX_LENGTH = 200;
/** No computador, a tela pode guardar um lugar para o campo. Sem ele, o campo fica na barra de baixo. */
export const captureSlot = '<div class="capture-slot" id="capture-slot" data-slot></div>';

/**
 * Um campo de uma linha junta tudo o que é colado. A lista de compras precisa das linhas.
 * @param {ClipboardEvent} event
 * @returns {string} as linhas, que não vão mais para o campo. Vazio quando é uma só, que cola como sempre
 */
export function pastedLines(event) {
  const text = event.clipboardData?.getData('text') || '';
  if (!/\n\s*\S/.test(text.trim())) return '';
  event.preventDefault();
  return text;
}

/** @param {AbortSignal} signal */
export function createCapture(signal) {
  const form = $('#capture');
  const input = $('#capture-text');
  const preview = $('#capture-preview');
  const fade = $('#bottom-fade');
  const opener = $('#capture-open');
  const openerName = $('#capture-open span');
  const home = form.parentElement;
  const isWide = window.matchMedia('(min-width: 992px)');
  /** No celular o campo fica fechado. Abre no toque, e o foco precisa vir junto para o teclado aparecer. */
  const open = () => {
    form.classList.add('is-open');
    input.focus();
  };
  /** O que ficou pela metade em cada tela. */
  const drafts = new Map();
  let screen = '';
  /** @type {Capture | null} */
  let current = null;

  function drawExamples() {
    const examples = !input.value && form.contains(document.activeElement) ? current?.examples || [] : [];
    preview.replaceChildren(
      ...examples.map((text) => {
        const example = document.createElement('button');
        example.type = 'button';
        example.className = 'btn btn-light btn-sm';
        example.textContent = text;
        // Sem isso o toque tira o foco do campo, e o exemplo some antes do clique.
        example.addEventListener('pointerdown', (event) => event.preventDefault());
        example.addEventListener('click', () => {
          input.value = text;
          input.focus();
          drawPreview();
        });
        return example;
      }),
    );
    fade.classList.toggle('is-tall', examples.length > 0);
  }

  function drawPreview() {
    if (!input.value) return drawExamples();
    const chips = (input.value.trim() && current?.preview?.(input.value)) || [];
    preview.replaceChildren(
      ...chips.map((text) => {
        const chip = document.createElement('span');
        chip.textContent = text;
        return chip;
      }),
    );
    fade.classList.toggle('is-tall', chips.length > 0);
  }

  function add(text) {
    if (!text.trim()) return input.focus();
    if (current?.add(text) === false) return;
    input.value = '';
    drawPreview();
    // Quem acabou de escrever já sabe como é: os exemplos voltam só no próximo toque no campo.
    preview.replaceChildren();
    fade.classList.remove('is-tall');
    if (current?.isSeries) input.focus();
  }

  form.addEventListener(
    'submit',
    (event) => {
      event.preventDefault();
      add(input.value);
    },
    { signal },
  );
  input.addEventListener(
    'input',
    () => {
      hideToast();
      drawPreview();
    },
    { signal },
  );
  form.addEventListener('focusin', drawPreview, { signal });
  form.addEventListener(
    'focusout',
    (event) => {
      if (input.value || form.contains(/** @type {Node | null} */ (event.relatedTarget))) return;
      preview.replaceChildren();
      form.classList.remove('is-open');
    },
    { signal },
  );
  opener.addEventListener('click', open, { signal });
  input.addEventListener(
    'paste',
    (event) => {
      const lines = current?.takesLines && pastedLines(event);
      if (lines) add(`${input.value}${lines}`);
    },
    { signal },
  );

  function place() {
    const slot = isWide.matches ? $('#capture-slot') : null;
    if (form.parentElement !== (slot || home)) (slot || home).append(form);
    fade.hidden = !current || Boolean(slot);
  }
  isWide.addEventListener('change', place, { signal });

  return {
    /** @param {string} id @param {Capture | null} [capture] */
    use(id, capture = null) {
      if (id !== screen) {
        drafts.set(screen, input.value);
        input.value = drafts.get(id) || '';
        screen = id;
        form.classList.toggle('is-open', Boolean(input.value));
      }
      current = capture;
      form.hidden = !capture;
      place();
      opener.hidden = !capture;
      if (!capture) return;
      openerName.textContent = capture.button || capture.placeholder;
      input.placeholder = capture.placeholder;
      input.ariaLabel = capture.placeholder;
      input.maxLength = capture.maxLength || MAX_LENGTH;
      drawPreview();
    },
    focus: open,
    clear() {
      input.value = '';
      drawPreview();
    },
    hasText: () => Boolean(input.value),
  };
}
