import { $, h } from '../utils/dom.js';
import { morphHtml } from '../utils/dom-morph.js';
import { icon } from '../utils/icons.js';
import { getPageScrollPosition, lockPageScroll } from '../utils/scroll-lock.js';
import { getReleaseNotes } from '../features/release-notes.js';
import { finishOnboard } from './actions.js';
import { DLG } from './onboarding.js';
import { applyTheme, describeDialogOpener, render, restoreDialogOpener } from './render.js';
import { toast } from './samples-backup.js';
import { maybeOpenReleaseNotes } from './startup.js';
import { S, toastController, ui } from './state.js';
import { animateSheetExit, setupSheetDrag } from './dialogs-sheet.js';

// Diálogos: abrir, fechar, confirmar e montar o modal. Cada grupo de diálogos fica no seu arquivo dialogs-*.js.

export {
  dlgTaskBulk,
  reviewBulkTasks,
  applyBulkTasks,
  dlgHabitBulk,
  reviewBulkHabits,
  applyBulkHabits,
} from './dialogs-bulk.js';
export {
  dlgTask,
  saveCycleLogDay,
  dlgCycleLog,
  dlgCyclePeriod,
  dlgCycleReport,
  dlgHabitEdit,
  updateWaterSuggestionWeight,
} from './dialogs-items.js';
export {
  currentCaptureExamples,
  dlgCapture,
  dlgTomorrowPick,
  dlgHomeArrange,
  dlgDiaryList,
  dlgPomodoro,
  dlgHabitsPause,
  globalSearchResults,
  dlgSearch,
  dlgWipe,
  dlgWipeComplete,
} from './dialogs-search.js';

