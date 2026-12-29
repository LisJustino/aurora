// O que é cada cor, letra e medida. Os valores não ficam aqui: a página lê do CSS.
import { listRow } from '../ui/lists.js';
import { h } from '../utils/dom.js';

export const colors = [
  {
    title: 'Fundo e texto',
    tokens: [
      { name: 'bg', use: 'O fundo de tudo. Um só por tema.' },
      { name: 'ink', use: 'Texto principal e títulos.' },
      { name: 'muted', use: 'Texto de apoio e o que não está escolhido.' },
      { name: 'line', use: 'Linhas finas entre os itens e o fio do caminho.' },
      { name: 'tint', use: 'Fundo de quem está sob o mouse.' },
      { name: 'tint-strong', use: 'Item escolhido, botão claro e avisos no topo.' },
      { name: 'track', use: 'Fundo das abas.' },
      { name: 'thumb', use: 'Aba escolhida.' },
      { name: 'scrim', use: 'O que escurece a tela atrás do menu e das folhas.' },
    ],
  },
  {
    title: 'Ação',
    tokens: [
      {
        name: 'accent',
        use: 'Botão principal, o “+”, o botão de enviar e a bolinha de novidade. Só preenchendo, nunca em letra nem contorno.',
      },
      { name: 'accent-strong', use: 'Botão principal pressionado.' },
      { name: 'on-accent', use: 'Texto e sinal em cima de accent.' },
      { name: 'brand', use: 'Marcado, foco e o que já foi feito.' },
      { name: 'brand-strong', use: 'A cor de brand mais forte.' },
      { name: 'on-brand', use: 'Texto e sinal em cima de brand.' },
      { name: 'ring', use: 'Contorno de campo, de círculo e de chave desligada.' },
      { name: 'bad', use: 'Atraso, limite estourado, saldo negativo e erro. Sempre com texto junto.' },
      { name: 'good', use: 'Dinheiro que entrou. Sempre com o sinal de mais.' },
      { name: 'holiday', use: 'Feriado nacional: o número no mês e o nome.' },
      { name: 'holiday-tint', use: 'Fundo do feriado no mês.' },
      { name: 'bad-fill', use: 'Fundo do botão de apagar.' },
      { name: 'on-bad', use: 'Texto em cima de bad-fill.' },
    ],
  },
  {
    title: 'Ícones',
    tokens: [
      { name: 'c-blue', use: 'Viagem, estudo, hora e água.' },
      { name: 'c-purple', use: 'Cuidado, arte e presente.' },
      { name: 'c-pink', use: 'Coração e saúde.' },
      { name: 'c-red', use: 'Remédio e aviso.' },
      { name: 'c-orange', use: 'Comida, compras e transporte.' },
      { name: 'c-yellow', use: 'Sol, ideia e etiqueta.' },
      { name: 'c-green', use: 'Dinheiro e concluído.' },
      { name: 'c-teal', use: 'Casa, pessoas e banco.' },
    ],
  },
  {
    title: 'Logo',
    tokens: [
      { name: 'logo-0', use: 'Miolo da logo e do sol grande das telas de entrada.' },
      { name: 'logo-1', use: 'Arco do meio da logo.' },
      { name: 'logo-2', use: 'Arco de fora da logo.' },
    ],
  },
  {
    title: 'Tons de café',
    tokens: [
      { name: 'sun-0', use: 'Sol pequeno que marca um dia feito. Primeira categoria e período no Ciclo.' },
      { name: 'sun-1', use: 'Telhado e contorno forte dos desenhos.' },
      { name: 'sun-2', use: 'Contorno dos ícones.' },
      { name: 'sun-3', use: 'Traço dos desenhos e janela fértil no Ciclo.' },
      { name: 'sun-4', use: 'Barras de comparação.' },
      { name: 'sun-5', use: 'Fundo dos ícones e colunas dos meses.' },
      { name: 'sun-off', use: 'Faixa ainda apagada e a parte que sobra numa barra.' },
    ],
  },
  {
    title: 'Sol dos desenhos',
    tokens: [
      { name: 'glow-0', use: 'Miolo aceso, raios, lua e janela da casa.' },
      { name: 'glow-1', use: 'Segunda faixa.' },
      { name: 'glow-2', use: 'Terceira faixa e estrelas.' },
      { name: 'glow-3', use: 'Quarta faixa.' },
      { name: 'glow-4', use: 'Quinta faixa.' },
      { name: 'glow-5', use: 'Faixa de fora.' },
    ],
  },
  {
    title: 'Cartão do banco',
    tokens: [
      { name: 'card', use: 'Fundo do cartão. Não muda com o tema.' },
      { name: 'card-ink', use: 'Texto no cartão.' },
      { name: 'card-muted', use: 'Texto de apoio no cartão.' },
      ...[0, 1, 2, 3, 4, 5].map((band) => ({
        name: `card-sun-${band}`,
        use: `Faixa ${band + 1} do sol no cartão, do miolo para fora.`,
      })),
    ],
  },
];

export const letters = [
  { name: 'title', title: 'Título da tela', sample: h`<h1>Faltam 7 coisas</h1>`, target: 'h1', use: 'Um por tela.' },
  {
    name: 'amount',
    title: 'Número principal',
    sample: h`<p class="amount">1.280<small>,10</small></p>`,
    target: '.amount',
    use: 'O valor que responde a tela.',
  },
  {
    name: 'item-now',
    title: 'O que fazer agora',
    sample: h`<div class="path-now"><h2>Enviar o relatório</h2></div>`,
    target: 'h2',
    use: 'A primeira coisa que falta e o título da folha.',
  },
  {
    name: 'section',
    title: 'Título de parte',
    sample: h`<h2>Falta pagar</h2>`,
    target: 'h2',
    use: 'Começo de cada bloco.',
  },
  {
    name: 'item',
    title: 'Nome do item',
    sample: h`<ul class="list">${listRow({ title: 'Conta de luz' })}</ul>`,
    target: 'b',
    use: 'Nome de tudo o que vai numa linha.',
  },
  {
    name: 'body',
    title: 'Texto',
    sample: h`<p>O sol mostra quanto de cada dia você resolveu.</p>`,
    target: 'p',
    use: 'Texto corrido.',
  },
  {
    name: 'support',
    title: 'Apoio',
    sample: h`<small>vence em 28 de dezembro</small>`,
    target: 'small',
    use: 'Data, valor e detalhe. É o menor tamanho de texto do app.',
  },
];

export const radii = [
  { name: 'radius-pill', use: 'Tudo o que se toca: botões, opções, abas, campos e barras.' },
  { name: 'radius-sheet', use: 'Folha e campo de texto.' },
  { name: 'radius-float', use: 'O que flutua: menu da conta e aviso.' },
  { name: 'radius-card', use: 'Cartão do banco.' },
  { name: 'radius-tap', use: 'Área de toque em volta de um desenho.' },
  { name: 'radius-bar', use: 'Ponta das barras e das colunas.' },
  { name: 'radius-mark', use: 'Quadradinho de cor e emenda entre as partes de uma barra.' },
];

export const spaces = [
  { value: 4, use: 'Entre as opções de um conjunto.' },
  { value: 8, use: 'Entre botões e entre opções curtas.' },
  { value: 12, use: 'Respiro em cima e embaixo de uma linha.' },
  { value: 16, use: 'Entre o ícone e o texto, e entre campos.' },
  { value: 20, use: 'Lado da tela no celular e dentro da folha.' },
  { value: 28, use: 'Entre o começo da tela e o conteúdo.' },
  { value: 48, use: 'Entre uma parte e outra.' },
];
