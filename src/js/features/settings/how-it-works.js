// Ajuda → Como funciona: um texto curto por parte do Aurora.
// `area` liga o texto a uma área opcional; sem a área ligada, o texto não aparece.
export const HOW_IT_WORKS = Object.freeze([
  Object.freeze({
    id: 'adicionar',
    ic: 'plus',
    title: 'Adicionar pelo +',
    text: 'Toque no + e escreva do seu jeito: “dentista amanhã 14h” vira tarefa, “café 12,50” vira gasto e “água 500” soma na água do dia. Antes de salvar, aparece o que vai ser criado. Para forçar uma tarefa, comece com “tarefa:”.',
  }),
  Object.freeze({
    id: 'inicio',
    ic: 'home',
    title: 'Início',
    text: 'O sol mostra quanto do dia já foi feito. Abaixo ficam o que vence hoje, as atrasadas e os hábitos do dia. Em Ajustes, Áreas e tela inicial, você escolhe o que aparece.',
  }),
  Object.freeze({
    id: 'planejar',
    ic: 'calendarCheck',
    title: 'Planejar',
    text: 'Tarefas com data, hora, lembrete, etiquetas e subtarefas, além de listas, calendário, revisão da semana e plano do ano. Tarefas sem data ficam guardadas até você escolher um dia.',
  }),
  Object.freeze({
    id: 'habitos',
    area: 'habits',
    ic: 'check',
    title: 'Hábitos',
    text: 'Marque cada hábito no dia em que fizer. A sequência mostra quantos dias seguidos você manteve, e a água do dia fica junto dos hábitos.',
  }),
  Object.freeze({
    id: 'financas',
    area: 'finances',
    ic: 'wallet',
    title: 'Finanças',
    text: 'Contas, gastos, entradas, cartão, orçamento e objetivos. O Aurora não se conecta ao banco nem pede senha bancária: você registra o que quiser.',
  }),
  Object.freeze({
    id: 'ciclo',
    area: 'cycle',
    ic: 'heart',
    title: 'Ciclo',
    text: 'Registre a menstruação e como você está em cada dia. A previsão melhora a cada ciclo registrado. O Aurora não serve como método para evitar gravidez.',
  }),
  Object.freeze({
    id: 'busca',
    ic: 'search',
    title: 'Buscar',
    text: 'A lupa no topo procura em tudo: tarefas, gastos, hábitos e registros. Os filtros deixam só o tipo que você quer.',
  }),
  Object.freeze({
    id: 'dados',
    ic: 'archive',
    title: 'Seus dados',
    text: 'Tudo fica na sua conta e sincroniza entre aparelhos. Sem internet, o Aurora guarda no aparelho e envia quando a conexão volta. O que você apaga fica 30 dias na Lixeira.',
  }),
]);
