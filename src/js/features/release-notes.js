export const CURATED_RELEASE = Object.freeze({
  id: '2026-12-02',
  dateLabel: '2 de dezembro',
  title: 'O que há de novo no Aurora',
  intro: 'Preparamos melhorias para deixar sua rotina mais simples de acompanhar no celular e no computador.',
  items: Object.freeze([
    Object.freeze({
      icon: 'check',
      badge: 'Novidade',
      tone: 'new',
      title: 'Listas em Planejar de cara nova',
      description:
        'Cada lista tem seu cartão. Edite nomes e itens direto, adicione observações, reordene e mova itens entre listas.',
    }),
    Object.freeze({
      icon: 'sparkles',
      badge: 'Melhoria',
      tone: 'improvement',
      title: 'Visual mais limpo',
      description:
        'Início, Planejar, Finanças, Hábitos, Ciclo e Perfil com menos repetição e mais espaço para o que importa.',
    }),
    Object.freeze({
      icon: 'help',
      badge: 'Melhoria',
      tone: 'improvement',
      title: 'Privacidade e termos atualizados',
      description:
        'A Política de Privacidade e os Termos de Uso foram revisados. Você encontra os dois em Ajustes → Conta e ajuda.',
    }),
    Object.freeze({
      icon: 'calendarCheck',
      badge: 'Melhoria',
      tone: 'improvement',
      title: 'Carregamento mais leve',
      description:
        'Partes do app agora são carregadas só quando necessário.',
    }),
  ]),
});

const rawMetadata = typeof __AURORA_RELEASE_METADATA__ === 'undefined' ? null : __AURORA_RELEASE_METADATA__;

function explicitReleaseFromMetadata(metadata) {
  if (!metadata || typeof metadata !== 'object' || !metadata.id) return null;
  if (Array.isArray(metadata.items) && metadata.items.length > 0) {
    return {
      id: metadata.id,
      dateLabel: metadata.dateLabel || '',
      title: metadata.title || 'O que há de novo no Aurora',
      intro: metadata.intro || 'Veja as melhorias mais recentes desta atualização.',
      items: metadata.items.map((item) => ({
        icon: item.icon || 'sparkles',
        badge: item.badge || 'Novidade',
        tone: item.tone || 'new',
        title: item.title,
        description: item.description || '',
      })),
    };
  }
  return null;
}

const activeRelease = explicitReleaseFromMetadata(rawMetadata) || CURATED_RELEASE;

export const RELEASE_VERSION = activeRelease.id;

export function getReleaseNotes(version = RELEASE_VERSION) {
  if (version !== activeRelease.id || !activeRelease.items.length) return null;
  return {
    dateLabel: activeRelease.dateLabel,
    title: activeRelease.title,
    intro: activeRelease.intro,
    items: activeRelease.items.map((item) => ({ ...item })),
  };
}

export function shouldShowReleaseNotes(settings, version = RELEASE_VERSION) {
  if (!getReleaseNotes(version)) return false;
  return settings?.prefs?.releaseNotesSeen !== version;
}

export function markReleaseNotesSeen(settings, version = RELEASE_VERSION) {
  if (!getReleaseNotes(version) || !settings?.prefs || typeof settings.prefs !== 'object') return false;
  settings.prefs.releaseNotesSeen = version;
  return true;
}
