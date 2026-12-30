import Offcanvas from 'bootstrap/js/dist/offcanvas';
import { confirmInModal } from '../ui/confirm.js';
import { iconButton } from '../ui/controls.js';
import { whenPicked } from '../ui/native-picker.js';
import { $, h } from '../utils/dom.js';
import { patch } from '../utils/patch.js';

const frame = `<div class="offcanvas offcanvas-bottom sheet" tabindex="-1" aria-labelledby="sheet-title">
  <div class="sheet-body"></div></div>`;

/**
 * @typedef {object} SheetContent
 * @property {() => any} draw HTML da folha, com um título de id `sheet-title`. Vazio fecha a folha
 * @property {Record<string, (data: DOMStringMap, button: HTMLElement) => void>} [actions] toques, por `data-action`
 * @property {Record<string, (input: HTMLInputElement) => void>} [changes] campos que mudaram, pelo `name`
 * @property {Record<string, (input: HTMLInputElement) => void>} [inputs] campos enquanto a pessoa escreve
 * @property {(body: HTMLElement, signal: AbortSignal) => void} [onOpen] para o que não é toque nem campo
 * @property {(href: string) => void} [onLink]
 * @property {() => void} [onClose]
 * @property {boolean} [isAside] abre ao lado, sem cobrir nem travar a tela
 *
 * @typedef {object} Sheet
 * @property {() => void} redraw
 * @property {() => Promise<void>} close
 * @property {(selector: string) => void} focus
 */

/** O começo de toda folha: o que ela é e o botão de fechar. */
export const sheetHead = (label, className = '') =>
  h`<div class="sheet-head">${hasBack && iconButton({ title: 'Voltar', icon: 'arrow-left', data: { action: 'back-sheet' } })}<p class="${className}">${label}</p>${iconButton({ title: 'Fechar', icon: 'x-lg', data: { action: 'close-sheet' } })}</div>`;

/** Para onde a próxima folha volta, e se a que está sendo desenhada mostra a seta. */
let nextBack = null;
let hasBack = false;

/** A folha que `open` abrir ganha a seta de voltar. @param {() => void} back @param {() => void} open */
export function withBack(back, open) {
  nextBack = back;
  open();
  nextBack = null;
}

const KEYBOARD = 100;
const GRAB = 72;
const DROP = 90;

/** Puxar a folha pelo topo, onde está o traço, fecha. */
function closeOnPull(sheet, offcanvas, signal) {
  let start = null;
  let distance = 0;
  sheet.addEventListener(
    'touchstart',
    (event) => {
      const [touch] = event.touches;
      const isTop = touch.clientY - sheet.getBoundingClientRect().top < GRAB;
      start = isTop && !event.target.closest('button, a, input, select') ? touch.clientY : null;
      distance = 0;
    },
    { signal, passive: true },
  );
  sheet.addEventListener(
    'touchmove',
    (event) => {
      if (start === null) return;
      event.preventDefault();
      distance = Math.max(0, event.touches[0].clientY - start);
      sheet.style.translate = `0 ${distance}px`;
    },
    { signal, passive: false },
  );
  const finish = () => {
    if (start === null) return;
    start = null;
    if (distance > DROP) offcanvas.hide();
    else sheet.style.translate = '';
  };
  sheet.addEventListener('touchend', finish, { signal });
  sheet.addEventListener('touchcancel', finish, { signal });
}

/** Com o teclado aberto, o que há na folha fica acima dele. */
function followKeyboard(sheet, signal) {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const place = () => {
    const covered = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
    sheet.style.setProperty('--keyboard', `${Math.round(covered)}px`);
    sheet.classList.toggle('has-keyboard', covered > KEYBOARD);
  };
  viewport.addEventListener('resize', place, { signal });
  viewport.addEventListener('scroll', place, { signal });
}

/** No Android, o gesto de voltar fecha a folha em vez de sair da tela. */
function closeOnBack(offcanvas, signal) {
  if (!('CloseWatcher' in window)) return;
  const watcher = new window.CloseWatcher();
  watcher.addEventListener('close', () => offcanvas.hide());
  signal.addEventListener('abort', () => watcher.destroy());
}

