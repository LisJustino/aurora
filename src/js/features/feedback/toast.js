import { h } from '../../utils/dom.js';
import { icon } from '../../utils/icons.js';

const TONES = new Set(['action', 'error', 'info', 'success', 'warning']);

export function createToastController({ readToast, writeToast, getContext, getOverride, normalizeMessage }) {
  let timeoutId = null;
  let expiresAt = 0;
  let duration = 0;
  // A posição (topo ou base) é decidida quando o aviso aparece e não muda até ele sumir, para ele não pular de lugar quando um diálogo ou menu fecha.
  let placedTop = null;

  function render() {
    let element = document.getElementById('toast');
    const toast = readToast();
    if (!toast) {
      element?.remove();
      placedTop = null;
      return;
    }
    if (!element) {
      element = document.createElement('div');
      element.id = 'toast';
      element.className = 'toast';
      // Aviso na camada de cima do navegador: sem isso, um diálogo aberto o esconde.
      element.setAttribute('popover', 'manual');
      document.body.appendChild(element);
    }
    const icons = { success: 'check', warning: 'alert', error: 'alert', action: 'repeat', info: 'info' };
    if (placedTop === null) placedTop = Boolean(getContext().top);
    element.className = `toast toast-${toast.tone}${placedTop ? ' toast-top' : ''}`;
    element.setAttribute('role', toast.tone === 'error' ? 'alert' : 'status');
    const message = typeof toast.msg === 'string' ? normalizeMessage(toast.msg) : toast.msg;
    element.innerHTML = h`<span class="toast-icon" aria-hidden="true">${icon(icons[toast.tone], 18)}</span><span
        class="toast-content"><span
        class="toast-message">${message}</span>${toast.details ? h`<details><summary>Ver detalhes</summary><span>${toast.details}</span></details>` : ''}</span>${
          toast.undo
            ? h`<button
        data-action="undo">Desfazer</button>`
            : ''
        }<i class="toast-timer" aria-hidden="true"></i>`.s;
    try {
      if (element.showPopover && !element.matches(':popover-open')) element.showPopover();
    } catch {
      /* navegador sem suporte: o aviso segue como antes */
    }
    const timer = element.querySelector('.toast-timer');
    timer.hidden = !expiresAt;
    timer.style.animationDuration = `${duration}ms`;
    timer.style.animationDelay = `${Math.min(0, expiresAt - Date.now() - duration)}ms`;
    element.querySelector('details')?.addEventListener('toggle', (event) => {
      if (event.currentTarget.open) {
        clearTimeout(timeoutId);
        expiresAt = 0;
        timer.hidden = true;
      }
    });
  }

  function show(msg, tone, undo, minDuration) {
    if (!TONES.has(tone)) throw new TypeError(`Tom de toast inválido: ${tone}`);
    const override = getOverride();
    let details = '';
    if (override) {
      msg = typeof override === 'string' ? override : override.message;
      details = typeof override === 'string' ? '' : override.details;
      tone = 'error';
      undo = null;
    }
    clearTimeout(timeoutId);
    placedTop = null;
    // Recado comprido fica mais tempo: cerca de 80 ms por letra, até 20 s.
    const reading = typeof msg === 'string' ? Math.min(20000, msg.length * 80) : 0;
    duration = Math.max(minDuration ?? (undo ? 9000 : 5000), reading);
    expiresAt = Date.now() + duration;
    writeToast({ msg, undo, tone, details });
    timeoutId = setTimeout(() => {
      writeToast(null);
      render();
    }, duration);
    render();
  }

  function clear() {
    clearTimeout(timeoutId);
    timeoutId = null;
    expiresAt = 0;
    duration = 0;
    writeToast(null);
    render();
  }

  return { clear, render, show };
}
