// Carrega src/js/app/google-agenda.js no Node, trocando as partes de tela por versões mínimas,
// para testar como as contas do Google Agenda voltam ao abrir o app.
const stubs = {
  "./render.js":
    "export const render = () => { globalThis.__agendaRenders = (globalThis.__agendaRenders || 0) + 1; };",
  "./samples-backup.js":
    "export const toast = (...args) => { (globalThis.__agendaToasts ||= []).push(args); };",
  "./core.js": "export const norm = (value) => String(value).toLowerCase();",
  "./state.js":
    "export const S = { tasks: [] }; export const ui = globalThis.__agendaUi; export let accountSession = globalThis.__agendaSession;",
  "../utils/dom.js":
    'export const h = (strings, ...values) => strings.raw.join(""); export const raw = (value) => value;',
  "../utils/icons.js": 'export const icon = () => "";',
  "../services/google-calendar-connections.js":
    "export const createGoogleConnections = (client) => globalThis.__agendaConnections(client);",
  "../services/early-account-load.js":
    "export const takeEarlyGoogleConnections = async () => null;",
};

export async function resolve(specifier, context, nextResolve) {
  if (
    context.parentURL?.endsWith("/src/js/app/google-agenda.js") &&
    Object.hasOwn(stubs, specifier)
  ) {
    return { url: `aurora-stub:${specifier}`, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url.startsWith("aurora-stub:")) {
    return {
      format: "module",
      source: stubs[url.slice("aurora-stub:".length)],
      shortCircuit: true,
    };
  }
  const result = await nextLoad(url, context);
  if (
    url.endsWith("/src/js/app/google-agenda.js") ||
    url.endsWith("/src/js/services/google-calendar.js")
  ) {
    const source = String(result.source).replaceAll(
      "import.meta.env?.VITE_GOOGLE_CALENDAR_CLIENT_ID",
      '"agenda-test.apps.googleusercontent.com"',
    );
    return { ...result, source };
  }
  return result;
}