/** Onde o campo não cresce sozinho, como em Safari mais antigo, o nome comprido apareceria cortado. */
function fitTitle(body) {
  const field = $('.title-field', body);
  if (!field || window.CSS.supports('field-sizing', 'content')) return;
  field.style.height = 'auto';
  field.style.height = `${field.scrollHeight}px`;
}

/** O valor fica todo marcado: quem começa a digitar troca o que havia, em vez de acrescentar números no fim. */
function selectAmounts(sheet) {
  const isAmount = ({ target }) => target.matches('.amount-field input');
  const select = (event) => isAmount(event) && event.target.select();
  sheet.addEventListener('focusin', select);
  sheet.addEventListener('click', select);
  // Ao soltar o toque, o Safari põe o cursor no fim e desmarca o valor.
  sheet.addEventListener('mouseup', (event) => isAmount(event) && event.preventDefault());
}

/** A janela que pergunta antes de apagar ou tirar, com o nome do que vai embora. */
function askToRemove(sheet, button) {
  const label = button.textContent.trim();
  const name = $('textarea.title-field', sheet)?.value || $('h2:not(.visually-hidden)', sheet)?.textContent;
  return confirmInModal(sheet, {
    title: `${label}?`,
    text: name?.trim(),
    yes: `Sim, ${label.startsWith('Tirar') ? 'tirar' : 'apagar'}`,
  });
}

/** Os toques: em link, em botão que apaga, que pergunta antes, e em qualquer outro, pelo `data-action`. */
function listenToTaps(sheet, { actions, onLink, signal }) {
  const run = (button) => actions[button.dataset.action]?.(button.dataset, button);
  async function askAndRun(button) {
    if ((await askToRemove(sheet, button)) && !signal.aborted) run(button);
    else button.focus({ preventScroll: true });
  }
  sheet.addEventListener('click', (event) => {
    // Quem toca duas vezes em Salvar acerta a folha de novo enquanto ela fecha: sem isto, grava em dobro.
    if (sheet.matches('.hiding')) return event.preventDefault();
    const link = event.target.closest('a[data-link]');
    if (link && onLink) {
      event.preventDefault();
      return onLink(link.href);
    }
    const button = event.target.closest('[data-action]');
    if (button?.matches('.option-button.is-danger') && !button.dataset.asks) askAndRun(button);
    else if (button) run(button);
  });
}

/** Os campos: o que a pessoa escreve, o que ela escolhe e o Enter, que confirma. */
function listenToFields(sheet, { actions, changes, inputs }) {
  const commit = (input) => {
    const { pick, key = 'value' } = input.dataset;
    if (pick) actions[pick]?.({ ...input.dataset, [key]: input.value }, input);
    else changes[input.name]?.(input);
  };
  sheet.addEventListener(
    'change',
    (event) => !event.target.closest('[data-slot]') && whenPicked(event.target, () => commit(event.target)),
  );
  sheet.addEventListener('input', (event) => {
    inputs[event.target.name]?.(event.target);
    fitTitle(sheet);
  });
  sheet.addEventListener('keydown', (event) => {
    // Num texto comprido, Enter pula a linha. No nome, que é de uma linha só, ele confirma.
    if (event.key !== 'Enter' || event.isComposing || !event.target.matches('input, .title-field')) return;
    // O campo de escrever tem o próprio formulário.
    if (event.target.closest('[data-slot]')) return;
    event.preventDefault();
    if (event.target.matches('.title-field')) event.target.blur();
    else commit(event.target);
  });
}

/** Depois de fechar, o foco volta para onde estava ou, se aquilo saiu da tela, para o título. */
function giveFocusBack(opener) {
  if (document.activeElement !== document.body) return;
  // No Safari, tocar num botão não leva o foco até ele, e quem abriu seria a página inteira.
  const isVisible = opener !== document.body && opener?.isConnected && opener.getClientRects().length > 0;
  (isVisible ? opener : $('main h1'))?.focus({ preventScroll: true });
}

