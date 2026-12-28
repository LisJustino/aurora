// Antes de apagar, uma janela no meio da tela pergunta se é isso mesmo. Tocar em apagar sem querer não apaga nada.
import { h } from '../utils/dom.js';

/**
 * A janela fica dentro da folha: fora dela, a folha puxaria o foco de volta.
 * @param {HTMLElement} holder a folha que está aberta
 * @param {{ title: string, text?: string, yes: string }} question
 * @returns {Promise<boolean>} falso no "Não" e no Esc
 */
export function confirmInModal(holder, { title, text, yes }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'option-confirm';
  dialog.setAttribute('aria-labelledby', 'confirm-title');
  dialog.innerHTML = h`<h2 id="confirm-title">${title}</h2>${text && h`<p>${text}</p>`}
    <form method="dialog"><button class="btn btn-light" value="">Não</button>
    <button class="btn btn-danger" value="yes">${yes}</button></form>`.s;
  // O Esc fecha só a janela, e não a folha que está atrás.
  dialog.addEventListener('keydown', (event) => event.stopPropagation());
  holder.append(dialog);
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'yes');
    });
  });
}