// Diálogos
function profileSetupDraft() {
  return {
    step: 0,
    needs: [],
    theme: S.settings.theme,
    originalAreas: { ...S.settings.areas },
    areas: { ...S.settings.areas },
    areaOverrides: {},
  };
}
export function profileSetupComplete() {
  return S.settings.onboardingComplete;
}
export function openProfileSetup() {
  if (profileSetupComplete() || ui.dlg?.type === 'onboard') return;
  ui.returnDialog = null;
  ui.dlg = createDialog('onboard', profileSetupDraft());
  render();
}
export const NON_EDITABLE_DIALOGS = new Set([
  // Escolher o que fica para amanhã: marcar caixas não é um rascunho a proteger.
  'tomorrow-pick',
  'home-arrange',
  'diary-list',
  'pomodoro',
  'habits-pause',
  'action-confirm',
  'account-delete',
  'acctdelete',
  'area-tutorial',
  'confirmation',
  'cycle-report',
  'discard',
  'export',
  'habit-other-day',
  'import',
  'installment-summary',
  'onboard',
  'recurlist',
  'release-notes',
  'search',
  'txdel',
  'wipe',
  'wipe-complete',
]);
export function dialogTracksDirty(dialog) {
  return Boolean(dialog && !NON_EDITABLE_DIALOGS.has(dialog.type));
}
export function createDialog(type, d) {
  return { type, d, dirty: false, initial: JSON.stringify(d) };
}
export function dialogDraftSnapshot(draft) {
  const value = { ...draft };
  ['confirm', 'confirmClear', 'confirmDel', 'error', 'step'].forEach((key) => {
    delete value[key];
  });
  return JSON.stringify(value);
}
export function askDiscardDialog(next = null, onDiscard = null) {
  const previous = ui.dlg;
  ui.dlgPending = { previous, next, onDiscard };
  ui.dlg = createDialog('discard', {});
  render();
}
export const dlgOpen = (type, d = {}) => {
  const next = createDialog(type, d);
  if (dialogTracksDirty(ui.dlg) && ui.dlg.dirty) {
    askDiscardDialog(next);
    return;
  }
  ui.dlg = next;
  // Avisos de confirmação (sem "Desfazer") escondem o título e os campos do diálogo; saem quando um diálogo abre.
  if (ui.toast && !ui.toast.undo && ['success', 'info'].includes(ui.toast.tone)) {
    toastController.clear();
  }
  render();
};
export function confirmInDialog(message) {
  if (ui.confirmResolver) {
    console.error('Aurora: já existe uma confirmação pendente.');
    return Promise.resolve(false);
  }
  if (dialogTracksDirty(ui.dlg) && ui.dlg.dirty) {
    console.error('Aurora: não é possível abrir uma confirmação durante uma edição pendente.');
    toast('Salve ou feche a edição antes de confirmar esta ação.', 'info');
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    ui.confirmPrevious = ui.dlg;
    ui.confirmResolver = resolve;
    ui.dlg = createDialog('confirmation', { message });
    render();
  });
}
export function settleDialogConfirmation(confirmed) {
  const resolve = ui.confirmResolver;
  if (!resolve) return;
  ui.confirmResolver = null;
  ui.dlg = ui.confirmPrevious;
  ui.confirmPrevious = null;
  ui.dlgPending = null;
  render();
  resolve(confirmed);
}
export const CONFIRMABLE_ACTIONS = new Set([
  'annual-goal-delete',
  'appearance-reset',
  'clear-sample',
  'del-task',
  'cyc-clear',
  'cycle-clear-all',
  'cyc-period-delete',
  'goal-del',
  'habit-delete',
  'menu-reset',
  'planning-list-delete',
  'trash-delete-permanent',
  'trash-empty',
  'trash-restore-all',
]);
export function requestActionConfirmation(action, data, title, message, confirmLabel = 'Confirmar') {
  if (!CONFIRMABLE_ACTIONS.has(action)) {
    console.error('Aurora: ação sem confirmação configurada.', action);
    toast('Não foi possível confirmar esta ação.', 'info');
    return;
  }
  ui.confirmPrevious = ui.dlg && !ui.dlg.dirty ? ui.dlg : null;
  dlgOpen('action-confirm', { action, data, title, message, confirmLabel });
}
export const dlgKeepEditing = () => {
  if (ui.dlg?.type !== 'discard' || !ui.dlgPending) return;
  ui.dlg = ui.dlgPending.previous;
  ui.dlgPending = null;
  render();
};
export const dlgDiscardChanges = () => {
  if (ui.dlg?.type !== 'discard') return;
  const pending = ui.dlgPending;
  ui.dlg = pending?.next || null;
  if (pending?.previous?.type === 'onboard') ui.returnDialog = null;
  ui.dlgPending = null;
  render();
  if (pending?.onDiscard) pending.onDiscard();
};
export const dlgClose = () => {
  if (ui.dlg?.type === 'account-delete' && ui.dlg.d.pending) return;
  if (ui.dlg?.type === 'category-new' && ui.dlg.d.fromTransaction) {
    const returnToTransaction = () => {
      const previous = ui.categoryReturnDialog;
      ui.categoryReturnDialog = null;
      ui.dlg = previous?.type === 'tx' ? previous : null;
      render();
    };
    if (ui.dlg.dirty) {
      askDiscardDialog(null, returnToTransaction);
      return;
    }
    returnToTransaction();
    return;
  }
  if (dialogTracksDirty(ui.dlg) && ui.dlg.dirty) {
    askDiscardDialog();
    return;
  }
  if (ui.dlg?.type === 'onboard') {
    finishOnboard(true);
    return;
  }
  if (ui.dlg?.type === 'area-tutorial') {
    const afterOnboarding = ui.dlg.d.afterOnboarding === true;
    ui.dlg = null;
    ui.dlgPending = null;
    render();
    if (afterOnboarding) void maybeOpenReleaseNotes();
    return;
  }
  if (ui.dlg?.type === 'confirmation') {
    settleDialogConfirmation(false);
    return;
  }
  if (ui.dlg?.type === 'action-confirm') {
    ui.dlg = ui.confirmPrevious;
    ui.confirmPrevious = null;
    render();
    return;
  }
  if (ui.dlg?.type === 'discard') {
    dlgKeepEditing();
    return;
  }
  ui.dlg = null;
  ui.dlgPending = null;
  render();
};
export const setPath = (o, p, v) => {
  const ks = p.split('.');
  const last = ks.pop();
  const t = ks.reduce((a, k) => a[k], o);
  t[last] = v;
};
export const dlgField = (label, inner, cls = '') =>
  h`<label class="f ${cls}"><span class="f-label">${label}</span>${inner}</label>`;
