import { pushSupportState } from '../features/planning/reminders.js';
import {
  currentPushSubscription,
  disablePushOnThisDevice,
  enablePushOnThisDevice,
  pushEnvironment,
  sendTestPush,
} from '../services/task-reminders.js';
import { accountSession, requestRender, showToast as toast, ui } from './state.js';

// Estado dos avisos neste aparelho, para o texto do formulário. A inscrição é lida uma vez e guardada na memória.
let subscribed = null;
let checking = false;
function refreshSubscribed() {
  if (checking || subscribed !== null) return;
  checking = true;
  currentPushSubscription()
    .then((subscription) => {
      subscribed = Boolean(subscription);
    })
    .catch(() => {
      subscribed = false;
    })
    .finally(() => {
      checking = false;
      requestRender();
    });
}

export function taskPushState() {
  const env = pushEnvironment();
  if (env.hasPush) refreshSubscribed();
  return pushSupportState({ ...env, subscribed: subscribed === true });
}

const PUSH_RESULT_TEXT = {
  on: 'Avisos ligados neste aparelho.',
  denied: 'Os avisos ficaram bloqueados. Você pode liberar nos ajustes do aparelho.',
  install: 'Lembrete salvo. No iPhone, o aviso chega com o Aurora na tela de início.',
  unsupported: 'Lembrete salvo. Este navegador não mostra avisos.',
  error: 'Lembrete salvo, mas os avisos não ligaram agora. Tente de novo mais tarde.',
};

// Chamado ao salvar uma tarefa com lembrete, ainda dentro do toque da pessoa.
export function ensureTaskPush() {
  if (!accountSession?.client || subscribed === true) return;
  const env = pushEnvironment();
  if (env.hasPush && env.permission === 'denied') return;
  enablePushOnThisDevice(accountSession.client).then((result) => {
    if (result === 'on') subscribed = true;
    toast(PUSH_RESULT_TEXT[result] || PUSH_RESULT_TEXT.error, result === 'on' ? 'success' : 'info');
  });
}

// Desliga os avisos só neste aparelho: tira a inscrição da conta e do navegador.
export function disableTaskPush() {
  if (!accountSession?.client) return;
  disablePushOnThisDevice(accountSession.client)
    .then(() => {
      subscribed = false;
      toast('Avisos desligados neste aparelho.', 'success');
    })
    .catch(() => toast('Não deu para desligar os avisos agora. Tente de novo.', 'info'))
    .finally(() => {
      if (ui.dlg?.type === 'task') requestRender();
    });
}

export function forgetPushState() {
  subscribed = null;
}

// Ajustes > Avisos: ligar, desligar e testar só a partir do toque da pessoa.
const SETTINGS_PUSH_TEXT = {
  on: 'Avisos ligados neste aparelho.',
  denied: 'Os avisos ficaram bloqueados. Você pode liberar nos ajustes do aparelho.',
  install: 'No iPhone, os avisos chegam com o Aurora na tela de início.',
  unsupported: 'Este navegador não mostra avisos.',
  error: 'Os avisos não ligaram agora. Tente de novo mais tarde.',
};
function settingsPushBusy(value) {
  ui.pushSettingsBusy = value;
  requestRender();
}
export function enablePushFromSettings() {
  if (!accountSession?.client || ui.pushSettingsBusy) return;
  settingsPushBusy(true);
  enablePushOnThisDevice(accountSession.client)
    .then((result) => {
      if (result === 'on') subscribed = true;
      toast(SETTINGS_PUSH_TEXT[result] || SETTINGS_PUSH_TEXT.error, result === 'on' ? 'success' : 'info');
    })
    .finally(() => settingsPushBusy(false));
}
export function disablePushFromSettings() {
  if (!accountSession?.client || ui.pushSettingsBusy) return;
  settingsPushBusy(true);
  disablePushOnThisDevice(accountSession.client)
    .then(() => {
      subscribed = false;
      toast('Avisos desligados neste aparelho.', 'success');
    })
    .catch(() => toast('Não deu para desligar os avisos agora. Tente de novo.', 'info'))
    .finally(() => settingsPushBusy(false));
}
export function testPushFromSettings() {
  if (!accountSession?.client || ui.pushSettingsBusy) return;
  settingsPushBusy(true);
  sendTestPush(accountSession.client)
    .then((sent) =>
      toast(
        sent
          ? 'Aviso de teste enviado. Ele chega em alguns segundos.'
          : 'Nenhum aparelho com avisos ligados recebeu o teste.',
        sent ? 'success' : 'info',
      ),
    )
    .catch(() => toast('Não deu para mandar o aviso de teste agora. Tente de novo.', 'info'))
    .finally(() => settingsPushBusy(false));
}
