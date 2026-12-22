// Contas do Google Agenda guardadas no servidor voltam sozinhas ao abrir o app, sem pedir para conectar
// de novo: nem enquanto ainda estão chegando, nem se a pessoa mexe no Planejar ou começa a conectar no meio.
import assert from "node:assert/strict";
import { register } from "node:module";

register("./support/google-agenda-hooks.mjs", import.meta.url);

const month = (() => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
})();
const todayKey = `${month}-${String(new Date().getDate()).padStart(2, "0")}`;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

globalThis.__agendaUi = {
  taskCal: month,
  filters: { f: "todas", q: "" },
  preview: false,
  googleCalendar: {
    status: "disconnected",
    accounts: [],
    error: "",
    requestId: 0,
    restoring: false,
    restoreFailed: false,
  },
};
globalThis.__agendaSession = { client: {}, user: { id: "user-1" } };

const saved = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    email: "pessoal@example.test",
    selectedCalendarIds: [],
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    email: "trabalho@example.test",
    selectedCalendarIds: [],
  },
];
let tokenCalls = 0;
let tokenFailures = 0;
let listDown = false;
let revoked = new Set();
globalThis.__agendaConnections = () => ({
  async list() {
    await wait(30);
    if (listDown) throw new Error("servidor fora");
    return saved;
  },
  async token(id) {
    tokenCalls += 1;
    await wait(60);
    if (revoked.has(id)) {
      const error = new Error("revogado");
      error.code = "reauthorization-required";
      throw error;
    }
    if (tokenFailures > 0) {
      tokenFailures -= 1;
      const error = new Error("servidor ocupado");
      error.code = "service-unavailable";
      throw error;
    }
    return { accessToken: `token-${id.slice(-1)}`, expiresIn: 3600 };
  },
  async select() {},
  async disconnect() {},
  async connect() {
    throw new Error("não deveria conectar neste teste");
  },
});
globalThis.fetch = async (url, options) => {
  await wait(40);
  const account = options.headers.Authorization.endsWith("1") ? 1 : 2;
  const parsed = new URL(url);
  const body = parsed.pathname.endsWith("/calendarList")
    ? {
        items: [
          {
            id: `primary-${account}@example.test`,
            summary: `Agenda ${account}`,
            primary: true,
            accessRole: "owner",
          },
        ],
      }
    : {
        items: [
          {
            id: `evento-${account}`,
            summary: `Reunião ${account}`,
            start: { date: todayKey },
          },
        ],
      };
  return { ok: true, status: 200, json: async () => body };
};

// Os avisos esperados das falhas simuladas não poluem a saída do teste.
console.error = () => {};
const agenda = await import("../src/js/app/google-agenda.js");
const ui = globalThis.__agendaUi;

// 1. Logo ao abrir, antes de qualquer resposta, o app já sabe que as agendas estão chegando.
const restore = agenda.restoreGoogleCalendarAccounts(
  agenda.prefetchGoogleCalendarRestore(),
);
assert.equal(
  ui.googleCalendar.restoring,
  true,
  'as agendas aparecem como "carregando", não como desconectadas',
);
assert.equal(agenda.googleCalendarLoading(), true);

// 2. A pessoa abre o Calendário, muda de mês ou começa a conectar enquanto as contas chegam: nenhuma conta some.
await wait(10);
void agenda.loadGoogleCalendarEvents();
agenda.ensureGoogleCalendarMonth(month);
for (let step = 0; step < 6; step += 1) {
  ui.googleCalendar.requestId += 1; // o que a troca de mês e uma autorização nova fazem
  await wait(35);
}
await restore;
assert.equal(ui.googleCalendar.restoring, false);
assert.deepEqual(
  ui.googleCalendar.accounts.map((account) => account.label),
  ["pessoal@example.test", "trabalho@example.test"],
  "as duas contas guardadas voltam, na ordem guardada",
);
assert.ok(agenda.googleCalendar.isConnected());
await wait(400);
assert.deepEqual(
  agenda
    .todayCalendarEvents()
    .map((event) => event.title)
    .sort(),
  ["Reunião 1", "Reunião 2"],
  "os compromissos de hoje das duas contas aparecem",
);
assert.equal(agenda.googleCalendarLoading(), false);

// 3. Buscar os eventos de uma conta não descarta a busca da outra.
void agenda.loadGoogleCalendarEvents([ui.googleCalendar.accounts[0].id]);
void agenda.loadGoogleCalendarEvents([ui.googleCalendar.accounts[1].id]);
await wait(400);
assert.ok(
  ui.googleCalendar.accounts.every(
    (account) => account.status === "connected" && account.events.length === 1,
  ),
);

// 4. Um problema passageiro no servidor é tentado de novo sozinho, sem pedir para conectar.
agenda.resetGoogleCalendarState();
tokenFailures = 2;
await agenda.restoreGoogleCalendarAccounts(
  agenda.prefetchGoogleCalendarRestore(),
);
assert.equal(
  ui.googleCalendar.accounts.length,
  2,
  "as contas voltam depois de tentar de novo",
);
assert.equal(ui.googleCalendar.restoreFailed, false);

// 5. Se o servidor continua fora, o app tenta de novo sozinho, sem aviso; só depois de todas as
// tentativas as contas aparecem como "continuam conectadas", com Tentar de novo.
globalThis.__agendaRetryDelays = [5, 5];
agenda.resetGoogleCalendarState();
tokenFailures = 100;
await agenda.restoreGoogleCalendarAccounts(
  agenda.prefetchGoogleCalendarRestore(),
);
assert.equal(ui.googleCalendar.restoreFailed, false, "a primeira falha não mostra aviso");
assert.equal(ui.googleCalendar.retryPending, true, "uma nova tentativa fica agendada");
while (ui.googleCalendar.retryPending || ui.googleCalendar.restoring) await wait(20);
assert.equal(ui.googleCalendar.accounts.length, 0);
assert.equal(ui.googleCalendar.restoreFailed, true);
assert.match(ui.googleCalendar.error, /continuam conectadas/);
tokenFailures = 0;
agenda.retryGoogleCalendarRestore();
await wait(20);
assert.equal(ui.googleCalendar.restoring, true);
while (ui.googleCalendar.restoring) await wait(20);
assert.equal(
  ui.googleCalendar.accounts.length,
  2,
  "Tentar de novo traz as contas de volta",
);
assert.equal(ui.googleCalendar.restoreFailed, false);

// 5b. Sem resposta sobre quais contas existem, o app não afirma que há alguma conectada.
agenda.resetGoogleCalendarState();
listDown = true;
await agenda.restoreGoogleCalendarAccounts(
  agenda.prefetchGoogleCalendarRestore(),
);
while (ui.googleCalendar.retryPending || ui.googleCalendar.restoring) await wait(20);
assert.equal(ui.googleCalendar.restoreFailed, true);
assert.match(ui.googleCalendar.error, /Se você já conectou uma conta/);
listDown = false;

// 6. Só quando o Google encerrou o acesso de uma conta o app pede para adicionar aquela conta de novo.
agenda.resetGoogleCalendarState();
revoked = new Set([saved[1].id]);
await agenda.restoreGoogleCalendarAccounts(
  agenda.prefetchGoogleCalendarRestore(),
);
assert.deepEqual(
  ui.googleCalendar.accounts.map((account) => account.label),
  ["pessoal@example.test"],
);
assert.match(ui.googleCalendar.error, /trabalho@example\.test/);
assert.equal(ui.googleCalendar.restoreFailed, false);
assert.ok(tokenCalls > 0);