export const dlgWrap = (body, foot, bodyClass = '') =>
  h`<div class="dlg-body ${bodyClass}">${body}</div><div class="dlg-foot">${foot}</div>`;
export const closeBtn = h`<button type="button" class="ibtn dlg-close" data-action="dlg-close"
  aria-label="Fechar">${icon('close', 20)}</button>`;

export function dlgActionConfirm() {
  const d = ui.dlg.d;
  return dlgWrap(
    h`<div class="head confirmation-heading"><span class="confirmation-mark"
      aria-hidden="true">${icon('alert', 22)}</span><div><p class="confirmation-eyebrow">Confirmação necessária</p><h2
      id="dt">${d.title}</h2></div>${closeBtn}</div>
    <p class="confirmation-copy">${d.message}</p>
    <aside class="confirmation-note"
      role="alert">${icon('alert', 18)}<span><b>A ação só será executada depois que você confirmar.</b></span></aside>`,
    h`<button type="button" class="btn back" data-action="action-confirm-cancel">Cancelar</button><button type="button"
      class="btn danger" data-action="action-confirm-accept">${d.confirmLabel}</button>`,
  );
}
export function dlgConfirmation() {
  const d = ui.dlg.d;
  return dlgWrap(
    h`<div class="head confirmation-heading"><span class="confirmation-mark"
      aria-hidden="true">${icon('alert', 22)}</span><div><p class="confirmation-eyebrow">Confirmação necessária</p><h2
      id="dt">Continuar?</h2></div>${closeBtn}</div>
    <p class="confirmation-copy">${d.message}</p>`,
    h`<button type="button" class="btn back" data-action="confirmation-cancel">Cancelar</button><button type="button"
      class="btn primary" data-action="confirmation-accept">Continuar</button>`,
  );
}
export function dlgReleaseNotes() {
  const notes = getReleaseNotes();
  if (!notes) {
    return dlgWrap(
      h`<div class="head head-nowrap"><h2 id="dt">Novidades</h2>${closeBtn}</div><p
        class="muted">Você já está usando a versão mais recente do Aurora.</p>`,
      h`<button type="button" class="btn primary" data-action="dlg-close">Fechar</button>`,
    );
  }
  return dlgWrap(
    h`<div class="head release-notes-head"><span class="release-notes-mark"
      aria-hidden="true">${icon('sparkles', 20)}</span><div class="release-notes-heading"><p
      class="release-notes-version">Novidades${notes.dateLabel ? ` · ${notes.dateLabel}` : ''}</p><h2
      id="dt">${notes.title}</h2></div>${closeBtn}</div>
    <p class="release-notes-intro">${notes.intro}</p>
    <ul class="release-notes-list">${notes.items.map(
      (item) => h`<li class="release-notes-item"><span class="release-notes-item-icon"
        aria-hidden="true">${icon(item.icon || 'sparkles', 18)}</span><div class="release-notes-item-copy"><div
        class="release-notes-item-head"><strong>${item.title}</strong>${
          item.badge
            ? h`<span
        class="release-notes-badge is-${item.tone || 'new'}">${item.badge}</span>`
            : ''
        }</div>${item.description ? h`<p>${item.description}</p>` : ''}</div></li>`,
    )}</ul>`,
    h`<button type="button" class="btn primary" data-action="dlg-close">Entendi</button>`,
    'release-notes-dialog',
  );
}

