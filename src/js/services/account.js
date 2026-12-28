// @ts-check
// O que a pessoa faz com a própria conta: trocar o e-mail, sair de tudo, apagar, sugerir e ligar a Agenda Google.
import { isNativeApp } from '../utils/platform.js';
import { createGoogleConnections } from './google-calendar-connections.js';
import { createGoogleCalendarService } from './google-calendar.js';

const REASONS = 'Não deu certo agora. Tente de novo em instantes.';

/** @typedef {ReturnType<typeof createAccountService>} AccountService */

const fail = ({ error }) => {
  if (error) throw error;
};

const byPrimaryThenName = (a, b) => Number(b.primary) - Number(a.primary) || a.name.localeCompare(b.name, 'pt-BR');

function calendarService(client) {
  const connections = createGoogleConnections(client);
  /** @type {any} */
  let google = null;

  async function calendarsOf({ id, email, selectedCalendarIds = [] }) {
    const reader = createGoogleCalendarService();
    reader.useTokenProvider(() => connections.token(id));
    try {
      const calendars = await reader.getCalendars();
      const isDefault = !selectedCalendarIds.length;
      return {
        id,
        email,
        // A principal primeiro e o resto pelo nome: o Google devolve sem ordem certa.
        calendars: [...calendars].sort(byPrimaryThenName).map((calendar) => ({
          id: calendar.id,
          name: calendar.primary ? 'Agenda principal' : calendar.name,
          isOn: isDefault ? calendar.primary : selectedCalendarIds.includes(calendar.id),
        })),
      };
    } catch (error) {
      console.warn('aurora: os calendários de uma conta não abriram.', error);
      return { id, email, calendars: [], hasFailed: true };
    }
  }

  return {
    list: async () => Promise.all((await connections.list()).map(calendarsOf)),
    /** Carrega o Google antes do toque: o navegador só abre a janela dele direto de um toque. */
    async prepare() {
      /** @type {any} */
      const outside = isNativeApp()
        ? { authorizeOutside: (await import('./google-calendar-native.js')).authorizeAgendaInBrowser }
        : {};
      google = createGoogleCalendarService(outside);
      await google.prepare();
    },
    isReady: () => Boolean(google?.isPrepared()),
    async connect() {
      if (!google) throw new Error(REASONS);
      await connections.connect(await google.authorizeCode());
    },
    select: (id, calendarIds) => connections.select(id, calendarIds),
    disconnect: (id) => connections.disconnect(id),
  };
}

/** @param {any} client @param {any} user */
export function createAccountService(client, user) {
  return {
    email: user.email || '',
    /** @returns {string} como a pessoa entra */
    provider: user.app_metadata?.provider || 'email',
    /** O provedor manda um link para o e-mail novo. A troca só vale depois do toque nele. */
    changeEmail: async (email) => fail(await client.auth.updateUser({ email })),
    async deleteAccount(reason) {
      const { data, error } = await client.functions.invoke(
        'delete-account',
        reason ? { body: { reason } } : undefined,
      );
      if (error || data?.deleted !== true) throw error || new Error('A exclusão da conta não foi confirmada.');
    },
    clear: async () => fail(await client.rpc('clear_relational_data')),
    suggest: async (message) => fail(await client.functions.invoke('submit-suggestion', { body: { message } })),
    calendars: calendarService(client),
  };
}
