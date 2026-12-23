// @ts-check
// Lembretes deste aparelho. Escolher quais e a que horas é em Ajustes; aqui a agenda acompanha o que foi resolvido.
import { accountReminders } from '../features/reminders/from-account.js';
import { hasCurrentCycleDataConsent } from '../services/cycle-consent.js';
import {
  refreshReminderDevice,
  reminderDeviceState,
  turnOffReminderDevice,
  turnOnReminderDevice,
} from '../services/reminder-device.js';
import { registerWorker } from './worker.js';

const WAIT = 1500;

/** @typedef {ReturnType<typeof createReminders>} Reminders */

/** @param {{ client: any, user: any }} session */
export function createReminders({ client, user }) {
  let timer = 0;
  let sent = '';

  async function send(account) {
    const items = accountReminders(account, { now: new Date(), cycleConsent: hasCurrentCycleDataConsent(user) });
    const version = JSON.stringify(items);
    if (version === sent || !navigator.onLine) return;
    const { error } = await client.rpc('sync_reminders', { p_items: items });
    if (error) return console.warn('aurora: a agenda de lembretes não foi atualizada.', error);
    sent = version;
  }

  return {
    async start() {
      try {
        await refreshReminderDevice({ client, userId: user.id, registration: await registerWorker() });
      } catch (error) {
        console.warn('aurora: os lembretes deste aparelho não foram renovados.', error);
      }
    },
    /** @returns {string} `on`, `off`, `blocked`, `install` (iPhone fora da Tela de Início) ou `unsupported` */
    state: () => reminderDeviceState(user.id),
    /** Chamar direto do toque: o iPhone só mostra o pedido de permissão assim. @returns {Promise<string>} */
    async turnOn() {
      const state = reminderDeviceState(user.id);
      if (state !== 'off') return state;
      try {
        return await turnOnReminderDevice({ client, userId: user.id, getRegistration: registerWorker });
      } catch (error) {
        console.error('aurora: os lembretes não puderam ser ligados.', error);
        return 'failed';
      }
    },
    /** Depois de cada gravação, o que foi resolvido sai dos avisos. */
    update(account) {
      window.clearTimeout(timer);
      if (account.settings.prefs.reminders?.on) timer = window.setTimeout(() => send(account), WAIT);
    },
    /** Quem sai da conta para de receber os avisos dela neste aparelho, ou em todos. */
    async stop({ everywhere = false } = {}) {
      window.clearTimeout(timer);
      await turnOffReminderDevice({ client, registration: await registerWorker(), all: everywhere });
    },
  };
}