/* Ajusta a camada do diálogo à área visível quando o teclado está aberto.
   Sem teclado ela ocupa a tela toda (inset: 0), sem depender de visualViewport. Com teclado, só a altura e o topo
   seguem a área visível; a largura nunca muda (o deslocamento horizontal do iOS fazia o painel andar para os lados),
   e as mudanças são agrupadas para o painel não acompanhar a animação do teclado quadro a quadro. */
let fitTimer = 0;
export let releaseDialogScroll = null;
let dialogHistoryEntry = false;
let dialogHistoryScrollPosition = null;
function restoreDialogHistoryScroll(position) {
  if (!position) return;
  requestAnimationFrame(() => {
    window.scrollTo({ left: position.left, top: position.top, behavior: 'instant' });
  });
}
function applyFitDlg() {
  const el = $('#dlg'),
    v = window.visualViewport;
  if (!el) return;
  const keyboard = v && window.innerHeight - v.height > 120;
  el.classList.toggle('is-keyboard-open', Boolean(keyboard));
  if (!keyboard) {
    Object.assign(el.style, { inset: '0', left: '', right: '', top: '', width: '', height: '' });
    el.style.removeProperty('--dialog-available-height');
    return;
  }
  const height = Math.round(v.height);
  Object.assign(el.style, {
    inset: 'auto',
    left: '0',
    right: '0',
    width: 'auto',
    top: `${Math.max(0, Math.round(v.offsetTop))}px`,
    height: `${height}px`,
  });
  el.style.setProperty('--dialog-available-height', `${height}px`);
}
function fitDlg() {
  applyFitDlg();
}
function fitDlgSoon() {
  clearTimeout(fitTimer);
  fitTimer = setTimeout(() => {
    applyFitDlg();
    keepKeyboardControlVisible();
  }, 90);
}
let keyboardFocusTarget = null;
function keepKeyboardControlVisible() {
  const viewport = window.visualViewport;
  const target = keyboardFocusTarget;
  if (!viewport || !target?.isConnected || window.innerHeight - viewport.height <= 120) return;
  requestAnimationFrame(() => {
    if (!target.isConnected) return;
    const body = target.closest('#dlg .dlg-body');
    if (!body) return;
    const bounds = target.getBoundingClientRect();
    const bodyBounds = body.getBoundingClientRect();
    const top = Math.max(bodyBounds.top, viewport.offsetTop) + 12;
    const bottom = Math.min(bodyBounds.bottom, viewport.offsetTop + viewport.height) - 16;
    if (bounds.top < top) body.scrollTop += bounds.top - top;
    else if (bounds.bottom > bottom) body.scrollTop += bounds.bottom - bottom;
  });
}
/* O diálogo é redesenhado a cada mudança de estado. Para a pessoa continuar no mesmo campo, guardamos qual era
   (por id, data-dlg, ação, name e posição) e onde estava o cursor, e voltamos a ele depois do redesenho. */
