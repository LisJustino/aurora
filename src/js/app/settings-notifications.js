import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { taskPushState } from './task-reminders.js';
import { accountSession, ui } from './state.js';

// Ajustes: avisos deste aparelho. O estado vem do navegador e da inscrição na conta.
const STATE_TEXT = {
  install:
    'No iPhone, os avisos só chegam com o Aurora na tela de início: no Safari, toque em Compartilhar e depois em Adicionar à Tela de Início. Depois, abra o Aurora por lá e volte aqui.',
  unsupported: 'Este navegador não mostra avisos. Os lembretes chegam nos aparelhos onde os avisos estão ligados.',
  denied:
    'Os avisos do Aurora estão bloqueados neste aparelho. Para liberar, abra os ajustes do aparelho, procure o Aurora e permita as notificações.',
  off: 'Os avisos estão desligados neste aparelho. Ao ligar, o aparelho pergunta se o Aurora pode mandar notificações.',
  on: 'Os avisos estão ligados neste aparelho. Os lembretes de tarefa chegam aqui no horário.',
};

export function notificationsSettings() {
  const state = taskPushState();
  const signedIn = Boolean(accountSession?.client) && !ui.preview;
  const busy = ui.pushSettingsBusy === true;
  return h`<section class="card settings-section-card notifications-settings" aria-labelledby="notifications-title">
    <div class="settings-section-heading"><div><h2 id="notifications-title">Avisos neste aparelho</h2><p>Cada
      aparelho liga os próprios avisos. Desligar aqui não muda os outros aparelhos.</p></div></div>
    <p class="notifications-state is-${state}" role="status">${icon(state === 'on' ? 'bell' : 'info', 18)}<span>${
      signedIn ? STATE_TEXT[state] : 'Entre na sua conta para ligar os avisos.'
    }</span></p>
    ${
      signedIn
        ? h`<div class="notifications-actions">${
            state === 'off'
              ? h`<button type="button" class="btn primary" data-action="settings-push-on" ${busy ? raw('disabled') : ''}>${icon(
                  'bell',
                  16,
                )}Ligar neste aparelho</button>`
              : ''
          }${
            state === 'on'
              ? h`<button type="button" class="btn" data-action="settings-push-test" ${busy ? raw('disabled') : ''}>Mandar um
                aviso de teste</button><button type="button" class="btn ghost" data-action="settings-push-off"
                ${busy ? raw('disabled') : ''}>Desligar neste aparelho</button>`
              : ''
          }</div>`
        : ''
    }
    <p class="small muted">Hoje os avisos servem para os lembretes das tarefas do Planejar. O aviso de teste vai para
      todos os aparelhos com avisos ligados.</p>
  </section>`;
}
