// Novidades: ao abrir o app, a pessoa vê numa janela só tudo o que saiu desde a última vez que viu
// as novidades (o histórico fica em release-history.js; o commit do dia com "Novidades no Aurora:" também entra).
import { RELEASE_HISTORY } from './release-history.js';

const TITLE = 'O que há de novo no Aurora';
// Quem ficou muito tempo fora vê as mudanças mais novas primeiro, até este tanto de itens.
export const MAX_PENDING_ITEMS = 12;

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

// Dia no horário de Brasília (a hora da entrega pode passar da meia-noite em UTC).
function dateLabelFor(time) {
  if (!Number.isFinite(time)) return '';
  const brasilia = new Date(time - 3 * 60 * 60 * 1000);
  return `${brasilia.getUTCDate()} de ${MONTHS[brasilia.getUTCMonth()]}`;
}

function normalizeItem(item) {
  return {
    icon: item.icon || (item.tone === 'fix' ? 'check' : 'sparkles'),
    badge: item.badge || 'Novidade',
    tone: item.tone || 'new',
    title: item.title,
    description: item.description || '',
  };
}

function normalizeRelease(release) {
  if (!release?.id || !Array.isArray(release.items) || !release.items.length) return null;
  const parsed = Date.parse(release.at || release.date || '');
  // Sem data (build antigo), o lançamento conta como o mais novo.
  const time = Number.isFinite(parsed) ? parsed : Number.MAX_SAFE_INTEGER;
  return {
    id: String(release.id),
    time,
    dateLabel: release.dateLabel || dateLabelFor(time),
    intro: release.intro || 'Veja o que mudou no Aurora desde a última atualização.',
    items: release.items.filter((item) => item?.title).map(normalizeItem),
  };
}

const rawMetadata = typeof __AURORA_RELEASE_METADATA__ === 'undefined' ? null : __AURORA_RELEASE_METADATA__;

function buildReleases(metadata) {
  const list = RELEASE_HISTORY.map(normalizeRelease).filter(Boolean);
  const fromCommit = normalizeRelease(metadata);
  if (fromCommit && !list.some((release) => release.id === fromCommit.id)) list.push(fromCommit);
  return list.sort((a, b) => a.time - b.time);
}

const RELEASES = buildReleases(rawMetadata);
const LATEST = RELEASES[RELEASES.length - 1] || null;

export const CURATED_RELEASE = RELEASE_HISTORY[0];
export const RELEASE_VERSION = LATEST?.id || '';

// A última entrega, como aparece na Ajuda.
export function getReleaseNotes(version = RELEASE_VERSION) {
  const release = RELEASES.find((item) => item.id === version);
  if (!release) return null;
  return {
    dateLabel: release.dateLabel,
    title: TITLE,
    intro: release.intro,
    items: release.items.map((item) => ({ ...item })),
  };
}

// Até quando a pessoa já viu. Vale a hora atual da última novidade vista (pelo id), para que
// mudar a hora de uma entrega no histórico não esconda nem repita novidades; a data guardada
// só vale quando o id não está mais no histórico. Contas antigas só guardavam o id.
function seenTime(prefs) {
  const known = RELEASES.find((release) => release.id === prefs?.releaseNotesSeen);
  if (known && known.time !== Number.MAX_SAFE_INTEGER) return known.time;
  const at = Date.parse(prefs?.releaseNotesSeenAt || '');
  if (Number.isFinite(at)) return at;
  return known ? known.time : null;
}

// Entregas ainda não vistas, da mais nova para a mais antiga. Sem nada guardado, só a última.
export function pendingReleases(settings) {
  if (!LATEST) return [];
  const seen = seenTime(settings?.prefs);
  if (seen === null) return settings?.prefs?.releaseNotesSeen === LATEST.id ? [] : [LATEST];
  return RELEASES.filter((release) => release.time > seen).reverse();
}

// Tudo o que mudou desde a última visita, numa janela só, separado por dia de entrega.
export function getPendingReleaseNotes(settings) {
  const releases = pendingReleases(settings);
  if (!releases.length) return null;
  let room = MAX_PENDING_ITEMS;
  let hidden = 0;
  const groups = [];
  for (const release of releases) {
    const items = release.items.slice(0, Math.max(0, room));
    hidden += release.items.length - items.length;
    room -= items.length;
    if (!items.length) continue;
    // Entregas do mesmo dia ficam juntas, embaixo de uma data só.
    const sameDay = groups.find((group) => group.dateLabel === release.dateLabel);
    if (sameDay) sameDay.items.push(...items.map((item) => ({ ...item })));
    else groups.push({ id: release.id, dateLabel: release.dateLabel, items: items.map((item) => ({ ...item })) });
  }
  const total = releases.reduce((sum, release) => sum + release.items.length, 0);
  return {
    title: TITLE,
    intro:
      releases.length > 1
        ? `Tudo o que mudou desde a sua última visita: ${total} ${total === 1 ? 'mudança' : 'mudanças'}, da mais nova para a mais antiga.`
        : releases[0].intro,
    groups,
    total,
    hidden,
  };
}

export function shouldShowReleaseNotes(settings) {
  return pendingReleases(settings).length > 0;
}

export function markReleaseNotesSeen(settings) {
  if (!LATEST || !settings?.prefs || typeof settings.prefs !== 'object') return false;
  settings.prefs.releaseNotesSeen = LATEST.id;
  const time = LATEST.time === Number.MAX_SAFE_INTEGER ? Date.now() : LATEST.time;
  settings.prefs.releaseNotesSeenAt = new Date(time).toISOString();
  return true;
}
