export const CURATED_RELEASE = Object.freeze({
  id: '2026-12-03',
  dateLabel: '3 de dezembro',
  title: 'O que há de novo no Aurora',
  intro:
    'Unificamos o visual de todas as abas, renovamos Listas em Planejar, redesenhamos o Histórico de Hábitos e deixamos o Ciclo e as cores do tema ainda melhores.',
  items: Object.freeze([
    Object.freeze({
      icon: 'note',
      badge: 'Novidade',
      tone: 'new',
      title: 'Listas renovadas em Planejar com 10 modelos prontos',
      description:
        'Comece do zero ou escolha modelos de Livros, Filmes, Restaurantes, Desejos, Presentes, Mala de viagem, Mercado e Ideias — com pastas, destaques, envio para Tarefas e cópia para o WhatsApp.',
    }),
    Object.freeze({
      icon: 'heart',
      badge: 'Novidade',
      tone: 'new',
      title: 'Ciclo com roda de fases e Histórico de Hábitos mais claro',
      description:
        'Acompanhe o ciclo na roda proporcional de fases com diário ampliado e veja sua evolução de hábitos com calendário mensal limpo ao lado do mapa de 12 meses.',
    }),
    Object.freeze({
      icon: 'palette',
      badge: 'Melhoria',
      tone: 'improvement',
      title: 'Visual unificado em todas as abas e paletas mais vivas',
      description:
        'Cabeçalhos, abas, cartões e cores agora seguem a mesma linguagem em todo o aplicativo, com tela de carregamento alinhada ao tema escolhido.',
    }),
    Object.freeze({
      icon: 'check',
      badge: 'Correção',
      tone: 'fix',
      title: 'Ações suaves, espaçamento compacto e links corrigidos',
      description:
        'Corrigimos o salto de tela ao registrar água, o botão de espaçamento Compacto em Ajustes, a sobreposição do rodapé e o link de contato nos Termos.',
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
