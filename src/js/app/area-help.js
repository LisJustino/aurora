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
      ['pencil', 'Anotar uma tarefa', 'Escreva embaixo, como “dentista sexta 15h”.'],
      ['cash-coin', 'Lançar um gasto', 'Escreva o nome e o valor: “mercado 54,90”.'],
      ['check-circle', 'Resolver', 'Toque no círculo do item.'],
      ['clock', 'Mudar um item', 'Toque nele para trocar dia, hora, prioridade ou aviso.'],
      ['list-check', 'Criar uma rotina', 'Abra uma tarefa e escreva os passos.'],
    ],
  },
  calendario: {
    drawing: 'calendar3',
    intro: 'Os seus dias no mês.',
    items: [
      ['calendar-check', 'Ver um dia', 'Toque no número.'],
      ['pencil', 'Marcar algo nele', 'Escolha o dia e escreva embaixo.'],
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
      ['pencil', 'Dar data e ícone', 'Toque no nome do item.'],
      ['grip-vertical', 'Mudar a ordem', 'Arraste pela alça.'],
      ['person-plus', 'Compartilhar', 'Abra a lista e toque no boneco.'],
    ],
  },
  ano: {
    drawing: 'flag',
    intro: 'O que você quer viver neste ano, mês a mês.',
    items: [
      ['pencil', 'Prometer algo', 'Escreva embaixo, como “viajar em julho”.'],
      ['lightbulb', 'Usar uma ideia', 'Toque em Ver ideias.'],
      ['plus-lg', 'Andar um passo', 'Metas com número têm o botão de somar.'],
      ['calendar3', 'Fechar o ano', 'Escolha o que levar para o próximo.'],
    ],
  },
  mes: {
    drawing: 'pie-chart',
    intro: 'O que entrou, o que saiu e quanto sobra no mês.',
    items: [
      ['arrow-left-right', 'Lançar', 'Gastei, Recebi ou Transferi, na barra de baixo.'],
      ['clock', 'Não esquecer contas', 'Veja o que falta pagar e receber.'],
      ['tag', 'Cuidar das categorias', 'Toque numa para ver os meses e pôr um limite.'],
      ['file-earmark-arrow-down', 'Trazer o extrato', 'Importe o arquivo do banco.'],
      ['eye', 'Esconder os valores', 'Toque no olho.'],
    ],
  },
  contas: {
    drawing: 'bank2',
    intro: 'Onde fica o seu dinheiro.',
    items: [
      ['wallet', 'Criar conta ou cartão', 'Escolha o banco e a cor vem junto.'],
      ['cash-coin', 'Ver os lançamentos', 'Toque na conta.'],
      ['credit-card', 'Abrir a fatura', 'Toque no cartão.'],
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
      ['clock', 'Ajustar', 'Momento, dias, meta e aviso ficam dentro dele.'],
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
      ['calendar-heart', 'Prever', 'Veja quando deve vir o próximo.'],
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
