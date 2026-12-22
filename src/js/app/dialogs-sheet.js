import { prefersReducedMotion } from '../utils/motion.js';
import { settingsView } from './state.js';
import { dlgClose } from './dialogs.js';

// Modal como folha no celular: saída animada e arrastar para fechar
const isSheetViewport = () => window.matchMedia('(width < 900px)').matches;
export function animateSheetExit(dialogEl) {
  if (!isSheetViewport() || prefersReducedMotion(settingsView().look.reduceMotion)) return;
  // O aviso no meio da tela não desce como folha: some junto com a camada escura.
  const sheet = dialogEl.querySelector('.dlg:not(.intro-dialog, .is-alert)');
  if (!sheet || typeof sheet.animate !== 'function') return;
  const rect = sheet.getBoundingClientRect();
  if (!rect.height) return;
  const ghost = document.createElement('div');
  ghost.className = 'dlg-ghost';
  ghost.setAttribute('aria-hidden', 'true');
  ghost.inert = true;
  const backdrop = document.createElement('div');
  backdrop.className = 'dlg-ghost-backdrop';
  const copy = sheet.cloneNode(true);
  copy.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
  copy.classList.remove('is-dragging', 'is-settling');
  copy.style.cssText = `top:${rect.top}px;left:${rect.left}px;width:${rect.width}px;height:${rect.height}px;max-height:none;`;
  ghost.append(backdrop, copy);
  document.body.appendChild(ghost);
  // O menu ☰ sai pelo lado por onde entrou; as folhas descem.
  const away =
    dialogEl.dataset.dialogType === 'nav-menu'
      ? `translateX(${-rect.right}px)`
      : `translateY(${window.innerHeight - rect.top}px)`;
  const timing = { duration: 220, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' };
  const startOpacity = Number.parseFloat(dialogEl.style.getPropertyValue('--sheet-progress')) || 1;
  backdrop.animate([{ opacity: startOpacity }, { opacity: 0 }], { ...timing, easing: 'ease' });
  const slide = copy.animate([{ transform: 'none' }, { transform: away }], timing);
  const cleanup = () => ghost.remove();
  slide.addEventListener('finish', cleanup);
  slide.addEventListener('cancel', cleanup);
  setTimeout(cleanup, 600);
}
// A cópia da folha que acabou de fechar some assim que outra folha abre: sem ela, as duas aparecem juntas na subida.
export function clearSheetGhost() {
  document.querySelectorAll('.dlg-ghost').forEach((ghost) => ghost.remove());
}
export function setupSheetDrag() {
  const CLOSE_DISTANCE = 110;
  const CLOSE_VELOCITY = 0.6;
  let drag = null;
  const interactive = 'button, a, input, select, textarea, label, summary, [role="button"], [contenteditable]';
  const reset = (sheet, dialogEl) => {
    sheet.classList.remove('is-dragging');
    sheet.classList.add('is-settling');
    sheet.style.transform = '';
    dialogEl.style.removeProperty('--sheet-progress');
    setTimeout(() => sheet.classList.remove('is-settling'), 260);
  };
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (drag || !event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
      if (!(event.target instanceof Element) || !isSheetViewport()) return;
      const dialogEl = event.target.closest('#dlg');
      const sheet = dialogEl?.querySelector('.dlg:not(.intro-dialog, .is-alert)');
      if (!dialogEl || !sheet || !sheet.contains(event.target)) return;
      const onHandle = Boolean(event.target.closest('.dlg-handle'));
      const head = event.target.closest('.head');
      const onHead = Boolean(head) && head === sheet.querySelector('.head') && !event.target.closest(interactive);
      if (!onHandle && !onHead) return;
      drag = {
        sheet,
        dialogEl,
        pointerId: event.pointerId,
        startY: event.clientY,
        lastY: event.clientY,
        lastTime: event.timeStamp,
        velocity: 0,
        offset: 0,
        height: sheet.offsetHeight || 1,
      };
    },
    { passive: true },
  );
  document.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const offset = Math.max(0, event.clientY - drag.startY);
    const elapsed = event.timeStamp - drag.lastTime;
    if (elapsed > 0) drag.velocity = (event.clientY - drag.lastY) / elapsed;
    drag.lastY = event.clientY;
    drag.lastTime = event.timeStamp;
    drag.offset = offset;
    if (offset > 4) drag.sheet.classList.add('is-dragging');
    drag.sheet.style.transform = `translateY(${offset}px)`;
    drag.dialogEl.style.setProperty('--sheet-progress', String(Math.max(0.15, 1 - offset / drag.height)));
  });
  const finish = (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const { sheet, dialogEl, offset, velocity } = drag;
    drag = null;
    if (offset <= 4) {
      sheet.style.transform = '';
      sheet.classList.remove('is-dragging');
      return;
    }
    const shouldClose = event.type === 'pointerup' && (offset > CLOSE_DISTANCE || velocity > CLOSE_VELOCITY);
    if (!shouldClose) {
      reset(sheet, dialogEl);
      return;
    }
    dlgClose();
    // Se o fechamento foi barrado (ex.: confirmação de descarte), a folha volta para o lugar.
    if (sheet.isConnected && document.getElementById('dlg')?.contains(sheet)) reset(sheet, dialogEl);
  };
  const cancelDrag = () => {
    if (!drag) return;
    const { sheet, dialogEl } = drag;
    drag = null;
    reset(sheet, dialogEl);
  };
  document.addEventListener('pointerup', finish);
  document.addEventListener('pointercancel', finish);
  document.addEventListener('lostpointercapture', finish);
  window.addEventListener('blur', cancelDrag);
}