/**
 * Abre uma folha. O que muda nela já vale, então fechar não pergunta nada.
 * @param {SheetContent} content
 * @returns {Sheet}
 */
export function openSheet({ draw, actions = {}, changes = {}, inputs = {}, onOpen, onLink, onClose, isAside }) {
  const controller = new AbortController();
  const { signal } = controller;
  const back = nextBack;
  nextBack = null;
  const opener = document.activeElement;
  const holder = document.createElement('div');
  holder.innerHTML = frame;
  const sheet = holder.firstElementChild;
  const body = sheet.firstElementChild;
  sheet.classList.toggle('is-aside', Boolean(isAside));
  document.body.append(sheet);
  // Quem trava a página é o CSS. O Bootstrap tiraria a barra de rolagem e empurraria a página para o lado.
  const offcanvas = new Offcanvas(sheet, { scroll: true, backdrop: !isAside });
  const closed = new Promise((resolve) => {
    sheet.addEventListener('hidden.bs.offcanvas', () => {
      controller.abort();
      offcanvas.dispose();
      sheet.remove();
      giveFocusBack(opener);
      onClose?.();
      resolve();
    });
  });

  function redraw() {
    if (signal.aborted) return;
    hasBack = Boolean(back);
    const html = draw();
    hasBack = false;
    if (!html) return offcanvas.hide();
    const hadFocus = body.contains(document.activeElement);
    patch(body, html);
    fitTitle(body);
    if (hadFocus && !body.contains(document.activeElement)) sheet.focus({ preventScroll: true });
  }

  const sheetActions = {
    'close-sheet': () => offcanvas.hide(),
    'back-sheet'() {
      closed.then(back);
      offcanvas.hide();
    },
  };
  listenToTaps(sheet, { actions: { ...actions, ...sheetActions }, onLink, signal });
  listenToFields(sheet, { actions, changes, inputs });
  selectAmounts(sheet);
  // No iPhone, tocar fora não tira o foco do campo. Sem isto, o que foi escrito por último se perderia.
  sheet.addEventListener('hide.bs.offcanvas', () => {
    if (sheet.contains(document.activeElement)) document.activeElement.blur();
  });
  // Ao acabar de abrir, o Bootstrap leva o foco para a folha. Quem já tocou num campo continua nele.
  const keepField = ({ relatedTarget }) => {
    if (body.contains(relatedTarget)) relatedTarget.focus({ preventScroll: true });
  };
  sheet.addEventListener('focus', keepField);
  sheet.addEventListener('shown.bs.offcanvas', () => sheet.removeEventListener('focus', keepField));
  followKeyboard(sheet, signal);
  onOpen?.(body, signal);

  redraw();
  offcanvas.show();
  // Ao lado, o resto da tela continua valendo para o leitor de tela.
  if (isAside) sheet.removeAttribute('aria-modal');
  closeOnBack(offcanvas, signal);
  closeOnPull(sheet, offcanvas, signal);
  return {
    redraw,
    close() {
      if (!signal.aborted) offcanvas.hide();
      return closed;
    },
    focus: (selector) => $(selector, body)?.focus({ preventScroll: true }),
  };
}

/**
 * Folha com uma pergunta. Devolve o `value` do botão tocado, ou vazio se ela foi fechada.
 * @param {{ label: string, title: string, text: string, options: { value: string, title: string, kind?: string }[] }} question
 * @returns {Promise<string>}
 */
export function askInSheet({ label, title, text, options }) {
  return new Promise((resolve) => {
    let answer = '';
    const sheet = openSheet({
      draw: () => h`${sheetHead(label)}<h2 id="sheet-title">${title}</h2><p class="lead">${text}</p>
        <div class="sheet-options">${options.map(
          ({ value, title: name, kind = 'light' }) =>
            h`<button class="btn btn-${kind} btn-lg btn-block" type="button" data-action="answer" data-value="${value}">${name}</button>`,
        )}</div>`,
      actions: {
        answer({ value }) {
          answer = value;
          sheet.close();
        },
      },
      onClose: () => resolve(answer),
    });
  });
}
