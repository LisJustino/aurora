// Histórico das novidades mostradas no app. A cada correção ou produto novo enviado, entra uma
// entrada nova no FIM desta lista, com a data e a hora da entrega (horário de Brasília).
// Quem abre o app vê, numa janela só, tudo o que saiu desde a última vez que viu as novidades.
//
// Cada item: { badge: 'Novidade' | 'Melhoria' | 'Correção', tone: 'new' | 'improvement' | 'fix', icon, title, description }.
// Texto para quem usa o app: sem nome de arquivo, de tabela ou de ferramenta.

const NEW = Object.freeze({ badge: 'Novidade', tone: 'new' });
const BETTER = Object.freeze({ badge: 'Melhoria', tone: 'improvement' });
const FIX = Object.freeze({ badge: 'Correção', tone: 'fix' });

const item = (kind, icon, title, description) => Object.freeze({ ...kind, icon, title, description });

export const RELEASE_HISTORY = Object.freeze([
  Object.freeze({
    id: '2026-12-05',
    at: '2026-12-05T12:00:00-03:00',
    intro: 'Corrigimos a fatura do cartão e deixamos Finanças mais simples.',
    items: Object.freeze([
      item(
        FIX,
        'wallet',
        'Fatura fechada separada da aberta',
        'A fatura fechada continua aparecendo até ser paga, e a projeção, o calendário e o pagamento usam o mesmo valor. Assinaturas futuras não consomem mais o limite. A Visão geral ficou mais curta, Movimentações abre no mês atual e os lançamentos levam a categoria certa.',
      ),
      item(
        FIX,
        'wallet',
        'Cartão: limite e fatura corrigidos',
        'Compras e parcelas agora consomem o limite mesmo quando o cartão já começou com um valor usado. Se o seu cartão foi cadastrado assim, edite-o e confira a dívida atual. Em cartões só com vencimento, compras depois do fechamento vão para a fatura seguinte.',
      ),
      item(
        NEW,
        'wallet',
        'Movimentações separando pendentes e pagos + captura rápida no Início',
        'O que já foi pago ou recebido desce automaticamente para uma seção própria, sem se misturar com o que ainda falta pagar. No Início, você também pode digitar gastos como “mercado 85,50” direto na barra rápida.',
      ),
      item(
        NEW,
        'heart',
        'Ciclo livre em Áreas e menu e calendários unificados',
        'Qualquer pessoa pode ativar o Ciclo em Áreas e menu (mantendo o consentimento de privacidade). Planejar, Finanças, Hábitos e Ciclo agora compartilham calendários limpos em duas colunas.',
      ),
      item(
        BETTER,
        'note',
        'Listas renovadas em Planejar e Hábitos mais leves',
        'Comece Listas com 10 modelos prontos e aproveite a tela de Hábitos sem botões duplicados, com criação guiada e catálogo de sugestões mais organizado.',
      ),
      item(
        FIX,
        'check',
        'Sincronização mais segura e navegação mais rápida',
        'Suas alterações não somem se a conexão oscilar, o arraste de itens não fica preso ao alternar de janela e o carregamento das telas ficou mais leve.',
      ),
    ]),
  }),
  Object.freeze({
    id: '2026-12-09',
    at: '2026-12-09T23:52:00-03:00',
    intro: 'Pequenas correções em Finanças e nos menus.',
    items: Object.freeze([
      item(
        FIX,
        'wallet',
        'Contas e cartões de volta na visão do mês',
        'A seção de contas e cartões voltou a aparecer, e os filtros dos lançamentos ficam visíveis no computador.',
      ),
      item(
        FIX,
        'check',
        'Menus que cabem na tela',
        'Os menus de opções abrem para cima quando não cabem embaixo, sem ficar atrás da barra de navegação.',
      ),
    ]),
  }),
  Object.freeze({
    id: '2026-12-10',
    at: '2026-12-10T23:02:00-03:00',
    intro: 'O Aurora ganhou cara nova: o sol que nasce.',
    items: Object.freeze([
      item(
        NEW,
        'sun',
        'Visual novo',
        'Um meio sol mostra o progresso em todo o app, com cinco cores da marca, tema escuro cacau e texto no tamanho que você usa no celular.',
      ),
      item(
        NEW,
        'plus',
        '“+” para registrar qualquer coisa',
        'Escreva “mercado 85,50” ou “dentista amanhã 15h” e veja antes como vai ficar. A lupa no topo busca em todo o app.',
      ),
      item(
        NEW,
        'home',
        'Início mais claro',
        'O sol do dia junta tarefas e hábitos, os avisos aparecem um por vez e à noite você vê o que ficou aberto e a lista de amanhã. Dá para arrumar a ordem dos blocos.',
      ),
      item(
        BETTER,
        'sliders',
        'Ajustes e Ajuda mais curtos',
        'Ajustes viraram uma lista curta com busca, e a Ajuda explica cada parte do Aurora em poucas linhas.',
      ),
    ]),
  }),
  Object.freeze({
    id: '2026-12-11-manha',
    at: '2026-12-11T08:00:00-03:00',
    intro: 'Todas as telas no visual novo.',
    items: Object.freeze([
      item(
        NEW,
        'calendar',
        'Planejar, Hábitos, Finanças e Ciclo de cara nova',
        'Cada tela ganhou o seu meio sol: o que está livre no mês, a água do dia, a semana dos hábitos e o dia do ciclo.',
      ),
      item(
        NEW,
        'note',
        'Diário e revisão da semana',
        'Escreva como foi o dia no fim do Início. A revisão da semana mostra os destaques, e o plano do ano aparece em sóis.',
      ),
      item(
        BETTER,
        'check',
        'Gestos nas tarefas',
        'Arraste a tarefa para a direita para concluir e para a esquerda para adiar. No computador, o menu fica na lateral.',
      ),
    ]),
  }),
  // Novidades que já estavam no ar às 11h42 de 11/12 (antes de juntar o dia num commit só). Mesmo id e
  // mesma hora da entrega, para quem já viu não ver de novo e quem não viu ainda receber.
  Object.freeze({
    id: 'novidades-bc787241ae85',
    at: '2026-12-11T14:42:01Z',
    intro: 'Veja o que mudou no Aurora desde a última atualização.',
    items: Object.freeze([
      item(
        NEW,
        'sparkles',
        'Visual novo do Aurora',
        'O meio sol virou a marca do app, com cores novas, tema escuro em tom cacau e o céu acompanhando a hora do dia em todas as telas.',
      ),
      item(
        NEW,
        'sparkles',
        'Início refeito',
        'O sol do dia junta tarefas e hábitos, os avisos aparecem um por vez e, à noite, você já vê a lista de amanhã. Em Arrumar o Início você escolhe o que aparece.',
      ),
      item(
        NEW,
        'sparkles',
        'Planejar com mais recursos',
        'Revisão da semana, plano do ano, diário de hoje, pomodoro em tela cheia e listas com quantidade e seções.',
      ),
      item(
        NEW,
        'sparkles',
        'Hábitos, Finanças e Ciclo de cara nova',
        'A água enche o meio sol, a semana de hábitos aparece em meio-sóis, o mês de Finanças mostra quanto está livre e o Ciclo mostra as fases num meio sol. As ideias de hábitos agora ficam em cartões, dois por linha.',
      ),
      item(
        NEW,
        'sparkles',
        'Mais rápido de usar',
        'O botão + para adicionar fica sempre à mão. Na lista de tarefas, deslize para a direita para concluir e para a esquerda para adiar. No computador, o menu fica na lateral.',
      ),
      item(
        NEW,
        'sparkles',
        'Entrar com código por e-mail',
        'Na tela de entrar, você pode receber um código no seu e-mail em vez de digitar a senha.',
      ),
      item(
        BETTER,
        'sparkles',
        'Abre mais rápido e se atualiza sozinho',
        'O Início aparece na hora e traz seus dados e a Agenda Google mais cedo. E agora, quando sai uma versão nova, o Aurora se atualiza sozinho.',
      ),
      item(
        FIX,
        'check',
        'Agenda Google e Planejar',
        'O e-mail da conta aparece inteiro embaixo de cada evento, e a dica de deslizar em Planejar não fica mais por cima dos menus.',
      ),
    ]),
  }),
  Object.freeze({
    id: '2026-12-11-tarde',
    at: '2026-12-11T12:17:00-03:00',
    intro: 'Hábitos mais completos e listas para fazer junto.',
    items: Object.freeze([
      item(
        NEW,
        'note',
        'Listas compartilhadas',
        'Numa lista sua, toque em ⋯ › Compartilhar para gerar um link de convite, para editar ou só ver. As listas de outras pessoas aparecem em Compartilhadas.',
      ),
      item(
        NEW,
        'leaf',
        'Hábitos do seu jeito',
        'Escolha se o hábito é para fazer, contar uma quantidade ou evitar, em que momento do dia ele entra e pause com data para voltar.',
      ),
      item(
        BETTER,
        'cloud',
        'Ponto dourado no que ainda não foi enviado',
        'Lançamentos e hábitos feitos sem internet ficam marcados até chegarem à sua conta.',
      ),
    ]),
  }),
  Object.freeze({
    id: '2026-12-11-financas-ciclo',
    at: '2026-12-11T12:36:00-03:00',
    intro: 'Finanças em duas partes e um Ciclo que fala a sua língua.',
    items: Object.freeze([
      item(
        NEW,
        'wallet',
        'Finanças em Mês e Planos',
        'Mês mostra o dia a dia. Planos junta orçamento, objetivos, fixos e parcelas, previsão, cartões e relatórios.',
      ),
      item(
        NEW,
        'target',
        'Orçamento do mês',
        'Defina quanto quer gastar no mês inteiro em Planos › Orçamento. Se passar, o Mês avisa.',
      ),
      item(
        NEW,
        'repeat',
        '“Parece fixo”',
        'Quando um gasto se repete todo mês com valor parecido, o Aurora pergunta se ele vira fixo. Se não for, é só dizer, que não perguntamos de novo.',
      ),
      item(
        BETTER,
        'wallet',
        'Parcelas e categorias',
        'Cada parcela diz “Parcela 3 de 10”, e o bloco de parcelas mostra quanto falta. A categoria de um gasto repetido vem como da última vez.',
      ),
      item(
        NEW,
        'heart',
        'Previsão do ciclo em faixa',
        'Se os seus ciclos variam, a próxima menstruação aparece como “entre 5 e 9 de janeiro”, com o dia mais provável. Os padrões dos sintomas viram frases curtas.',
      ),
      item(BETTER, 'user', 'Cadastro mais curto', 'O cadastro tem 4 passos e termina na cor do app.'),
    ]),
  }),
  Object.freeze({
    id: '2026-12-11-novidades',
    at: '2026-12-11T13:59:00-03:00',
    intro: 'Agora você não perde nenhuma novidade.',
    items: Object.freeze([
      item(
        BETTER,
        'sparkles',
        'Tudo o que mudou desde a sua última visita',
        'Ao abrir o Aurora depois de um tempo, você vê numa janela só as novidades e correções que saíram desde a última vez, da mais nova para a mais antiga.',
      ),
    ]),
  }),
  // Entrega da tarde de 11/12. O id é o mesmo das "Novidades no Aurora:" do commit do dia, para não
  // aparecer duas vezes, e a hora fica depois da entrega das 15h44 já vista.
  Object.freeze({
    id: 'novidades-1cde4c4e266a',
    at: '2026-12-11T14:00:00-03:00',
    intro: 'Entrar ficou mais bonito, Finanças mostra tudo no topo e você pode baixar os seus dados.',
    items: Object.freeze([
      item(
        NEW,
        'sun',
        'Entrar com o sol nascendo',
        'As telas de entrar e de criar conta abrem com o sol subindo no horizonte.',
      ),
      item(
        NEW,
        'user',
        'Cadastro uma pergunta por vez',
        'Começa com o que você quer acompanhar, e o Aurora já abre com essas áreas ligadas.',
      ),
      item(
        NEW,
        'sparkles',
        'Código de 6 números',
        'Para entrar sem senha, digite os 6 números que chegam no seu e-mail.',
      ),
      item(
        BETTER,
        'wallet',
        'Finanças mais fácil de ver',
        'Logo abaixo do saldo você vê suas contas, seus cartões e seus objetivos, sem precisar descer a tela. Cada cartão mostra a fatura, o vencimento e quanto do limite já usou.',
      ),
      item(
        NEW,
        'wallet',
        'Cartões nas cores do seu banco',
        'Cada cartão de crédito aparece como um cartãozinho com a cor do banco que você escolheu ao cadastrar, como o roxo do Nubank.',
      ),
      item(
        NEW,
        'download',
        'Baixar meus dados',
        'Em Ajustes > Privacidade e dados, você baixa uma planilha de cada área, o resumo do ciclo em PDF ou tudo num arquivo .zip. Os arquivos são montados no seu aparelho e não ficam guardados no Aurora.',
      ),
      item(
        NEW,
        'download',
        'Resumo do ciclo em PDF',
        'No Resumo para consulta do Ciclo, o botão Baixar PDF salva o arquivo direto, pronto para levar à consulta.',
      ),
      item(
        BETTER,
        'user',
        'Apagar a conta em três passos',
        'Em Ajustes, apagar a conta agora pergunta o motivo (se quiser dizer), oferece baixar uma cópia dos seus dados e só então pede para digitar APAGAR.',
      ),
      item(
        BETTER,
        'sparkles',
        'Página inicial com as telas novas',
        'Os exemplos da página inicial agora mostram o meio sol, como no app. As páginas de endereço errado e de sem conexão ganharam um sol apagado.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-2ad45e469095',
    at: '2026-12-11T14:01:00-03:00',
    intro: 'Agora dá para apoiar o Aurora com Pix, direto do app do seu banco.',
    items: Object.freeze([
      item(
        NEW,
        'heart',
        'Apoiar o Aurora com Pix',
        'Em Ajustes > Apoiar o Aurora, você copia a chave Pix ou lê o QR code no app do seu banco e escolhe o valor. O Pix é feito no seu banco, e o Aurora não recebe dados do pagamento.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-9534234a7976',
    at: '2026-12-11T14:02:00-03:00',
    intro: 'Um ajuste em Finanças no celular.',
    items: Object.freeze([
      item(
        FIX,
        'check',
        'Botão de pago no lugar certo',
        'No celular, o botão de marcar como pago volta a ficar na mesma linha do lançamento, ao lado do valor, em vez de cair sozinho embaixo do texto.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-0682a50093e7',
    at: '2026-12-11T14:20:00-03:00',
    intro: 'Três ajustes: textos pequenos, o Diário de hoje e o dia escolhido no Planejar.',
    items: Object.freeze([
      item(
        FIX,
        'check',
        'Textos pequenos mais fáceis de ler',
        'O rótulo da fatura no cartão de crédito e os valores do gráfico de despesas em Finanças agora têm pelo menos 12 px, como o resto do app.',
      ),
      item(
        FIX,
        'check',
        'Diário de hoje arrumado no Início',
        'O título fica fora do cartão, como em Hoje, com Dias anteriores à direita, e o texto, os sóis do humor e a pergunta ficam num cartão branco só.',
      ),
      item(
        FIX,
        'check',
        'Dia escolhido no Planejar completo',
        'Ao tocar num dia da semana, aparecem também os eventos da Agenda Google e as contas daquele dia, e Ver no calendário abre esse mesmo dia, em vez de voltar para hoje.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-bb3edced35cd',
    at: '2026-12-11T14:26:00-03:00',
    intro: 'Dois ajustes: as opções de cada tela no topo e a Ajuda mais arrumada.',
    items: Object.freeze([
      item(
        FIX,
        'check',
        'Opções no topo',
        'Em Planejar, Hábitos e Finanças, os atalhos para as outras partes da tela agora aparecem logo no começo.',
      ),
      item(
        FIX,
        'check',
        'Ajuda mais arrumada',
        'Os cartões da Ajuda e dos Ajustes ganharam espaço entre si, e as Perguntas comuns ficaram alinhadas com o resto.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-837b2460970e',
    at: '2026-12-11T14:40:00-03:00',
    intro: 'O mês das Finanças pode começar no dia do salário, e o Ciclo ganhou um objetivo.',
    items: Object.freeze([
      item(
        NEW,
        'wallet',
        'Mês no dia do salário',
        'Em Finanças, Planos, você escolhe o dia em que o seu mês começa, e o Mês, os limites e os relatórios passam a seguir esse período.',
      ),
      item(
        NEW,
        'flower',
        'Objetivo no Ciclo',
        'Escolha entre acompanhar o ciclo, tentar engravidar, gravidez ou transição para a menopausa, e o Ciclo mostra o que importa para cada um.',
      ),
      item(
        BETTER,
        'shield',
        'Política de Privacidade 2.6',
        'Explica os dados novos do objetivo do Ciclo e pede um novo aceite.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-bb77527141ef',
    at: '2026-12-11T15:00:00-03:00',
    intro:
      'Quatro novidades em Finanças: dinheiro que vai voltar, dividir despesas, código do boleto e saldo do investimento.',
    items: Object.freeze([
      item(
        NEW,
        'undo',
        'Vai voltar',
        'Numa despesa, marque quanto alguém vai te devolver e acompanhe em Finanças até tocar em "Voltou".',
      ),
      item(NEW, 'wallet', 'Dividir', 'Divida uma despesa em partes iguais e o Aurora calcula quanto volta para você.'),
      item(NEW, 'copy', 'Código do boleto ou Pix', 'Guarde o código na conta fixa e copie direto em "A vencer".'),
      item(
        NEW,
        'chart',
        'Saldo do investimento por mês',
        'Ao salvar o saldo de um investimento, ele fica guardado no mês, com quanto rendeu.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-50e94823ef53',
    at: '2026-12-11T15:30:00-03:00',
    intro:
      'A Agenda Google volta sozinha, nada fica guardado no celular sem internet e botões e avisos ficaram mais fáceis.',
    items: Object.freeze([
      item(
        FIX,
        'calendar',
        'Agenda Google',
        'Suas agendas conectadas voltam sozinhas ao abrir o Aurora, sem pedir para conectar de novo.',
      ),
      item(
        FIX,
        'shield',
        'Sem internet, nada fica guardado no celular',
        'O que você muda espera a conexão com o Aurora aberto, como a Política de Privacidade promete, e a cópia que versões antigas deixavam no aparelho é apagada.',
      ),
      item(
        BETTER,
        'cloud',
        'Abrir sem internet',
        'O Aurora avisa com uma frase simples e abre sozinho assim que a conexão voltar, sem precisar tocar em nada. Se a abertura demorar, ele também avisa.',
      ),
      item(
        BETTER,
        'sparkles',
        'Botões mais fáceis de tocar',
        'As opções no topo das telas, o Desfazer, as abas, as setas do mês e outros botões pequenos agora respondem numa área maior, sem mudar o desenho.',
      ),
      item(
        FIX,
        'note',
        'Avisos mais claros',
        'Backup, cópia de recuperação e baixar meus dados agora têm sempre o mesmo nome, as mensagens de erro falam simples e os avisos levam ao lugar certo de Ajustes para apagar a conta e achar a lixeira.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-9bffd97ff1c3',
    at: '2026-12-11T16:35:00-03:00',
    intro:
      'As telas ficaram mais alinhadas e arrumadas, o Ciclo aceita sintomas em qualquer dia e o computador ganhou menu recolhível.',
    items: Object.freeze([
      item(
        BETTER,
        'sparkles',
        'Telas mais alinhadas',
        'Os botões do topo cabem numa linha só, o seletor de ano não quebra mais, e avisos vazios, atalhos e o fim de cada tela ficam na mesma margem, sem nada embaixo do botão +.',
      ),
      item(
        BETTER,
        'target',
        'Ideias inteiras',
        'As ideias de conquista e de hábito aparecem inteiras, uma por linha, e o toque já abre preenchido para você ajustar, sem o teclado cobrir a tela.',
      ),
      item(
        NEW,
        'flower',
        'Sintomas em qualquer dia',
        'No Ciclo, "Como você está?" aparece em qualquer dia, mesmo sem um período registrado.',
      ),
      item(
        BETTER,
        'list',
        'Lançamentos mais fáceis de ler',
        'Cada lançamento ocupa uma linha compacta: nome e valor, data e conta, e a situação num selo pequeno.',
      ),
      item(
        BETTER,
        'plus',
        'Exemplos do + organizados',
        'Cada exemplo mostra o que vira, com ícone, e todos têm o mesmo tamanho.',
      ),
      item(
        BETTER,
        'sun',
        'Fundo até a borda',
        'O fundo do Aurora vai até o topo e até o fim da tela, com o menu de baixo translúcido.',
      ),
      item(
        NEW,
        'monitor',
        'Menu recolhível no computador',
        'O menu lateral pode ficar só com os ícones, e as telas usam melhor a largura do computador.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-b61fba7b79b2',
    at: '2026-12-11T17:00:00-03:00',
    intro:
      'Finanças ganhou simulações para decidir antes de pagar, o limite do cartão mês a mês, assinaturas, reserva de emergência e o resumo do ano com o MEI.',
    items: Object.freeze([
      item(
        NEW,
        'chart',
        'Simular antes de decidir',
        'Em Planos > Simular, veja quanto custa parcelar a fatura ou cair no rotativo, se vale antecipar parcelas e se é melhor pagar à vista ou parcelado, com o custo explicado em palavras simples.',
      ),
      item(
        NEW,
        'card',
        'Limite do cartão mês a mês',
        'Cada cartão mostra quanto do limite fica livre depois de cada fatura e qual é o melhor dia para comprar.',
      ),
      item(
        NEW,
        'repeat',
        'Assinaturas',
        'Em Planos > Compromissos, o total das assinaturas por mês e por ano, com aviso quando um preço sobe.',
      ),
      item(
        NEW,
        'shield',
        'Reserva de emergência',
        'Em Planos > Objetivos, a meta para 3, 6 ou 12 meses com base no que você gasta, e quanto já está guardado.',
      ),
      item(
        NEW,
        'calendar',
        'Ano e imposto de renda',
        'Em Relatórios, o resumo do ano com rendimentos, gastos com saúde e educação e os saldos em 31 de dezembro.',
      ),
      item(
        NEW,
        'bag',
        'MEI',
        'Marque a conta da empresa e acompanhe o faturamento do ano contra o teto de R$ 81 mil e o DAS de cada mês.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-4ede79dd155e',
    at: '2026-12-11T17:20:00-03:00',
    intro:
      'O Planejar ganhou o Meu dia, com as 3 do dia, tarefas nos horários livres e rotinas prontas, além de lembrete no horário e revisão do mês e do ano.',
    items: Object.freeze([
      item(
        NEW,
        'bell',
        'Lembrete no horário',
        'Na tarefa com hora, escolha avisar na hora ou de 10 minutos a 1 dia antes, e o aviso chega no celular. No iPhone, o aviso chega com o Aurora na tela de início.',
      ),
      item(
        NEW,
        'clock',
        'Meu dia',
        'Em Planejar > Meu dia, as tarefas entram nos horários livres entre os eventos da agenda, com quanto tempo cada uma leva.',
      ),
      item(
        NEW,
        'target',
        'As 3 do dia',
        'De manhã você escolhe as 3 tarefas mais importantes, e à noite vê o que sobrou e passa para amanhã com um toque.',
      ),
      item(
        NEW,
        'list',
        'Rotinas prontas',
        'Uma lista de passos que se repete nos dias escolhidos, para marcar passo a passo ou tudo de uma vez.',
      ),
      item(
        NEW,
        'repeat',
        'Repetição do seu jeito',
        'A cada 2 ou mais semanas, só nos dias escolhidos ou alguns dias depois de feita.',
      ),
      item(
        NEW,
        'calendar',
        'Tarefa na Agenda Google',
        'Na tarefa com dia, um toque abre o evento pronto na Agenda Google, ou baixa o arquivo para o calendário do celular.',
      ),
      item(
        NEW,
        'chart',
        'Revisão do mês e do ano',
        'Além da semana, veja o que você fez no mês e no ano, com hábitos, rotinas e o que ficou para trás.',
      ),
      item(
        BETTER,
        'shield',
        'Política de Privacidade 2.7',
        'Explica os lembretes no celular e o botão de colocar na agenda, e pede um novo aceite.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-e63ccecd8b8c',
    at: '2026-12-11T17:35:00-03:00',
    intro:
      'O Início agora mostra o que precisa de você hoje, o seu dia em horas, registro de um toque e dias seguidos nos hábitos.',
    items: Object.freeze([
      item(
        NEW,
        'alert',
        'Precisa de você hoje',
        'No topo do Início, um bloco só junta conta que vence, fatura fechando, pílula, consulta e tarefa atrasada, do mais urgente ao menos.',
      ),
      item(
        NEW,
        'clock',
        'Seu dia em horas',
        'O Início mostra o que ainda vem hoje, com os compromissos, as tarefas com hora e os horários livres entre eles.',
      ),
      item(
        NEW,
        'water',
        'Registrar com um toque',
        'Água, humor, sintoma e gasto rápido direto do Início, sem abrir cada área.',
      ),
      item(
        NEW,
        'sun',
        'Frase do dia pela hora',
        'De manhã o Início mostra o plano do dia, à tarde o que vem agora, e à noite o que você fez e o que passa para amanhã.',
      ),
      item(
        NEW,
        'flame',
        'Dias seguidos nos hábitos',
        'Cada hábito mostra quantos dias seguidos você mantém, com um aviso leve quando a sequência está para quebrar.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-f5d471953061',
    at: '2026-12-11T17:45:00-03:00',
    intro:
      'O Ciclo ganhou avisos com fonte, o que esperar nos próximos dias e perguntas para a consulta, e a fase do ciclo aparece no Planejar e em Hábitos.',
    items: Object.freeze([
      item(
        NEW,
        'alert',
        'Avisos do ciclo',
        'Quando a menstruação atrasa, o ciclo foge do comum ou um sintoma se repete, o Ciclo explica em palavras simples quando vale procurar um médico, com a fonte. Não é diagnóstico.',
      ),
      item(
        NEW,
        'calendar',
        'O que esperar',
        'Uma previsão dos próximos dias feita com os seus registros: quando a menstruação deve chegar, quanto costuma durar e o que você costuma sentir.',
      ),
      item(
        NEW,
        'note',
        'Perguntas para a consulta',
        'Anote as dúvidas para o médico. Elas entram no resumo para a consulta, junto com os ciclos, a duração, os sintomas e a cartela.',
      ),
      item(
        BETTER,
        'calendarCheck',
        'Consultas em qualquer objetivo',
        'Marque ginecologista ou exame mesmo sem estar grávida. A próxima consulta aparece no resumo.',
      ),
      item(
        NEW,
        'moon',
        'Fase do ciclo no Planejar',
        'Os dias da semana mostram a fase estimada do ciclo, para você planejar com mais calma.',
      ),
      item(
        NEW,
        'leaf',
        'Ideias de hábitos pela fase',
        'Em Hábitos, sugestões gentis para a fase em que você está, que você pode adicionar com um toque.',
      ),
      item(FIX, 'check', 'Hábitos sem sinal solto', 'Um sinal "}" que aparecia sozinho na tela de Hábitos saiu.'),
    ]),
  }),
  Object.freeze({
    id: 'novidades-cc34a95fb3aa',
    at: '2026-12-11T17:50:00-03:00',
    intro: 'Editar tarefa ficou mais leve e quatro coisas que atrapalhavam no iPhone foram consertadas.',
    items: Object.freeze([
      item(
        BETTER,
        'pencil',
        'Editar tarefa mais leve',
        'Cancelar e Salvar ficam lado a lado numa barra fina, os campos curtos ficam em pares e Excluir fica discreto no fim.',
      ),
      item(
        FIX,
        'check',
        'Editar tarefa com o teclado aberto',
        'A barra de botões não cobre mais a Hora e o Lembrete, e o Excluir não aparece cortado.',
      ),
      item(
        FIX,
        'calendar',
        'Voltar da Agenda Google',
        'No app instalado no iPhone, a Agenda abre no Safari e o Aurora continua onde você estava, sem a tela branca.',
      ),
      item(FIX, 'plus', 'Botão + na troca de tela', 'O + fica parado no lugar enquanto a tela muda.'),
      item(
        FIX,
        'check',
        'Fechar sem mudanças',
        'Fechar um formulário em que você não mudou nada não pergunta mais se quer descartar.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-b6d51128b6e0',
    at: '2026-12-11T18:05:00-03:00',
    intro: 'Entrar, criar conta e o primeiro acesso ficaram mais leves, e a página inicial mostra as telas do app.',
    items: Object.freeze([
      item(
        BETTER,
        'lock',
        'Entrar e criar conta mais leves',
        'No celular a tela vai direto ao formulário, e entrar com código por e-mail fica ao lado do Google.',
      ),
      item(
        BETTER,
        'sun',
        'Cadastro com o meio sol',
        'O meio sol mostra quanto falta, e as áreas para acompanhar viram cartões que você marca com um toque.',
      ),
      item(
        BETTER,
        'sparkles',
        'Primeiro acesso em até dois passos',
        'Escolha o que acompanhar e a cor do app. Quem já respondeu no cadastro escolhe só a cor.',
      ),
      item(
        BETTER,
        'home',
        'Página inicial com as telas do app',
        'As telas de exemplo ganharam a barra de baixo do app, e o meio sol da água aparece na cor certa.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-35d4d312e4f6',
    at: '2026-12-11T18:15:00-03:00',
    intro:
      'As janelas do app ficaram todas do mesmo jeito no celular, e quatro coisas que atrapalhavam foram consertadas.',
    items: Object.freeze([
      item(
        FIX,
        'check',
        'Menu firme na troca de tela',
        'Ao mudar de tela no celular, a barra de baixo fica parada e nada da página aparece por trás dela.',
      ),
      item(
        FIX,
        'check',
        'Botões das janelas com espaço',
        'Cancelar e Salvar não encostam mais um no outro, e a barra de baixo ficou mais fina.',
      ),
      item(
        FIX,
        'check',
        'Teclado só quando você toca',
        'No celular, abrir uma janela não abre mais o teclado antes de você tocar no campo.',
      ),
      item(
        FIX,
        'check',
        'Prazo e Hora do mesmo tamanho',
        'Em Editar tarefa, a Hora cabe na tela e tem a mesma altura do Prazo.',
      ),
      item(
        BETTER,
        'sparkles',
        'Janelas do mesmo jeito',
        'No celular, formulários e listas sobem de baixo, com alça, título e X. Confirmações curtas, como excluir, sair e descartar, aparecem pequenas no meio da tela. O menu do seu avatar e o Mais também sobem de baixo.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-4a7a8b5f8ad8',
    at: '2026-12-11T18:20:00-03:00',
    intro: 'Ajustes voltou a abrir no celular, os hábitos ganharam uma ficha e o Planejar ficou alinhado.',
    items: Object.freeze([
      item(
        FIX,
        'check',
        'Ajustes abre de novo no celular',
        'Tocar em Perfil e ajustes, ou numa tela do menu Mais, leva até ela.',
      ),
      item(
        NEW,
        'calendarCheck',
        'Ficha do hábito',
        'Toque no nome do hábito para ver sequência, recorde e o mês. Na ficha você marca dias que passaram, pula ou pausa sem procurar num menu.',
      ),
      item(
        NEW,
        'note',
        'Anotação do dia',
        'Escreva uma linha curta em qualquer hábito. Ela aparece no calendário com um pontinho.',
      ),
      item(
        NEW,
        'target',
        'Desafio com fim',
        'Escolha 7, 21, 30, 66 ou 100 dias em Mais opções. O hábito mostra em que dia você está e, no fim, você escolhe continuar ou encerrar.',
      ),
      item(
        BETTER,
        'flag',
        'Dias sem nos hábitos de Evitar',
        'Hábitos de Evitar mostram há quantos dias você está sem. Uma recaída recomeça a contagem e o histórico continua lá.',
      ),
      item(
        BETTER,
        'chart',
        'Histórico e formulário mais simples',
        'Nos últimos 12 meses, tocar num mês abre aquele mês. O formulário mostra nome, tipo e dias, e o resto fica em Mais opções.',
      ),
      item(
        NEW,
        'bell',
        'Avisos nos Ajustes',
        'Ligue ou desligue os avisos neste aparelho e mande um aviso de teste para ver se chega.',
      ),
      item(
        BETTER,
        'sliders',
        'Ajustes arrumados',
        'Aparência ficou só com aparência, e semana, água e vibração foram para Rotina e preferências. A busca leva direto até a opção, e dá para sair da conta em todos os aparelhos.',
      ),
      item(
        FIX,
        'check',
        'Toques e textos',
        'As cores do hábito ficaram mais fáceis de tocar, a meta de água é uma só e nenhum texto fica abaixo de 12 px no menor tamanho.',
      ),
      item(
        FIX,
        'clock',
        'Horário livre só entre compromissos',
        'Em Seu dia em horas, no Início, não aparece mais "Livre até" quando o dia não tem nada com hora. Depois do último compromisso, aparece "Livre pelo resto do dia".',
      ),
      item(
        BETTER,
        'sun',
        'Humor com nome',
        'No Início e no Diário, cada sol do humor mostra o nome embaixo: Difícil, Pesado, Normal, Bom e Ótimo.',
      ),
      item(
        FIX,
        'list',
        'Modelos de lista alinhados',
        'No Planejar, ícone e nome ficam no topo do cartão, os itens do modelo aberto ficam um embaixo do outro e os botões Fechar e Usar modelo têm a mesma altura. As ideias de hábito seguem o mesmo jeito.',
      ),
      item(
        FIX,
        'calendar',
        'Dia no meio do círculo',
        'No Calendário do Planejar, o número fica no centro da marcação e a bolinha de tarefas fica embaixo dele. O total de pendentes fica ao lado do dia, longe do botão +.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-a5fa684ff38a',
    at: '2026-12-11T18:50:00-03:00',
    intro: 'O Pomodoro ficou do seu jeito, o + mostra as opções da tela aberta e restaurar um backup ficou seguro.',
    items: Object.freeze([
      item(
        NEW,
        'clock',
        'Pomodoro do seu jeito',
        'Escolha o tempo de foco, das pausas e quantas rodadas. Minimize para usar o app, com o relógio no topo. No fim toca um som e o celular vibra, e o foco que você já fez conta mesmo se encerrar antes.',
      ),
      item(
        BETTER,
        'plus',
        'O + mostra o que cabe na tela',
        'Em Finanças aparecem gasto, entrada e cartão, em Hábitos a água, no Planejar a tarefa. Dá para anotar várias coisas seguidas, e cada uma pode ser desfeita.',
      ),
      item(
        BETTER,
        'note',
        'Busca com datas, Diário e Ajustes',
        'Procure por "11 de dezembro", "sexta" ou "hoje", ache um dia do Diário e vá direto a uma tela ou a um ajuste.',
      ),
      item(
        NEW,
        'download',
        'Restaurar um backup',
        'Em Baixar meus dados, escolha o arquivo e veja o que tem nele antes. Junte ao que você já tem ou troque só as áreas que marcar, inclusive Diário e check-ins.',
      ),
      item(
        NEW,
        'lock',
        'Backup com senha',
        'O backup pode ser baixado com uma senha sua, e só abre com ela. Ajustes mostra quando foi o último.',
      ),
      item(
        BETTER,
        'undo',
        'Diário na lixeira e planilha do ano',
        'Apagar um dia do Diário manda para a lixeira por 30 dias. Em Finanças dá para baixar a planilha do mês ou do ano inteiro.',
      ),
      item(
        NEW,
        'clock',
        'Aviso no fim do Pomodoro',
        'Com os avisos ligados no celular, o fim do foco ou da pausa avisa mesmo com a tela bloqueada.',
      ),
      item(
        NEW,
        'target',
        'Foco por tarefa',
        'Abra o Pomodoro pelo menu de uma tarefa, e o tempo de foco fica somado nela. O relógio mostra o total, e a revisão do mês e do ano também.',
      ),
      item(
        BETTER,
        'shield',
        'Política de Privacidade 2.8',
        'Explica a hora do fim do Pomodoro guardada para o aviso e o tempo de foco guardado na tarefa, e pede um novo aceite.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-262bdde334a6',
    at: '2026-12-11T19:00:00-03:00',
    intro:
      'O Diário ficou mais acolhedor, o tema muda no topo da tela e há cores novas para deixar o Aurora do seu jeito.',
    items: Object.freeze([
      item(
        BETTER,
        'book',
        'Diário mais acolhedor',
        'No Início, o Diário de hoje mostra a data, uma pergunta que muda a cada dia e o humor em desenhos com cor. Um aviso discreto diz quando o texto foi salvo.',
      ),
      item(
        NEW,
        'moon',
        'Tema claro ou escuro no topo',
        'No celular, o botão de sol ou lua ao lado da sua foto troca entre o tema claro e o escuro na hora.',
      ),
      item(
        NEW,
        'palette',
        'Cores novas e cor personalizada',
        'Em Aparência, há seis cores novas: Terracota, Mel, Oliva, Vinho, Areia e Petróleo. Também dá para escolher qualquer cor, e o Aurora ajusta o tom para o texto seguir fácil de ler no claro e no escuro.',
      ),
      item(
        FIX,
        'check',
        'Formulário do hábito alinhado',
        'Em Mais opções, o título fica em cima e o resumo embaixo, com a seta alinhada. O dia de hoje aparece com um pontinho, sem borda dupla.',
      ),
      item(
        FIX,
        'check',
        'Sem risca no topo',
        'No celular, a linha fina no alto da tela sumiu, e o topo continua recolhendo quando você rola.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-8f76c45953df',
    at: '2026-12-11T19:15:00-03:00',
    intro: 'Os Ajustes voltaram a abrir a tela certa e ficaram arrumados no celular.',
    items: Object.freeze([
      item(
        FIX,
        'bell',
        'Avisos e Rotina abrem a tela certa',
        'Em Ajustes, tocar em Avisos ou em Rotina e preferências abre a própria tela, e não mais Meu perfil.',
      ),
      item(
        FIX,
        'check',
        'Topo limpo ao rolar',
        'No celular, o que passa por baixo do relógio e da bateria some numa faixa lisa, sem botões ou busca borrados aparecendo ali.',
      ),
      item(
        FIX,
        'calendar',
        'Agendas dentro do cartão',
        'Em Ajustes, Agendas, cada conta Google cabe no cartão, com Atualizar e Desconectar embaixo do e-mail. A agenda principal aparece como Agenda principal.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-f6bc2f0977ab',
    at: '2026-12-11T19:25:00-03:00',
    intro: 'Os sóis do Início ganharam a cor de cada área.',
    items: Object.freeze([
      item(
        FIX,
        'sun',
        'Sóis do Início na cor da área',
        'A parte que ainda falta no sol do dia e nos sóis pequenos de Hábitos, Água e Finanças deixou de ser cinza e agora tem um tom leve da cor de cada área.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-20261215a1',
    at: '2026-12-15T18:19:30-03:00',
    intro: 'A página inicial conta as novidades do seu jeito, e dá para trocar o e-mail da conta.',
    items: Object.freeze([
      item(
        NEW,
        'user',
        'Trocar o e-mail da conta',
        'Em Ajustes, Alterar e-mail pede a troca com segurança: enviamos uma confirmação para o e-mail novo (e para o atual), e a troca só vale depois que você confirma pelo link.',
      ),
      item(
        BETTER,
        'calendar',
        'A página inicial está atualizada',
        'Agora ela conta que as listas ficam nas suas categorias — ou sem nenhuma —, que Finanças navega pelos meses nas suas categorias, que dá para marcar hábitos de dias que já passaram e que o Ciclo é estimativa, não exame.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-20261215b2',
    at: '2026-12-15T18:37:18-03:00',
    intro: 'O registro do Ciclo e o calendário dos hábitos ganharam mais detalhe.',
    items: Object.freeze([
      item(
        BETTER,
        'droplet',
        'Cor e coágulos no registro do Ciclo',
        'No registro do dia, dá para anotar a cor do sangramento (vermelho vivo, rosado, marrom ou escuro) e se houve coágulos — entra no resumo do dia, na busca e na exportação.',
      ),
      item(
        BETTER,
        'check',
        'Quantidade do dia no calendário do hábito',
        'No detalhe de um hábito de quantidade, como a água, cada dia mostra quanto foi registrado — como 1,3 L — além do dia marcado.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-20261215c3',
    at: '2026-12-15T19:20:15-03:00',
    intro: 'A página inicial e as telas de entrada ficaram iguais ao desenho aprovado.',
    items: Object.freeze([
      item(
        BETTER,
        'user',
        'Entrar e criar conta como no desenho',
        'As telas de entrada ganharam o cartão com abas Entrar e Criar conta, e o cadastro pergunta como você se reconhece e se você menstrua — quem menstrua já encontra o Ciclo ligado.',
      ),
      item(
        BETTER,
        'check',
        'Quantidade do dia no calendário do hábito',
        'No detalhe de um hábito de quantidade, como a água, cada dia mostra quanto foi registrado — como 1,3 L — além do dia marcado.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-20261215d4',
    at: '2026-12-15T21:25:07-03:00',
    intro: 'O Início e os Ajustes ficaram iguais ao desenho aprovado.',
    items: Object.freeze([
      item(
        BETTER,
        'check',
        'Primeiros passos completos',
        'O cartão de boas-vindas agora tem os cinco passos do desenho: primeira tarefa, primeiro gasto, meta de água, cor do app e perfil — cada um com atalho para fazer na hora.',
      ),
      item(
        BETTER,
        'shield',
        'Confirmar antes de apagar, do seu jeito',
        'Em Ajustes › Rotina e preferências, dá para ligar ou desligar a confirmação antes de apagar itens; desligada, a exclusão acontece direto, com desfazer na lixeira.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-20261215e5',
    at: '2026-12-15T22:25:00-03:00',
    intro: 'O Início ficou igual ao desenho aprovado, do começo ao fim.',
    items: Object.freeze([
      item(
        BETTER,
        'sun',
        'Início como no desenho',
        'A tela começa pela saudação e pelos avisos, mostra os Primeiros passos, o sol do dia com o próximo passo, o seu dia em quatro blocos, Hoje, o Diário e Para fechar o dia — na mesma ordem do desenho, com fundo claro e calmo no tema claro ou escuro.',
      ),
      item(
        BETTER,
        'check',
        'Primeiros passos aparecem de novo',
        'Se você dispensou o cartão de boas-vindas quando ele tinha menos passos, ele volta a aparecer uma vez com os passos novos. Dispensar de novo esconde até surgir outro passo novo.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-20261216f6',
    at: '2026-12-16T03:27:25-03:00',
    intro: 'O app inteiro ficou igual ao desenho aprovado, no celular e no computador.',
    items: Object.freeze([
      item(
        BETTER,
        'sun',
        'Mesmo desenho em todas as telas',
        'Início, Planejar, Finanças, Hábitos e Ajustes passaram a seguir o mesmo desenho aprovado: o meio-sol, as mesmas cores e os mesmos botões, com o menu lateral no computador e a barra de baixo no celular.',
      ),
      item(
        NEW,
        'flower',
        'Diário e Ciclo juntos em Cuidados',
        'Cuidados reúne Hábitos, Diário e Ciclo, com lugar para escrever, ver as páginas anteriores e registrar o dia do ciclo.',
      ),
      item(
        FIX,
        'check',
        'Hábitos voltou a abrir',
        'A tela de Hábitos podia ficar carregando sem abrir; corrigimos isso e aproveitamos para deixar a Semana e o Explorar do mesmo jeito que o resto do app.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-20261217a1',
    at: '2026-12-17T12:30:00-03:00',
    intro: 'Logo nova, visual mais calmo e menos abas para tocar.',
    items: Object.freeze([
      item(
        NEW,
        'sun',
        'Logo nova e cor do ícone',
        'O aurora ganhou o sol em leque. Em Ajustes › Personalização dá para escolher a cor do ícone da tela de início.',
      ),
      item(
        BETTER,
        'sun',
        'Um fundo só e o meio sol em todo progresso',
        'Fundo e cartões com a mesma cor, o mesmo arco de progresso em Hoje, Hábitos e Dinheiro, e um botão principal só por tela.',
      ),
      item(
        BETTER,
        'list',
        'Uma fileira de abas por tela',
        'Em Planejar e Cuidados, o que antes era uma segunda fileira de abas virou um seletor ao lado do título.',
      ),
      item(
        FIX,
        'calendar',
        'Agenda no Hoje',
        'Um compromisso ainda pela frente não deixa mais o dia aparecer como completo, e o evento marcado como feito não aparece duas vezes.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-20261217b2',
    at: '2026-12-17T17:20:00-03:00',
    intro: 'Separe o que é seu do que é da empresa, com telas mais organizadas.',
    items: Object.freeze([
      item(
        NEW,
        'wallet',
        'Ver tudo, só PF ou só PJ',
        'Quem tem conta da empresa escolhe no alto de Dinheiro o que aparece em Resumo, Extrato e Contas.',
      ),
      item(
        BETTER,
        'briefcase',
        'MEI do seu jeito',
        'Só aparece se você marcar no cadastro que a conta é do MEI, e você escolhe o que acompanhar. Se já usava, edite a conta e marque. O teto de 2027 já é o novo, de R$ 110 mil.',
      ),
      item(
        BETTER,
        'calendar',
        'Menos aperto em Planejar e Dinheiro',
        'O plano anual começa no próximo ano em dezembro, as conquistas ficaram mais limpas e os próximos vencimentos mostram cinco por vez.',
      ),
      item(FIX, 'transfer', 'Transferência para investimento', 'O botão Lançar agora tem a opção Transferência.'),
      item(
        BETTER,
        'target',
        'Metas com menos abas',
        'Ficaram Orçamento, Objetivos, Fixos e Análises, com um só seletor de mês.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-20261218a1',
    at: '2026-12-18T00:30:00-03:00',
    intro: 'Telas mais arrumadas e mais controle nas suas rotinas.',
    items: Object.freeze([
      item(
        BETTER,
        'check',
        'Pular o hábito em outro dia',
        'Em Registrar outro dia, cada hábito tem o botão Pular para o dia escolhido.',
      ),
      item(
        BETTER,
        'sun',
        'Dia concluído',
        'Quando tudo do dia está feito, o Planejar mostra um cartão de dia concluído em vez de uma tela vazia.',
      ),
      item(
        BETTER,
        'wallet',
        'Abas de Dinheiro no lugar',
        'Saldos, MEI e Parcelas ficam sempre no mesmo lugar, e o filtro PF/PJ ocupa a largura toda.',
      ),
      item(
        BETTER,
        'heart',
        'Cuidados mais limpo',
        'Registros recentes, calendário e formulários ficaram alinhados, sem campos passando do cartão.',
      ),
      item(
        BETTER,
        'sliders',
        'Ajustes e Ajuda sem repetição',
        'O tema cabe em uma linha, as áreas usam os mesmos nomes do menu e a Ajuda não repete mais o que já está na página.',
      ),
    ]),
  }),
  Object.freeze({
    id: 'novidades-20261218a2',
    at: '2026-12-18T00:40:00-03:00',
    intro: 'Parcelas mais fáceis de ajustar e guias para quem está começando.',
    items: Object.freeze([
      item(
        NEW,
        'wallet',
        'Editar parcelas da compra',
        'Na compra parcelada, o botão Editar compra permite mudar o número desta parcela e o total de parcelas.',
      ),
      item(
        NEW,
        'upload',
        'Resumo para compartilhar',
        'Na revisão do mês ou do ano, o botão Compartilhar imagem cria uma imagem do seu resumo, sem valores em dinheiro.',
      ),
      item(
        NEW,
        'upload',
        'Convidar alguém',
        'Na Ajuda, o botão Convidar alguém envia o link do Aurora para quem você quiser.',
      ),
      item(
        NEW,
        'book',
        'Guias no site',
        'Dois guias simples: controle financeiro para MEI e como organizar rotina, tarefas e hábitos.',
      ),
      item(
        BETTER,
        'sun',
        'Barra de baixo em vidro',
        'No celular, a barra de baixo ficou solta da borda e translúcida, e os menus que abrem por cima da tela também. Marcar uma tarefa e tocar nos botões agora responde com um movimento curto.',
      ),
    ]),
  }),
]);
