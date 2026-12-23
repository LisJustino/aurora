// @ts-check
// Se há novidade que a pessoa não viu. A lista inteira é pesada e só abre em Novidades: aqui basta a data da última,
// que vite.config.js lê da lista.
const LATEST = import.meta.env?.VITE_LATEST_NEWS || '';

/**
 * @param {{ prefs?: { releaseNotesSeenAt?: string } }} settings
 * @param {string} [latest] data da última entrega
 */
export function hasNews({ prefs }, latest = LATEST) {
  if (!prefs || !latest) return false;
  return !(Date.parse(prefs.releaseNotesSeenAt || '') >= Date.parse(latest));
}

/** A hora da entrega pode estar uns minutos à frente do relógio do aparelho. @param {any} account @param {Date} now */
export function markNewsSeen({ settings: { prefs } }, now, latest = LATEST) {
  prefs.releaseNotesSeenAt = new Date(Math.max(now.getTime(), Date.parse(latest) || 0)).toISOString();
}
