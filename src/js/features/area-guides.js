export const FINANCE_PRIVACY_NOTICE =
  'O Aurora não se conecta a bancos nem solicita sua senha bancária. Você escolhe o que cadastrar ou importar; esses registros ficam associados à sua conta Aurora e são tratados conforme a Política de Privacidade.';

export const AREA_GUIDES = {
  inicio: {
    title: 'Início',
    icon: 'home',
    summary: 'Seu painel do dia: veja o que precisa de atenção agora e aja em poucos toques.',
    features: [
      {
        icon: 'calendarCheck',
        title: 'Pulso do dia e bloco Hoje',
        text: 'Veja em um olhar suas tarefas do dia, hidratação, saldo, ciclo e hábitos, além da lista de atrasadas e prioridades de hoje.',
        where: 'Topo do Início',
      },
      {
        icon: 'plus',
        title: 'Captura rápida e botão +',
        text: 'Anote uma tarefa no campo “O que entra no seu dia?” ou toque no + no topo para criar tarefa, lista, hábito, água ou lançamento. No campo valem “!” para prioridade alta, #etiquetas e “tarefa:” no começo para forçar uma tarefa.',
        where: 'Topo do app → +',
      },
      {
        icon: 'search',
        title: 'Busca global em qualquer tela',
        text: 'Encontre tarefas, listas, hábitos, lançamentos ou registros do ciclo pelo menu do seu perfil ou pelo atalho Ctrl+K (ou /).',
        where: 'Perfil → Buscar no Aurora',
      },
      {
        icon: 'sliders',
        title: 'Modos e blocos personalizados',
        text: 'Alterne entre os modos Foco, Rotina e Visão geral, escolha quais blocos aparecem e reordene a tela do seu jeito.',
        where: 'Ajustes → Tela inicial',
      },
    ],
    steps: [
      {
        title: 'Veja o que importa hoje',
        text: 'Confira os cartões de pulso no topo e os itens atrasados ou programados em Hoje.',
      },
      {
        title: 'Marque e registre rápido',
        text: 'Conclua tarefas, acompanhe sua semana e use o botão + no topo sempre que precisar anotar algo novo.',
      },
      {
        title: 'Adapte o painel à sua rotina',
        text: 'Em Ajustes → Tela inicial e Áreas e menu, ligue só as áreas que usa e escolha quais blocos aparecem no Início.',
      },
    ],
    tips: [
      'No desktop, pressione Ctrl+K (ou /) em qualquer tela para abrir a busca global. No celular, ela está em Perfil → Buscar no Aurora.',
      'No domingo, o painel pode lembrar você de abrir a Revisão semanal para fechar a semana com calma.',
    ],
  },
  planejar: {
    title: 'Planejar',
    icon: 'calendarCheck',
    summary: 'Organize tarefas do dia a dia, calendário unificado, revisão da semana e plano anual.',
    features: [
      {
        icon: 'list',
        title: 'Filtros, busca e ordem manual',
        text: 'Filtre por Todas, Pendentes, Atrasadas ou #etiquetas, busque por palavra e ordene por prazo, prioridade, recentes ou arrastando manualmente.',
        where: 'Aba Tarefas',
      },
      {
        icon: 'note',
        title: 'Criar várias tarefas de uma vez',
        text: 'Digite ou cole uma tarefa por linha com data, hora e #etiqueta (ex.: “Dentista amanhã 14h30 #saúde”) para criar todas de uma só vez.',
        where: 'Topo → seta ao lado de Nova tarefa',
      },
      {
        icon: 'target',
        title: 'Plano anual com progresso real',
        text: 'Defina metas por trimestre, use ideias prontas ou ligue cada meta a tarefas ou hábitos para acompanhar o progresso automaticamente.',
        where: 'Aba Plano anual',
      },
      {
        icon: 'calendar',
        title: 'Calendário + Google Agenda',
        text: 'Visualize tarefas e compromissos do Google Agenda juntos no mês ou na semana. Conecte sua conta em Ajustes → Agendas.',
        where: 'Aba Calendário',
      },
      {
        icon: 'note',
        title: 'Listas e coleções prontas',
        text: 'Monte listas de livros, filmes, restaurantes, desejos, viagens, mercado ou ideias com 10 modelos prontos, pastas, destaques e cópia para WhatsApp — sem misturar com tarefas.',
        where: 'Aba Listas',
      },
      {
        icon: 'chart',
        title: 'Revisão semanal',
        text: 'Veja o que foi concluído na semana, reorganize o que ficou pendente e registre uma reflexão rápida antes da próxima semana.',
        where: 'Aba Revisão',
      },
    ],
    steps: [
      {
        title: 'Adicione tarefas do jeito mais rápido',
        text: 'Use Nova tarefa para preencher prazo, prioridade, repetição e etiquetas, ou abra a seta ao lado dele e escolha Várias de uma vez para lançar uma lista inteira de uma vez.',
      },
      {
        title: 'Alterne entre as visões',
        text: 'Use Tarefas para executar, Listas para compras e lembretes soltos, Calendário para ver prazos e Google Agenda, Plano anual para metas maiores e Revisão para fechar a semana.',
      },
      {
        title: 'Mantenha tudo em movimento',
        text: 'Toque numa tarefa para editar detalhes, adiar o prazo ou adicionar recorrência; tarefas recorrentes geram a próxima ocorrência ao concluir.',
      },
    ],
    tips: [
      'No celular, deslize uma tarefa para o lado para concluir ou agir sem abrir o formulário.',
      'No modo de ordenação Manual, você pode arrastar as tarefas para escolher exatamente a ordem que quer seguir.',
    ],
  },
  financas: {
    title: 'Finanças',
    icon: 'wallet',
    summary: 'Controle manual e privado das suas contas, cartões, lançamentos, orçamentos e relatórios.',
    features: [
      {
        icon: 'eyeOff',
        title: 'Sem conexão bancária',
        text: 'O aurora não se conecta ao seu banco nem pede senhas: tudo é lançado por você. Os detalhes estão na Política de Privacidade.',
        where: 'Ajustes → Conta e ajuda',
      },
      {
        icon: 'wallet',
        title: 'Resumo e modo discreto',
        text: 'Acompanhe saldo total, o que vence e as entradas e saídas do mês. Toque no ícone de olho no topo para ocultar todos os valores.',
        where: 'Visão geral e Topo → 👁',
      },
      {
        icon: 'list',
        title: 'Lançamentos e entrada em lote',
        text: 'Registre receitas, despesas, parcelas e transferências entre contas. Toque em Lançamento e em "Cadastrar vários" para registrar uma lista de uma vez.',
        where: 'Aba Movimentações',
      },
      {
        icon: 'card',
        title: 'Contas e cartões de crédito',
        text: 'Cadastre contas correntes, carteiras e cartões com fechamento e vencimento para acompanhar faturas e registrar pagamentos.',
        where: 'Visão geral → Contas e cartões',
      },
      {
        icon: 'target',
        title: 'Orçamentos, fixas e metas',
        text: 'Defina tetos de gasto por categoria, configure contas fixas recorrentes, acompanhe metas de economia e crie regras automáticas de categoria.',
        where: 'Aba Planejamento',
      },
      {
        icon: 'chart',
        title: 'Relatórios e comparativos',
        text: 'Compare meses, veja para onde vai a maior parte dos gastos por categoria e acompanhe a evolução do saldo ao longo do tempo.',
        where: 'Planejamento → Relatórios',
      },
    ],
    steps: [
      {
        title: 'Cadastre suas contas e cartões',
        text: 'Na Visão geral, em Contas e cartões, cadastre manualmente cada conta ou carteira com o saldo inicial e, se usar, adicione seus cartões de crédito.',
      },
      {
        title: 'Registre entradas, saídas e transferências',
        text: 'Lance movimentações com valor, data, conta e categoria. Ao mover dinheiro entre contas suas, use Transferência para não duplicar receita nem despesa.',
      },
      {
        title: 'Planeje e acompanhe o mês',
        text: 'Configure orçamentos e contas fixas em Planejamento e confira o andamento na Visão geral e em Planejamento → Relatórios.',
      },
    ],
    tips: [
      'Toque no olho no topo de Finanças para esconder os valores sempre que abrir o app em público.',
      'Crie regras em Planejamento → Gerenciar categorias para preencher a categoria automaticamente ao digitar uma descrição parecida.',
    ],
    note: FINANCE_PRIVACY_NOTICE,
  },
  habitos: {
    title: 'Hábitos',
    icon: 'sparkles',
    summary: 'Acompanhe sua rotina diária, água, peso e evolução histórica sem complicação.',
    features: [
      {
        icon: 'check',
        title: 'Acompanhe o dia sem distrações',
        text: 'Na aba Hoje, toque no círculo para marcar e na setinha para abrir a semana. Use Gerenciar para editar, pausar, arquivar, excluir ou reorganizar hábitos.',
        where: 'Abas Hoje e Gerenciar',
      },
      {
        icon: 'calendarCheck',
        title: 'Registre outros dias e organize a rotina',
        text: 'Use Registrar outro dia na tela Hoje para marcar vários hábitos em uma data passada. Hábitos pausados e os programados para outros dias ficam em Gerenciar.',
        where: 'Abas Hoje e Gerenciar',
      },
      {
        icon: 'droplet',
        title: 'Tipos de registro, água e peso',
        text: 'Crie hábitos de check simples, anotação diária, escolha de opções, Beber água (meta estimada por peso/idade e botões rápidos de mL) ou Medir peso.',
        where: 'Novo hábito → Como registrar?',
      },
      {
        icon: 'grip',
        title: 'Criação em lote, ideias e organização',
        text: 'Adicione vários hábitos de uma vez, explore Ideias com filtros, edite e pause hábitos ou escolha a ordem da lista.',
        where: 'Aba Gerenciar',
      },
      {
        icon: 'chart',
        title: 'Histórico, insights e 12 meses',
        text: 'Veja o ritmo da semana, sequências em risco, seu melhor dia, calendário mensal clicável (para corrigir dias passados) e mapa dos últimos 12 meses.',
        where: 'Aba Histórico',
      },
    ],
    steps: [
      {
        title: 'Crie ou escolha uma ideia',
        text: 'No primeiro uso, escolha uma ideia na tela. Depois, encontre Ideias de hábitos em Gerenciar. Toque em Novo hábito para criar do zero e definir dias, meta, ícone e cor.',
      },
      {
        title: 'Marque hoje ou pule sem culpa',
        text: 'Na aba Hoje, toque no círculo para concluir. Se não der, abra o menu ⋯ e escolha Pular hoje para preservar sua sequência sem contar como falha.',
      },
      {
        title: 'Acompanhe água com facilidade',
        text: 'No hábito “Beber água”, informe o peso para estimar a meta e registre cada volume em mL pelos atalhos rápidos. Ao atingir a meta, o dia é concluído automaticamente.',
      },
    ],
    tips: [
      'Definir uma meta semanal (por exemplo, 3 vezes por semana) deixa o hábito mais flexível sem exigir todos os dias.',
      'Toque em ⋯ → Ver histórico em qualquer hábito para ir direto ao calendário mensal e anual dele.',
    ],
  },
  ciclo: {
    title: 'Ciclo',
    icon: 'heart',
    summary: 'Registre períodos, sintomas e medicações com privacidade e veja padrões do seu corpo.',
    features: [
      {
        icon: 'eyeOff',
        title: 'Modo discreto instantâneo',
        text: 'Toque no ícone de olho no topo para ocultar imediatamente datas, sintomas e previsões sempre que precisar de privacidade.',
        where: 'Topo → 👁',
      },
      {
        icon: 'blood',
        title: 'Registro rápido de períodos',
        text: 'Use Começou hoje em 1 toque, registre períodos atuais ou anteriores e corrija datas de início e fim quando quiser.',
        where: 'Visão geral → Registrar período',
      },
      {
        icon: 'calendar',
        title: 'Diário completo por dia',
        text: 'Toque em qualquer dia no calendário para anotar fluxo, sintomas (dor, humor, digestão, pele, sono), medicação/anticoncepcional, vida íntima e notas.',
        where: 'Calendário → Toque em um dia',
      },
      {
        icon: 'activity',
        title: 'Previsão em faixa e padrões',
        text: 'Com ciclos registrados, acompanhe a fase estimada, a janela prevista do próximo período, histórico de durações e sintomas mais frequentes por fase.',
        where: 'Visão geral e Histórico',
      },
    ],
    steps: [
      {
        title: 'Registre seu período',
        text: 'Toque em Começou hoje ou Registrar período para marcar o início e, quando encerrar, o fim. Você também pode lançar períodos anteriores para gerar médias mais precisas.',
      },
      {
        title: 'Anote o que fizer sentido no calendário',
        text: 'Selecione qualquer dia para registrar intensidade do fluxo, sintomas, medicação e observações — todos os campos são opcionais.',
      },
      {
        title: 'Acompanhe fases e tendências',
        text: 'Conforme seu histórico cresce, o Aurora calcula médias de duração, previsão em faixa do próximo período e padrões de sintomas.',
      },
    ],
    tips: [
      'Registrar 2 ou 3 períodos anteriores já libera estimativas mais úteis de duração e janela do próximo ciclo.',
      'Use o modo discreto (👁) para esconder a tela inteira sem sair do app.',
    ],
    note: 'As estimativas são informativas, baseadas nos registros feitos no Aurora, e não substituem avaliação profissional nem servem como método contraceptivo.',
  },
};

export const AREA_GUIDE_IDS = Object.keys(AREA_GUIDES);
const KNOWN_AREA_TUTORIAL_IDS = new Set([...AREA_GUIDE_IDS, 'config']);

export function normalizeAreaTutorialsSeen(value) {
  return Array.isArray(value)
    ? [...new Set(value.filter((route) => typeof route === 'string' && KNOWN_AREA_TUTORIAL_IDS.has(route)))]
    : [];
}

export function isValidAreaTutorialsSeen(value) {
  return (
    Array.isArray(value) &&
    value.every((route) => typeof route === 'string' && KNOWN_AREA_TUTORIAL_IDS.has(route)) &&
    new Set(value).size === value.length
  );
}
