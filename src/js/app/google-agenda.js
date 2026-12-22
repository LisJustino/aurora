import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { today } from '../utils/dates.js';
import { isNativeApp } from '../utils/platform.js';
import { norm } from './core.js';
import { render } from './render.js';
import { toast } from './samples-backup.js';
import { accountSession, S, ui } from './state.js';

let googleCalendarServiceFactory = null;
let googleCalendarServicePromise = null;
function loadGoogleCalendarServiceFactory() {
  if (!googleCalendarServicePromise) {
    googleCalendarServicePromise = import('../services/google-calendar.js')
      .then(({ createGoogleCalendarService }) => {
        googleCalendarServiceFactory = createGoogleCalendarService;
        return googleCalendarServiceFactory;
      })
      .catch((error) => {
        googleCalendarServicePromise = null;
        throw error;
      });
  }
  return googleCalendarServicePromise;
}
let googleCalendarPendingService = null;
let googleCalendarConnectionSequence = 0;
export const googleCalendar = {
  isConfigured: () => Boolean(import.meta.env?.VITE_GOOGLE_CALENDAR_CLIENT_ID?.trim()),
  isConnected: () => ui.googleCalendar.accounts.some((account) => account.service.isConnected()),
  isPrepared: () => googleCalendarPendingService?.isPrepared() || false,
  clear: () => {
    googleCalendarPendingService?.clear();
    googleCalendarPendingService = null;
    ui.googleCalendar.accounts.forEach((account) => account.service.clear());
  },
  prepare: async () => {
    const createService = await loadGoogleCalendarServiceFactory();
    const outside = isNativeApp()
      ? { authorizeOutside: (await import('../services/google-calendar-native.js')).authorizeAgendaInBrowser }
      : {};
    googleCalendarPendingService = createService(outside);
    await googleCalendarPendingService.prepare();
  },
  authorize: () => {
    if (!googleCalendarPendingService) throw new Error('Prepare a conexão com o Google antes de autorizar.');
    return googleCalendarPendingService.authorize({ prompt: 'select_account' });
  },
  // Com conta Aurora ativa a conexão fica guardada no servidor e se renova sozinha.
  persistent: () => Boolean(accountSession?.client && !ui.preview),
  connections: async () => {
    const { createGoogleConnections } = await import('../services/google-calendar-connections.js');
    return createGoogleConnections(accountSession.client);
  },
  getEvents: async (account, ...args) => account.service.getEvents(...args),
};
/* Eventos de hoje das agendas Google conectadas: o mesmo que o Calendário mostra, para a lista ter tudo de hoje. */
export function todayCalendarEvents({ respectFilters = true } = {}) {
  return calendarEventsOn(today(), { respectFilters });
}
/* Eventos de um dia (o dia escolhido na faixa da semana usa sem filtros). */
export function calendarEventsOn(day, { respectFilters = true } = {}) {
  const { f, q } = ui.filters;
  if (respectFilters && f !== 'todas' && f !== 'pendentes') return [];
  const query = respectFilters ? norm(q.trim()) : '';
  const seen = new Set();
  return connectedGoogleCalendarAccounts()
    .flatMap((account) => account.events)
    .filter((event) => event.day === day && (!query || norm(`${event.title} ${event.calendarName}`).includes(query)))
    .filter((event) => {
      const key =
        event.accountIdentity && event.calendarId && event.id
          ? `google-calendar:${event.accountIdentity}:${event.calendarId}:${event.id}`
          : `google-calendar:fallback:${event.title}:${event.day}:${event.time}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((x, y) => String(x.time || '').localeCompare(String(y.time || '')));
}
export function calendarEventTaskKey(event) {
  if (
    typeof event?.accountIdentity !== 'string' ||
    !event.accountIdentity ||
    typeof event?.calendarId !== 'string' ||
    !event.calendarId ||
    typeof event?.id !== 'string' ||
    !event.id
  )
    return '';
  return `google-calendar:${event.accountIdentity}:${event.calendarId}:${event.id}`;
}
// Etapa 23: o e-mail da conta Google nunca aparece nas linhas de evento — só o nome
// do calendário. O rótulo da conta continua guardado no evento (para criar o espelho),
// mas não é exibido.
// A agenda principal do Google tem o próprio e-mail como nome; nesse caso mostra só "Agenda".
const calendarEventSourceLabel = (event) => {
  const name = String(event.calendarName || '').trim();
  return !name || name.includes('@') ? 'Agenda' : name;
};
export const calendarEventRow = (event) => {
  const key = calendarEventTaskKey(event);
  const task = key ? S.tasks.find((item) => item.groupId === key) : null;
  const done = task?.done === true;
  return h`<li class="calendar-event-row${done ? ' is-done' : ''}"><time>${event.time}</time><button type="button" class="chk google-calendar-event-check" role="checkbox"
    aria-checked="${String(done)}"
    aria-label="${done ? 'Reabrir tarefa criada do evento' : 'Marcar evento como concluído'}: ${event.title}"
    data-action="google-calendar-event-toggle" data-event-key="${key}" data-event-title="${event.title}"
    data-event-day="${event.day}" data-event-time="${event.allDay ? '' : event.time}"
    data-calendar-name="${event.calendarName}"
    data-account-label="${event.accountLabel}"><span>${icon('check', 15)}</span></button><span class="grow"><b
    class="user-value">${event.title}</b><small
    title="${calendarEventSourceLabel(event)}">${calendarEventSourceLabel(event)}</small></span></li>`;
};
export const calendarEventsList = (events) =>
  h`<ul class="google-calendar-events">${events.map((event) => calendarEventRow(event))}</ul>`;
export function googleCalendarSettingsPanel() {
  const state = ui.googleCalendar;
  const configured = googleCalendar.isConfigured();
  const prepared = googleCalendar.isPrepared();
  const busy = ['loading-sdk', 'authorizing', 'loading-calendars'].includes(state.status);
  const restoring = googleCalendarRestoring(state);
  const statusText =
    {
      'loading-sdk': 'Preparando a autorização segura do Google…',
      authorizing: 'Aguardando sua autorização do Google…',
      'loading-calendars': 'Carregando seus calendários…',
    }[state.status] || (restoring ? 'Trazendo suas contas Google já conectadas…' : '');
  return h`<section class="card settings-section-card google-calendar-panel" aria-labelledby="google-calendar-settings-title">
    <div class="settings-section-heading has-action">
      <div>
        <h2 id="google-calendar-settings-title">Google Calendar</h2>
        <p>Conecte várias contas Google e escolha quais calendários aparecem em Planejar. O Aurora não cria nem altera eventos. ${googleCalendar.persistent() ? 'A conexão fica guardada com segurança na sua conta Aurora e se renova sozinha: você só precisa autorizar uma vez, até remover a conta aqui ou nas permissões do Google.' : 'Nesta demonstração, autorizações e eventos ficam somente nesta aba e precisam ser conectados novamente ao recarregar a página.'}</p>
      </div>
      <span class="account-status-pill is-neutral">${icon('eye', 14)}<span>Somente leitura</span></span>
    </div>
    <div class="settings-group google-calendar-connect-group">
      ${
        !configured
          ? h`<p class="small"
        role="alert">Integração indisponível: configure <code>VITE_GOOGLE_CALENDAR_CLIENT_ID</code> neste ambiente.</p>`
          : ''
      }
      <div class="google-calendar-actions">
        ${
          configured && state.restoreFailed && !restoring && !busy
            ? h`<button type="button" class="btn"
          data-action="google-calendar-restore">${icon('calendar', 16)}Tentar de novo</button>`
            : ''
        }
        ${
          configured && !prepared && !busy && !restoring
            ? h`<button type="button" class="btn primary"
          data-action="google-calendar-prepare">${icon('plus', 16)}${state.status === 'error' ? 'Tentar novamente' : 'Adicionar conta Google'}</button>`
            : ''
        }
        ${
          configured && prepared && !busy && !restoring
            ? h`<button type="button" class="btn primary"
          data-action="google-calendar-authorize">${icon('calendar', 16)}Autorizar acesso do Google Calendar</button>`
            : ''
        }
      </div>
      ${statusText ? h`<p class="small muted" role="status" aria-live="polite">${statusText}</p>` : ''}
      ${state.error ? h`<p class="small google-calendar-error" role="alert">${state.error}</p>` : ''}
    </div>
    ${
      state.accounts.length
        ? h`<div class="settings-group google-calendar-accounts" aria-label="Contas Google conectadas">${state.accounts.map(
            (account) => {
              const selected = new Set(account.selectedIds);
              const connected = account.service.isConnected();
              return h`<section class="google-calendar-account" aria-labelledby="google-calendar-account-${account.id}">
        <div class="head"><div><h3 id="google-calendar-account-${account.id}" title="${account.label}">${account.label}</h3><span
          class="account-status-pill ${connected ? 'is-ok' : 'is-warn'}">${connected ? 'Conectada' : 'Acesso expirado · remova e adicione novamente'}</span></div>
          <div class="row"><button type="button" class="btn sm" data-action="google-calendar-refresh"
            data-account-id="${account.id}" ${!connected || account.status === 'loading-events' ? raw('disabled') : ''}>Atualizar</button><button
            type="button" class="btn sm danger-outline" data-action="google-calendar-disconnect"
            data-account-id="${account.id}">Desconectar</button></div>
        </div>
        ${account.error ? h`<p class="small google-calendar-error" role="alert">${account.error}</p>` : ''}
        ${
          account.status === 'loading-events'
            ? h`<p class="small muted"
          role="status">Buscando eventos deste mês…</p>`
            : ''
        }
        ${
          account.calendars.length
            ? h`<div class="google-calendar-sources" aria-label="Calendários de ${account.label}">
          <span class="small muted">Calendários exibidos</span>
          ${account.calendars.map(
            (calendar) => h`<button type="button" class="google-calendar-source"
            data-action="google-calendar-toggle" data-account-id="${account.id}" data-calendar-id="${calendar.id}"
            aria-pressed="${selected.has(calendar.id)}" ${!connected || busy || account.status === 'loading-events' ? raw('disabled') : ''}>${selected.has(calendar.id) ? icon('check', 15) : icon('plus', 15)}<span
            title="${calendar.name}">${calendar.primary ? 'Agenda principal' : calendar.name}</span></button>`,
          )}
        </div>`
            : ''
        }
      </section>`;
            },
          )}</div>`
        : ''
    }
    <p class="fine google-calendar-footnote">Para remover uma permissão concedida ao Aurora, gerencie o acesso nas <a
      href="https://myaccount.google.com/permissions" target="_blank"
      rel="noopener noreferrer">permissões da sua Conta Google</a>.</p>
  </section>`;
}
function googleCalendarRange(month) {
  const [year, monthNumber] = month.split('-').map(Number);
  return {
    start: new Date(year, monthNumber - 1, 1),
    end: new Date(year, monthNumber, 1),
  };
}
export function resetGoogleCalendarState() {
  googleCalendar.clear();
  clearTimeout(autoRetryTimer);
  autoRetries = 0;
  ui.googleCalendar.requestId += 1;
  ui.googleCalendar = {
    status: 'disconnected',
    accounts: [],
    error: '',
    requestId: ui.googleCalendar.requestId,
    restoring: false,
    restoreFailed: false,
  };
}
// A Agenda Google ainda está chegando: o Início avisa que vem, em vez de mostrar o dia vazio.
export function googleCalendarLoading() {
  const state = ui.googleCalendar;
  return (
    googleCalendarRestoring(state) ||
    state.status === 'loading-calendars' ||
    state.accounts.some((account) => account.status === 'loading-events' && !account.loadedMonth)
  );
}
export function connectedGoogleCalendarAccounts() {
  const accounts = [];
  ui.googleCalendar.accounts.forEach((account) => {
    if (account.service.isConnected()) accounts.push(account);
    else if (account.events.length) {
      account.events = [];
      account.loadedMonth = '';
      account.status = 'disconnected';
    }
  });
  return accounts;
}
// A agenda carrega um mês por vez (o do Calendário). Um dia de outro mês, escolhido na faixa da semana,
// passa a ser o mês carregado; voltar para a lista toda traz de volta o mês de hoje.
export function ensureGoogleCalendarMonth(month) {
  if (!/^\d{4}-\d{2}$/.test(month)) return;
  const connected = connectedGoogleCalendarAccounts();
  if (ui.taskCal !== month) {
    ui.taskCal = month;
    connected.forEach((account) => {
      account.events = [];
      account.loadedMonth = '';
    });
    ui.googleCalendar.requestId += 1;
  }
  const stale = connected.filter((account) => account.loadedMonth !== month).map((account) => account.id);
  if (stale.length) void loadGoogleCalendarEvents(stale);
}
export async function loadGoogleCalendarEvents(
  accountIds = connectedGoogleCalendarAccounts().map((account) => account.id),
) {
  const state = ui.googleCalendar;
  const month = ui.taskCal;
  // Cada conta tem a sua própria vez: buscar os eventos de uma conta não descarta a busca de outra
  // nem uma autorização em andamento.
  const accounts = connectedGoogleCalendarAccounts().filter((account) => accountIds.includes(account.id));
  const requests = new Map(
    accounts.map((account) => [account, (account.eventsRequest = (account.eventsRequest || 0) + 1)]),
  );
  accounts.forEach((account) => {
    account.events = [];
    account.loadedMonth = '';
    account.error = '';
    account.status = 'loading-events';
  });
  render();
  const range = googleCalendarRange(month);
  const results = await Promise.all(
    accounts.map(async (account) => {
      if (!account.selectedIds.length) return { account, events: [] };
      try {
        const events = await googleCalendar.getEvents(account, account.selectedIds, range);
        return { account, events };
      } catch (error) {
        return {
          account,
          error: error instanceof Error ? error.message : 'Não foi possível carregar os eventos deste calendário.',
        };
      }
    }),
  );
  if (state !== ui.googleCalendar || ui.taskCal !== month) return;
  results.forEach(({ account, events, error }) => {
    if (account.eventsRequest !== requests.get(account) || !state.accounts.includes(account)) return;
    if (error) {
      account.status = account.service.isConnected() ? 'error' : 'disconnected';
      account.error = error;
      account.events = [];
      return;
    }
    applyAccountEvents(account, events, month);
  });
  render();
}
function applyAccountEvents(account, events, month) {
  const names = new Map(account.calendars.map((calendar) => [calendar.id, calendar.name]));
  account.events = events.map((event) => ({
    ...event,
    accountIdentity: account.identity,
    accountLabel: account.label,
    calendarName: names.get(event.calendarId) || 'Google Calendar',
  }));
  account.loadedMonth = month;
  account.error = '';
  account.status = 'connected';
}
const sameIds = (a, b) => a.length === b.length && a.every((id) => b.includes(id));
// Monta a conta com os calendários que o Google devolveu e a conexão guardada (quando há).
function buildGoogleCalendarAccount(state, calendars, connection, service) {
  if (!calendars.length) throw new Error('Nenhum calendário com permissão de leitura foi encontrado.');
  const primary = calendars.find((calendar) => calendar.primary);
  const accountIdentity = connection?.email || primary?.id || '';
  const primaryIds = calendars.filter((calendar) => calendar.primary).map((calendar) => calendar.id);
  const knownIds = new Set(calendars.map((calendar) => calendar.id));
  const savedIds = (connection?.selectedCalendarIds || []).filter((id) => knownIds.has(id));
  const selectedIds = savedIds.length
    ? savedIds
    : primaryIds.length
      ? primaryIds
      : calendars.filter((calendar) => calendar.selected).map((calendar) => calendar.id);
  if (!selectedIds.length) selectedIds.push(calendars[0].id);
  return {
    id: String(++googleCalendarConnectionSequence),
    serverId: connection?.id || '',
    identity: accountIdentity,
    label: accountIdentity.includes('@') ? accountIdentity : `Conta Google ${state.accounts.length + 1}`,
    service,
    calendars,
    selectedIds,
    events: [],
    error: '',
    status: 'connected',
    loadedMonth: '',
  };
}
const alreadyListed = (state, account) =>
  state.accounts.some(
    (item) =>
      (account.serverId && item.serverId === account.serverId) ||
      (account.identity && item.identity === account.identity),
  );
// Conta nova, logo depois da autorização do Google.
async function loadGoogleCalendarList(connection = null) {
  const state = ui.googleCalendar;
  const service = googleCalendarPendingService;
  if (!service) throw new Error('A autorização do Google foi perdida. Inicie a conexão novamente.');
  const requestId = ++state.requestId;
  state.status = 'loading-calendars';
  state.error = '';
  render();
  try {
    const calendars = await service.getCalendars();
    if (ui.googleCalendar !== state || state.requestId !== requestId || googleCalendarPendingService !== service)
      return;
    const account = buildGoogleCalendarAccount(state, calendars, connection, service);
    if (alreadyListed(state, account)) {
      // A conta já tinha voltado sozinha (estava guardada): basta usar a que já está na lista.
      googleCalendarPendingService = null;
      state.status = 'connected';
      render();
      toast('Esta conta Google já estava conectada. Seus calendários continuam aqui.', 'info');
      return;
    }
    state.accounts.push(account);
    googleCalendarPendingService = null;
    state.status = 'connected';
    state.error = '';
    state.restoreFailed = false;
    render();
    await loadGoogleCalendarEvents([account.id]);
  } catch (error) {
    if (ui.googleCalendar !== state || state.requestId !== requestId) return;
    state.status = 'error';
    state.error = error instanceof Error ? error.message : 'Não foi possível carregar seus calendários do Google.';
    service.clear();
    if (googleCalendarPendingService === service) googleCalendarPendingService = null;
    render();
  }
}
// Começa a buscar as contas guardadas, os calendários e os eventos do mês junto com os dados da conta,
// em paralelo. Desde já o app sabe que as agendas estão chegando, para não oferecer "Conectar agenda"
// a quem já está conectada. restoreGoogleCalendarAccounts usa o resultado quando o app abre.
export function prefetchGoogleCalendarRestore({ early = true } = {}) {
  if (!googleCalendar.isConfigured() || !googleCalendar.persistent()) return null;
  ui.googleCalendar.restoring = true;
  ui.googleCalendar.restoreFailed = false;
  const month = ui.taskCal;
  const range = googleCalendarRange(month);
  const userId = accountSession?.user?.id || '';
  const promise = Promise.all([
    loadGoogleCalendarServiceFactory(),
    googleCalendar.connections(),
    early
      ? import('../services/early-account-load.js')
          .then(({ takeEarlyGoogleConnections }) => takeEarlyGoogleConnections(userId))
          .catch(() => null)
      : null,
  ]).then(async ([createService, connections, earlyLoad]) => {
    // A lista e o primeiro acesso podem já ter vindo na abertura da página; senão, busca agora.
    const earlyItems = earlyLoad ? await earlyLoad.catch(() => null) : null;
    const saved = earlyItems ? earlyItems.map((item) => item.connection) : await connections.list();
    return saved.map((connection, index) => {
      const service = createService();
      let earlyToken = earlyItems?.[index]?.token || null;
      service.useTokenProvider(async () => {
        const first = earlyToken;
        earlyToken = null;
        return (first && (await first)) || connections.token(connection.id);
      });
      const eventIds = (Array.isArray(connection?.selectedCalendarIds) ? connection.selectedCalendarIds : []).filter(
        (id) => typeof id === 'string' && id,
      );
      const calendars = service.getCalendars();
      const events = eventIds.length ? service.getEvents(eventIds, range) : null;
      // Os erros são tratados quando o resultado é usado; aqui só evitam aviso de promessa sem tratamento.
      calendars.catch(() => {});
      events?.catch(() => {});
      return { connection, service, calendars, events, eventIds, month };
    });
  });
  promise.catch(() => {});
  return promise;
}
const RESTORE_RETRY_DELAYS_MS = [1500, 4000];
// Só tenta de novo o que pode ser passageiro (rede, Google ou servidor ocupados). Acesso revogado no Google
// ou permissão de leitura recusada não melhoram sozinhos.
const restoreRetryable = (error) =>
  !['reauthorization-required', 'no-refresh-token', 'calendar-scope-missing', 'not-found'].includes(error?.code);
const restoreWait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function restoredCalendars(item, state) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return { calendars: await (attempt === 0 ? item.calendars : item.service.getCalendars()) };
    } catch (error) {
      if (attempt >= RESTORE_RETRY_DELAYS_MS.length || !restoreRetryable(error)) return { error };
      await restoreWait(RESTORE_RETRY_DELAYS_MS[attempt]);
      if (ui.googleCalendar !== state) return {};
    }
  }
}
// Reabre as contas guardadas no servidor assim que o app inicia, sem pedir nova autorização.
// Não depende da vez das outras buscas: tocar numa aba ou buscar eventos enquanto as contas chegam
// não faz uma conta guardada sumir.
export async function restoreGoogleCalendarAccounts(prefetched = null) {
  if (!googleCalendar.isConfigured() || !googleCalendar.persistent()) return;
  const state = ui.googleCalendar;
  state.restoring = true;
  state.restoreFailed = false;
  let failed = false;
  let lostAccount = '';
  try {
    const restored = (await (prefetched || prefetchGoogleCalendarRestore({ early: false }))) || [];
    if (ui.googleCalendar !== state) return;
    const results = await Promise.all(
      restored.map(async (item) => ({ item, ...(await restoredCalendars(item, state)) })),
    );
    if (ui.googleCalendar !== state) return;
    const needEvents = [];
    const prefetchedEvents = [];
    for (const { item, calendars, error } of results) {
      if (error || !calendars) {
        if (!error) continue;
        item.service.clear();
        if (error.code === 'reauthorization-required') lostAccount = item.connection.email || 'uma conta Google';
        else failed = true;
        console.error('Aurora: não foi possível reabrir uma conta do Google Agenda.', error);
        continue;
      }
      let account;
      try {
        account = buildGoogleCalendarAccount(state, calendars, item.connection, item.service);
      } catch (buildError) {
        failed = true;
        console.error('Aurora: uma conta do Google Agenda voltou sem calendários.', buildError);
        continue;
      }
      if (alreadyListed(state, account)) continue;
      state.accounts.push(account);
      // Na abertura os eventos já vieram junto com a lista de calendários: usa sem buscar de novo.
      if (item.events && item.month === ui.taskCal && sameIds(item.eventIds, account.selectedIds)) {
        account.status = 'loading-events';
        prefetchedEvents.push({ account, item });
      } else needEvents.push(account.id);
    }
    if (state.accounts.length && !['authorizing', 'loading-calendars', 'loading-sdk'].includes(state.status))
      state.status = 'connected';
    state.restoring = false;
    state.restoreFailed = failed;
    if (lostAccount)
      state.error = `O Google encerrou o acesso de ${lostAccount}. Para ver essa agenda de novo, adicione a conta outra vez.`;
    else if (failed) scheduleRestoreRetry(state, true);
    else autoRetries = 0;
    render();
    // Os eventos vêm depois: um problema aqui fica no próprio calendário e não conta como agenda desconectada.
    await Promise.all([
      ...prefetchedEvents.map(async ({ account, item }) => {
        const events = await item.events.catch(() => null);
        if (ui.googleCalendar !== state || !state.accounts.includes(account)) return;
        if (events && ui.taskCal === item.month && !account.loadedMonth) {
          applyAccountEvents(account, events, item.month);
          render();
        } else await loadGoogleCalendarEvents([account.id]);
      }),
      needEvents.length ? loadGoogleCalendarEvents(needEvents) : null,
    ]).catch((error) => console.error('Aurora: não foi possível carregar os eventos do Google Agenda.', error));
  } catch (error) {
    if (ui.googleCalendar !== state) return;
    console.error('Aurora: não foi possível restaurar o Google Agenda.', error);
    scheduleRestoreRetry(state, state.accounts.length > 0);
  } finally {
    if (ui.googleCalendar === state && state.restoring) {
      state.restoring = false;
      render();
    }
  }
}
// As agendas ficam guardadas no servidor; quando uma não volta na abertura (rede do iPhone ainda acordando,
// Google lento), o app tenta de novo sozinho, em silêncio, e também ao voltar para o app ou à internet.
// O aviso "Tentar de novo" só aparece se as tentativas automáticas também falharem.
// Os testes trocam os intervalos por outros bem curtos (globalThis.__agendaRetryDelays).
const autoRetryDelays = () => globalThis.__agendaRetryDelays || [3000, 10000, 30000];
let autoRetries = 0;
let autoRetryTimer = 0;
function scheduleRestoreRetry(state, hasSavedAccount) {
  clearTimeout(autoRetryTimer);
  if (autoRetries >= autoRetryDelays().length) {
    state.restoreFailed = true;
    // Sem resposta do servidor, o app não sabe se existe alguma conta: não afirma que há.
    state.error = hasSavedAccount
      ? 'Não foi possível trazer suas agendas do Google agora. Elas continuam conectadas: toque em Tentar de novo.'
      : 'Não foi possível consultar o Google Agenda agora. Se você já conectou uma conta, ela continua salva: toque em Tentar de novo.';
    return;
  }
  // Enquanto tenta de novo, o app mostra "Carregando suas agendas…", não um erro.
  state.restoreFailed = false;
  state.error = '';
  const delay = autoRetryDelays()[autoRetries];
  autoRetries += 1;
  state.retryPending = true;
  autoRetryTimer = setTimeout(() => {
    state.retryPending = false;
    if (ui.googleCalendar !== state || state.restoring) return;
    void restoreGoogleCalendarAccounts();
  }, delay);
}
// Carregando: buscando agora ou esperando a próxima tentativa automática.
export const googleCalendarRestoring = (state = ui.googleCalendar) => Boolean(state.restoring || state.retryPending);
let resumeRetryReady = false;
function retryWhenBack() {
  const state = ui.googleCalendar;
  if (document.visibilityState !== 'visible' || state.restoring || !state.restoreFailed) return;
  autoRetries = 0;
  retryGoogleCalendarRestore();
}
export function watchGoogleCalendarResume() {
  if (resumeRetryReady) return;
  resumeRetryReady = true;
  document.addEventListener('visibilitychange', retryWhenBack);
  window.addEventListener('online', retryWhenBack);
}
// "Tentar de novo" depois de uma falha passageira: busca outra vez só as contas que ainda não voltaram.
export function retryGoogleCalendarRestore() {
  const state = ui.googleCalendar;
  if (state.restoring) return;
  state.error = '';
  render();
  void restoreGoogleCalendarAccounts();
}
export function prepareGoogleCalendar() {
  if (!googleCalendar.isConfigured())
    return toast('A conexão com o Google Calendar ainda não foi configurada neste ambiente.', 'info');
  const state = ui.googleCalendar;
  state.status = 'loading-sdk';
  state.error = '';
  render();
  void googleCalendar
    .prepare()
    .then(() => {
      if (ui.googleCalendar !== state) return;
      state.status = 'ready';
      render();
    })
    .catch((error) => {
      if (ui.googleCalendar !== state) return;
      state.status = 'error';
      state.error =
        error instanceof Error ? error.message : 'Não foi possível preparar a conexão com o Google Calendar.';
      render();
    });
}
export function authorizeGoogleCalendar() {
  const state = ui.googleCalendar;
  const requestId = ++state.requestId;
  let authorization;
  const persistent = googleCalendar.persistent();
  try {
    authorization = persistent ? googleCalendarPendingService.authorizeCode() : googleCalendar.authorize();
  } catch (error) {
    ui.googleCalendar.status = 'error';
    ui.googleCalendar.error =
      error instanceof Error ? error.message : 'Não foi possível iniciar a autorização do Google Calendar.';
    render();
    return;
  }
  state.status = 'authorizing';
  state.error = '';
  render();
  void authorization
    .then(async (code) => {
      if (ui.googleCalendar !== state || state.requestId !== requestId) return;
      if (!persistent) return loadGoogleCalendarList();
      state.status = 'loading-calendars';
      render();
      const service = googleCalendarPendingService;
      const connections = await googleCalendar.connections();
      const result = await connections.connect(code);
      if (ui.googleCalendar !== state || state.requestId !== requestId) return;
      service.useTokenProvider(() => connections.token(result.account.id), result);
      return loadGoogleCalendarList(result.account);
    })
    .catch((error) => {
      if (ui.googleCalendar !== state || state.requestId !== requestId) return;
      state.status = googleCalendar.isPrepared() ? 'ready' : 'error';
      state.error = error instanceof Error ? error.message : 'Não foi possível autorizar a leitura do Google Calendar.';
      render();
    });
}
export function toggleGoogleCalendar(accountId, calendarId) {
  const account = ui.googleCalendar.accounts.find((item) => item.id === accountId);
  if (!account?.service.isConnected() || !account.calendars.some((calendar) => calendar.id === calendarId)) return;
  account.selectedIds = account.selectedIds.includes(calendarId)
    ? account.selectedIds.filter((id) => id !== calendarId)
    : [...account.selectedIds, calendarId];
  if (account.serverId) {
    void googleCalendar
      .connections()
      .then((connections) => connections.select(account.serverId, account.selectedIds))
      .catch(() => toast('Não foi possível guardar a seleção de calendários. Ela vale apenas até recarregar.', 'info'));
  }
  void loadGoogleCalendarEvents([account.id]);
}
export function disconnectGoogleCalendar(accountId) {
  const index = ui.googleCalendar.accounts.findIndex((account) => account.id === accountId);
  if (index < 0) return;
  const [account] = ui.googleCalendar.accounts.splice(index, 1);
  account.service.clear();
  ui.googleCalendar.requestId += 1;
  render();
  void loadGoogleCalendarEvents();
  if (account.serverId) {
    void googleCalendar
      .connections()
      .then((connections) => connections.disconnect(account.serverId))
      .then(() => toast('A conta Google foi desconectada e o acesso foi revogado.', 'success'))
      .catch(() =>
        toast(
          'Removemos a conta aqui, mas não foi possível revogar o acesso. Remova o Aurora nas permissões da sua Conta Google.',
          'warning',
        ),
      );
    return;
  }
  toast('A conta foi desconectada desta aba.', 'success');
}