const DIALOG_FOCUSABLE = 'input, select, textarea, button, summary, [tabindex]:not([tabindex="-1"])';
function dialogFocusSnapshot(root, active) {
  if (!active || active.classList.contains('dlg')) return null;
  let caret = null;
  try {
    if (typeof active.selectionStart === 'number')
      caret = { start: active.selectionStart, end: active.selectionEnd, dir: active.selectionDirection };
  } catch (e) {
    caret = null;
  }
  return {
    id: active.id,
    data: active.dataset.dlg,
    action: active.dataset.action,
    v: active.dataset.v,
    c: active.dataset.c,
    name: active.getAttribute('name'),
    value: active.matches('input[type="radio"], input[type="checkbox"]') ? active.value : null,
    tag: active.tagName,
    type: active.type,
    index: [...root.querySelectorAll(DIALOG_FOCUSABLE)].indexOf(active),
    caret,
  };
}
function findDialogFocusTarget(root, snap) {
  const esc = (value) => CSS.escape(String(value));
  const valueSel = snap.value != null ? `[value="${esc(snap.value)}"]` : '';
  const byId = snap.id ? document.getElementById(snap.id) : null;
  if (byId && root.contains(byId)) return byId;
  const byData = snap.data ? root.querySelector(`[data-dlg="${esc(snap.data)}"]${valueSel}`) : null;
  if (byData) return byData;
  const byAction = snap.action
    ? root.querySelector(
        `[data-action="${esc(snap.action)}"]${snap.v ? `[data-v="${esc(snap.v)}"]` : ''}${snap.c ? `[data-c="${esc(snap.c)}"]` : ''}`,
      )
    : null;
  if (byAction) return byAction;
  const byName = snap.name
    ? root.querySelector(`${snap.tag.toLowerCase()}[name="${esc(snap.name)}"]${valueSel}`)
    : null;
  if (byName) return byName;
  const sameSlot = snap.index >= 0 ? root.querySelectorAll(DIALOG_FOCUSABLE)[snap.index] : null;
  return sameSlot && sameSlot.tagName === snap.tag && sameSlot.type === snap.type ? sameSlot : null;
}
export function renderDialog() {
  let el = $('#dlg');
  if (ui.dlg && ui.dlg.type === 'onboard' && profileSetupComplete()) ui.dlg = null;
  if (!ui.dlg) {
    if (dialogHistoryEntry) {
      dialogHistoryEntry = false;
      const scrollPosition = dialogHistoryScrollPosition;
      dialogHistoryScrollPosition = null;
      if (scrollPosition) {
        window.addEventListener('popstate', () => restoreDialogHistoryScroll(scrollPosition), { once: true });
      }
      history.back();
    }
    if (el) {
      animateSheetExit(el);
      if (el instanceof HTMLDialogElement && el.open) el.close();
      el.remove();
      $('#app').inert = false;
      const lf = ui.lastFocus;
      ui.lastFocus = null;
      restoreDialogOpener(lf);
    }
    releaseDialogScroll?.();
    releaseDialogScroll = null;
    return;
  }
  if (!dialogHistoryEntry) {
    const state = history.state && typeof history.state === 'object' ? history.state : {};
    dialogHistoryScrollPosition = getPageScrollPosition();
    history.pushState({ ...state, auroraDialog: true }, '', location.href);
    dialogHistoryEntry = true;
  }
  const isIntro = ui.dlg.type === 'intro',
    isCycleLog = ui.dlg.type === 'cycle-log';
  const isCyclePeriod = ui.dlg.type === 'cycle-period';
  const opening = !el,
    typeChanged = Boolean(el && el.dataset.dialogType !== ui.dlg.type);
  const af =
    !opening && !typeChanged && document.activeElement && document.activeElement.closest('#dlg')
      ? document.activeElement
      : null;
  const afSel = af ? dialogFocusSnapshot(el, af) : null;
  const prevScroll = !opening ? (el.querySelector('.dlg-body') || {}).scrollTop : 0;
  const prevDetails =
    !opening && !typeChanged && !isCycleLog ? [...el.querySelectorAll('details')].map((item) => item.open) : null;
  if (opening) {
    if (!ui.lastFocus) ui.lastFocus = describeDialogOpener(document.activeElement);
    el = document.createElement('dialog');
    el.id = 'dlg';
    el.className = 'dlg-back is-opening';
    el.addEventListener('cancel', (event) => {
      event.preventDefault();
      if (ui.dlg) dlgClose();
    });
    setTimeout(() => el.classList.remove('is-opening'), 500);
    document.body.appendChild(el);
    if (!releaseDialogScroll) releaseDialogScroll = lockPageScroll();
  }
  el.classList.toggle('is-intro', isIntro);
  el.dataset.route = ui.route;
  // Pomodoro ocupa a tela inteira.
  el.classList.toggle('is-fullscreen', ui.dlg.type === 'pomodoro');
  fitDlg();
  const isCardAccount = ui.dlg.type === 'account' && ui.dlg.d?.type === 'credit';
  const dialogHtml = `<div
    class="dlg${isIntro ? ' intro-dialog' : ''}${isCycleLog ? ' cycle-log-dialog' : ''}${isCyclePeriod ? ' cycle-period-dialog' : ''}${isCardAccount ? ' card-account-dialog' : ''}"
    tabindex="-1"><span class="dlg-handle" aria-hidden="true"></span>${DLG[ui.dlg.type]().s}</div>`;
  morphHtml(el, dialogHtml, { forceReplace: opening || typeChanged });
  if (el.querySelector('#dt')) {
    el.setAttribute('aria-labelledby', 'dt');
    el.removeAttribute('aria-label');
  } else {
    el.removeAttribute('aria-labelledby');
    el.setAttribute('aria-label', 'Diálogo do Aurora');
  }
  if (!el.open) el.showModal();
  el.dataset.dialogType = ui.dlg.type;
  $('#app').inert = true;
  // Seções recolhíveis (ex.: "Adicionar notas") mantêm o que a pessoa abriu ou fechou; senão a altura muda e o conteúdo pula.
  if (prevDetails) {
    const items = el.querySelectorAll('details');
    if (items.length === prevDetails.length)
      items.forEach((item, index) => {
        item.open = prevDetails[index];
      });
  }
  const body = el.querySelector('.dlg-body');
  if (body && prevScroll) body.scrollTop = prevScroll;
  applyTheme(ui.dlg.type === 'onboard' ? ui.dlg.d.theme : undefined);
  const dialogRoot = el.querySelector('.dlg');
  let target = afSel ? findDialogFocusTarget(el, afSel) : null;
  if (!target) target = dialogRoot;
  if ((opening || typeChanged) && !afSel) target = dialogRoot;
  if ((opening || typeChanged) && ui.dlg.type === 'search') target = el.querySelector('[data-dlg="query"]');
  if ((opening || typeChanged) && ui.dlg.type === 'task') target = el.querySelector('[data-dlg="title"]');
  if ((opening || typeChanged) && ui.dlg.type === 'capture') target = el.querySelector('#capture-input');
  if (target) target.focus({ preventScroll: true });
}
export function setReleaseDialogScroll(value) {
  releaseDialogScroll = value;
  return value;
}

