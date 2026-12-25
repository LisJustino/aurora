// A tela que cobre o app até o aparelho reconhecer a pessoa.
import { createDeviceLock } from '../services/device-lock.js';
import { logo } from '../ui/sun.js';
import { $, h } from '../utils/dom.js';

// Escolher um arquivo ou responder a uma mensagem não deve pedir o rosto de novo.
const AWAY_LIMIT = 60_000;

/**
 * @param {{ userId: string, label: string, hasPending: () => boolean, onLeave: () => Promise<void> }} options
 */
export function createLock({ userId, label, hasPending, onLeave }) {
  const device = createDeviceLock(userId);
  let dialog = null;
  let leftAt = 0;

  const say = (message) => {
    if (dialog) $('.field-error', dialog).textContent = message;
  };

  async function unlock() {
    say('');
    try {
      await device.unlock();
      hide();
    } catch (error) {
      console.warn('aurora: o aparelho não desbloqueou.', error);
      say('Não deu para confirmar. Tente de novo.');
    }
  }

  async function leave(button) {
    if (hasPending() && !button.dataset.confirmed) {
      button.dataset.confirmed = 'true';
      return say('Há mudanças por salvar, e sair apaga. Toque em Sair de novo para continuar.');
    }
    await onLeave();
    say('Não deu para sair agora. Confira a internet.');
  }

  function show() {
    if (dialog || !device.isOn()) return;
    dialog = document.createElement('dialog');
    dialog.className = 'lock';
    dialog.setAttribute('aria-labelledby', 'lock-title');
    dialog.innerHTML = h`<div><p class="word">${logo()}</p><h1 id="lock-title">App bloqueado</h1>
      <p class="field-error" role="alert"></p>
      <button class="btn btn-primary btn-lg btn-block" type="button" data-lock="unlock" autofocus>Desbloquear</button>
      <button class="btn btn-link btn-block" type="button" data-lock="leave">Sair da conta</button></div>`.s;
    dialog.addEventListener('cancel', (event) => event.preventDefault());
    dialog.addEventListener('click', (event) => {
      const button = event.target.closest('[data-lock]');
      if (button?.dataset.lock === 'unlock') unlock();
      else if (button) leave(button);
    });
    // O Esc repetido fecha a janela mesmo com o cancelamento acima.
    dialog.addEventListener('close', () => dialog?.showModal());
    document.body.append(dialog);
    dialog.showModal();
  }

  function hide() {
    const open = dialog;
    dialog = null;
    open?.close();
    open?.remove();
  }

  const watch = () => {
    if (document.hidden) leftAt = Date.now();
    else if (leftAt && Date.now() - leftAt >= AWAY_LIMIT) show();
  };
  document.addEventListener('visibilitychange', watch);

  return {
    isOn: device.isOn,
    show,
    async turnOn() {
      await device.turnOn(label);
    },
    /** Desligar também pede o rosto: quem pegou o celular aberto não tira a trava. */
    async turnOff() {
      await device.unlock();
      device.turnOff();
    },
    /** A pessoa saiu da conta. */
    forget() {
      device.turnOff();
    },
    close() {
      document.removeEventListener('visibilitychange', watch);
      hide();
    },
  };
}
