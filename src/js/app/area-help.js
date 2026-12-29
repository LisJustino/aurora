// A frase que diz para que serve cada área, e tudo o que dá para fazer nela.
import { iconButton } from '../ui/controls.js';
import { duo } from '../ui/icons.js';
import { h } from '../utils/dom.js';
import { screenOf } from './navigation.js';
import { sheetHead } from './sheet.js';

const AREAS = {
  hoje: {
    drawing: 'sun',
    intro: 'O que você tem para fazer hoje, na ordem do dia.',
    items: [
      ['pencil', 'Anotar uma tarefa', 'Toque no “+”. No computador, também dá para escrever no alto da lista.'],
      ['cash-coin', 'Lançar um gasto', 'Toque no “+” e escolha Gasto.'],
      ['check-circle', 'Resolver', 'Toque no círculo, ou em Feito na primeira coisa.'],
      ['clock', 'Mudar um item', 'Toque nele para trocar dia, hora, duração, repetição ou aviso.'],
      ['chat-square-text', 'Guardar um detalhe', 'Anotação e etiqueta ficam dentro da tarefa, e Buscar acha por elas.'],
      ['arrow-left-right', 'Passar atrasadas', 'Com três ou mais, um botão leva todas para amanhã.'],
      ['list-check', 'Criar uma rotina', 'Abra uma tarefa e escreva os passos.'],
    ],
  },
  calendario: {
    drawing: 'calendar3',
    intro: 'Os seus dias no mês.',
    items: [
      ['calendar-check', 'Ver um dia', 'Toque no número. Quanto mais forte a cor, mais você resolveu.'],
      ['pencil', 'Marcar algo nele', 'Escolha o dia e adicione.'],
      [
        'arrow-left-right',
        'Mudar uma tarefa de dia',
        'No computador, arraste. No celular, abra a tarefa e escolha o dia.',
      ],
      ['calendar-week', 'Trazer a Agenda Google', 'Ligue nos Ajustes para ver os compromissos aqui.'],
    ],
  },
  listas: {
    drawing: 'clipboard2-check',
    intro: 'Listas para o que não tem hora marcada.',
    items: [
      ['plus-lg', 'Criar uma lista', 'Do zero ou por um exemplo.'],
      ['copy', 'Pôr vários de uma vez', 'Cole um item por linha.'],
      ['pencil', 'Mudar um item', 'Toque no nome para dar quantidade, dia, ícone ou outra lista.'],
      ['clipboard2-check', 'Duplicar', 'Abra a lista, toque no lápis e em Duplicar.'],
      ['grip-vertical', 'Mudar a ordem', 'Arraste pela alça.'],
      ['person-plus', 'Compartilhar', 'Abra a lista e toque no boneco.'],
    ],
  },
  ano: {
    drawing: 'flag',
    intro: 'O que você quer viver neste ano, mês a mês.',
    items: [
      ['pencil', 'Prometer algo', 'Escreva uma meta, como “viajar em julho”.'],
      ['lightbulb', 'Usar uma ideia', 'Toque em Ver ideias.'],
      ['plus-lg', 'Andar um passo', 'Metas com número têm o botão de somar.'],
      ['heart', 'Andar sozinha', 'Toque na meta e ligue a um hábito ou objetivo.'],
      ['calendar3', 'Fechar o ano', 'Escolha o que levar para o próximo.'],
    ],
  },
  mes: {
    drawing: 'pie-chart',
    intro: 'O que entrou, o que saiu e quanto sobra no mês.',
    items: [
      ['arrow-left-right', 'Lançar', 'Toque no “+”. No computador, também na barra de baixo.'],
      ['clock', 'Não esquecer contas', 'Veja em Falta resolver o que tem para pagar e receber.'],
      ['file-earmark-arrow-down', 'Trazer o extrato', 'Importe o arquivo do banco.'],
      ['eye', 'Esconder os valores', 'Toque no olho.'],
    ],
  },
  gastos: {
    drawing: 'bar-chart',
    intro: 'Para onde o seu dinheiro vai.',
    items: [
      ['tag', 'Cuidar das categorias', 'Toque numa para ver os meses e pôr um limite.'],
      ['calendar3', 'Comparar os meses', 'Toque na barra de um mês para abrir ele.'],
    ],
  },
  contas: {
    drawing: 'bank2',
    intro: 'Onde fica o seu dinheiro.',
    items: [
      ['wallet', 'Criar conta ou cartão', 'Escolha o banco e a cor vem junto.'],
      ['cash-coin', 'Ver os lançamentos', 'Toque na conta.'],
      ['credit-card', 'Ver as faturas', 'Troque o mês embaixo do cartão. Toque nele para abrir.'],
      ['file-earmark-arrow-down', 'Trazer o extrato', 'Importe o arquivo do banco.'],
    ],
  },
  planos: {
    drawing: 'piggy-bank',
    intro: 'Para o que você está juntando.',
    items: [
      ['bullseye', 'Criar um objetivo', 'Diga para quê e quanto.'],
      ['piggy-bank', 'Guardar', 'Use o botão Guardar do objetivo.'],
      ['bar-chart', 'Simular', 'Teste valores antes de decidir.'],
    ],
  },
  mei: {
    drawing: 'briefcase',
    intro: 'A sua empresa separada do que é pessoal.',
    items: [
      ['bank2', 'Escolher a conta', 'Diga qual é a da empresa.'],
      ['receipt', 'Acompanhar o DAS', 'Veja se o mês está pago.'],
      ['bar-chart', 'Olhar o ano', 'Quanto entrou, o que você tirou e as despesas.'],
    ],
  },
  habitos: {
    drawing: 'heart',
    intro: 'O que você quer repetir até virar costume.',
    items: [
      ['lightbulb', 'Começar', 'Crie um ou escolha uma ideia.'],
      ['check-circle', 'Marcar', 'Toque no sol do dia. Com número ou ml, diga quanto.'],
      ['clock', 'Ajustar', 'Momento, dias, meta e avisos ficam dentro dele.'],
      ['calendar-check', 'Fazer um desafio', 'Escolha de 7 a 100 dias, a partir de hoje.'],
      ['chat-square-text', 'Anotar o dia', 'Uma frase sobre como foi.'],
      ['moon-stars', 'Pausar', 'O que você já fez continua guardado.'],
    ],
  },
  diario: {
    drawing: 'chat-square-text',
    intro: 'Como foi o seu dia, com as suas palavras.',
    items: [
      ['pencil', 'Escrever', 'Conte como foi e toque em Salvar.'],
      ['chat-dots', 'Destravar', 'Peça uma pergunta para começar.'],
      ['calendar3', 'Voltar um dia', 'Escreva sobre outra data.'],
    ],
  },
  ciclo: {
    drawing: 'droplet',
    intro: 'O seu ciclo e a sua saúde, num lugar só seu.',
    items: [
      ['droplet', 'Registrar', 'Período, fluxo e sintomas do dia.'],
      ['calendar-heart', 'Prever', 'Abra Histórico e previsões para ver os próximos.'],
      ['capsule', 'Pílula', 'Monte a cartela e receba o lembrete.'],
      ['clipboard2-pulse', 'Consultas', 'Guarde datas e perguntas para levar.'],
      ['file-earmark-pdf', 'Resumo em PDF', 'Leve para a consulta.'],
    ],
  },
  ajustes: {
    drawing: 'gear',
    intro: 'O aurora do seu jeito.',
    items: [
      ['palette', 'Tema', 'Claro, escuro ou automático.'],
      ['eye', 'O que aparece', 'Esconda o que você não usa.'],
      ['bell', 'Lembretes', 'Resumo da manhã e o que mais avisar.'],
      ['lock', 'Proteger o app', 'Ligue o bloqueio do aparelho.'],
      ['phone', 'Usar como aplicativo', 'Coloque na tela de início.'],
      ['universal-access', 'Leitura', 'Texto, contraste e movimento.'],
      ['tag', 'Categorias', 'Nomes, cores, ícones e limites.'],
      ['cloud-arrow-down', 'Seus dados', 'Baixe, restaure ou abra a lixeira.'],
    ],
  },
};

export const areaHelpButton = (id) =>
  AREAS[id] &&
  iconButton({
    title: 'O que dá para fazer aqui',
    icon: 'question-circle',
    quiet: true,
    data: { action: 'about', area: id },
  });

const helpRow = ([drawing, title, how]) => h`<li>${duo(drawing)}<div><b>${title}</b><p>${how}</p></div></li>`;

/** @param {import('./app.js').App} app */
export function openAreaHelp(app, id) {
  const { drawing, intro, items } = AREAS[id];
  app.openSheet({
    draw: () => h`${sheetHead('Como usar', 'muted')}<div class="area-hero">${duo(drawing)}
        <h2 id="sheet-title">${screenOf(id).title}</h2><p>${intro}</p></div>
      <ul class="area-help">${items.map(helpRow)}</ul>
      <div class="actions"><button class="btn btn-primary btn-lg btn-block" type="button" data-action="close-sheet">Entendi</button></div>`,
  });
}