export function registerDialogs() {
  if (window.visualViewport) visualViewport.addEventListener('resize', fitDlgSoon);
  window.addEventListener('resize', fitDlgSoon);
  document.addEventListener('focusin', (event) => {
    const target = event.target;
    keyboardFocusTarget =
      target instanceof HTMLElement &&
      target.matches(
        '#app input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="range"], [type="color"]), #app textarea, #app select, #dlg input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="range"], [type="color"]), #dlg textarea, #dlg select',
      )
        ? target
        : null;
    keepKeyboardControlVisible();
  });
  document.addEventListener('focusout', (event) => {
    if (event.target === keyboardFocusTarget) keyboardFocusTarget = null;
  });
  if (window.visualViewport) visualViewport.addEventListener('resize', keepKeyboardControlVisible);
  window.addEventListener('popstate', (event) => {
    if (!dialogHistoryEntry || event.state?.auroraDialog === true) return;
    dialogHistoryEntry = false;
    const scrollPosition = dialogHistoryScrollPosition;
    dialogHistoryScrollPosition = null;
    if (ui.dlg) {
      if (ui.dlg.type === 'category-new' && ui.dlg.d.fromTransaction) {
        ui.dlg = ui.categoryReturnDialog;
        ui.categoryReturnDialog = null;
      } else {
        ui.dlg = null;
      }
      render();
    }
    restoreDialogHistoryScroll(scrollPosition);
  });
  setupSheetDrag();
}
