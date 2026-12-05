export const CURATED_RELEASE = Object.freeze({
  id: '2026-12-05',
  dateLabel: '5 de dezembro',
  title: 'O que há de novo no Aurora',
  intro: 'Corrigimos a fatura do cartão e deixamos Finanças mais simples.',
  items: Object.freeze([
    Object.freeze({
      icon: 'wallet',
      badge: 'Correção',
      tone: 'fix',
      title: 'Fatura fechada separada da aberta',
      description:
        'A fatura fechada continua aparecendo até ser paga, e a projeção, o calendário e o pagamento usam o mesmo valor. Assinaturas futuras não consomem mais o limite. A Visão geral ficou mais curta, Movimentações guarda os filtros em Filtrar e o cadastro em lista fica dentro de Lançamento.',
    }),
    Object.freeze({
      icon: 'wallet',
      badge: 'Correção',
      tone: 'fix',
      title: 'Cartão: limite e fatura corrigidos',
      description:
        'Compras e parcelas agora consomem o limite mesmo quando o cartão já começou com um valor usado. Se o seu cartão foi cadastrado assim, edite-o e confira a dívida atual. Em cartões só com vencimento, compras feitas depois dele vão para a próxima fatura.',
    }),
    Object.freeze({
      icon: 'wallet',
      badge: 'Novidade',
      tone: 'new',
      title: 'Movimentações separando pendentes e pagos + captura rápida no Início',
      description:
        'O que já foi pago ou recebido desce automaticamente para uma seção própria, sem se misturar com o que ainda falta pagar. No Início, você também pode digitar gastos como “mercado 85,50” direto na barra rápida.',
    }),
    Object.freeze({
      icon: 'heart',
      badge: 'Novidade',
      tone: 'new',
      title: 'Ciclo livre em Áreas e menu e calendários unificados',
      description:
        'Qualquer pessoa pode ativar o Ciclo em Áreas e menu (mantendo o consentimento de privacidade). Planejar, Finanças, Hábitos e Ciclo agora compartilham calendários limpos em duas colunas.',
    }),
    Object.freeze({
      icon: 'note',
      badge: 'Melhoria',
      tone: 'improvement',
      title: 'Listas renovadas em Planejar e Hábitos mais leves',
      description:
        'Comece Listas com 10 modelos prontos e aproveite a tela de Hábitos sem botões duplicados, com criação guiada e catálogo de sugestões mais organizado.',
    }),
    Object.freeze({
      icon: 'check',
      badge: 'Correção',
      tone: 'fix',
      title: 'Sincronização mais segura e navegação mais rápida',
      description:
        'Suas alterações não somem se a conexão oscilar, o arraste de itens não fica preso ao alternar de janela e o carregamento das telas ficou mais leve.',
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
