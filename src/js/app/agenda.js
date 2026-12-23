// @ts-check
// Compromissos das agendas Google conectadas, só na memória. Conectar e escolher calendários é em Ajustes.
import { isSame } from '../data/merge-accounts.js';
import { createGoogleConnections } from '../services/google-calendar-connections.js';
import { pk } from '../utils/dates.js';

const FRESH_FOR = 5 * 60_000;

/** @typedef {{ events: any[], complete: boolean }} AgendaPart */
/** @typedef {(from: string, to: string) => Promise<AgendaPart>} ReadEvents `to` já fica de fora */

async function readConnection({ id, email, selectedCalendarIds = [] }, connections, range) {
  const { createGoogleCalendarService } = await import('../services/google-calendar.js');
  const service = createGoogleCalendarService();
  service.useTokenProvider(() => connections.token(id));
  const calendars = await service.getCalendars();
  const primary = calendars.filter((calendar) => calendar.primary);
  const chosen = calendars.filter((calendar) => selectedCalendarIds.includes(calendar.id));
  const events = await service.getEvents(
    (chosen.length ? chosen : primary).map((calendar) => calendar.id),
    range,
  );
  return events.map((event) => ({ ...event, accountIdentity: email || primary[0]?.id || '' }));
}

/**
 * @param {any} client
 * @returns {ReadEvents} `complete` é falso quando vale tentar de novo mais tarde. Acesso que a pessoa tirou no Google
 *   não volta sozinho, então não conta
 */
export function agendaReader(client) {
  const connections = createGoogleConnections(client);
  return async (from, to) => {
    const range = { start: pk(from), end: pk(to) };
    try {
      const saved = await connections.list();
      const results = await Promise.allSettled(saved.map((item) => readConnection(item, connections, range)));
      const failures = results.flatMap((result) => (result.status === 'rejected' ? [result.reason] : []));
      for (const error of failures) console.warn('aurora: uma agenda do Google não abriu.', error);
      return {
        events: results.flatMap((result) => (result.status === 'fulfilled' ? result.value : [])),
        complete: failures.every((error) => error.code === 'reauthorization-required'),
      };
    } catch (error) {
      console.warn('aurora: as agendas do Google não abriram.', error);
      return { events: [], complete: false };
    }
  };
}

/**
 * Guarda os compromissos dos dias já lidos. Cada tela pede o pedaço que mostra.
 * @param {{ read: ReadEvents | null, initial?: any[], onChange: () => void }} options
 */
export function createAgenda({ read, initial = [], onChange }) {
  let events = initial;
  const readAt = new Map();
  let failed = new Map();

  /** @param {string} from @param {string} to @param {{ again?: boolean }} [options] `again` lê mesmo que seja recente */
  async function load(from, to, { again = false } = {}) {
    const part = `${from}:${to}`;
    if (!read || (!again && Date.now() - (readAt.get(part) || 0) < FRESH_FOR)) return;
    readAt.set(part, Date.now());
    const latest = await read(from, to);
    if (latest.complete) failed.delete(part);
    else {
      failed.set(part, [from, to]);
      readAt.delete(part);
      if (!latest.events.length) return;
    }
    const isInside = ({ day }) => day >= from && day < to;
    const next = [...events.filter((event) => !isInside(event)), ...latest.events.filter(isInside)];
    if (isSame(next, events)) return;
    events = next;
    onChange();
  }

  return {
    get: () => events,
    load,
    /** Tudo o que já foi lido, mesmo que seja recente. */
    async reload() {
      const parts = [...new Set([...readAt.keys(), ...failed.keys()])];
      await Promise.all(
        parts.map((part) => {
          const [from, to] = part.split(':');
          return load(from, to, { again: true });
        }),
      );
    },
    /** O que não abriu, quando a internet volta. */
    retry() {
      const parts = [...failed.values()];
      failed = new Map();
      for (const [from, to] of parts) load(from, to);
    },
  };
}
