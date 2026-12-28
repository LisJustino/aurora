// Ideias para o ano, por assunto. Cada uma entra no seu mês e sai da lista.
import { addGoal, GOAL_LIMITS, goalsOf, MONTH_NAMES } from '../../features/planning/goals.js';
import { chip } from '../../ui/controls.js';
import { duo, icon } from '../../ui/icons.js';
import { list, listRow } from '../../ui/lists.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';

const SUBJECTS = [
  {
    title: 'Dinheiro',
    ideas: [
      ['Começar uma reserva', 1, 'piggy-bank'],
      ['Fazer o imposto de renda', 4, 'file-earmark-text'],
      ['Rever os gastos', 6, 'pie-chart'],
    ],
  },
  {
    title: 'Saúde',
    ideas: [
      ['Marcar os exames', 2, 'clipboard2-pulse'],
      ['Fazer um check-up', 10, 'heart-pulse'],
    ],
  },
  {
    title: 'Vida',
    ideas: [
      ['Ler um livro', 3, 'book'],
      ['Escolher o presente das mães', 5, 'gift'],
      ['Viajar', 7, 'airplane'],
      ['Fazer um curso', 8, 'pencil'],
      ['Cuidar da casa', 9, 'house-door'],
      ['Planejar as festas', 11, 'balloon-heart'],
      ['Fechar o ano', 12, 'flag'],
    ],
  },
];

/**
 * @param {import('../app.js').App} app
 * @param {string} year
 * @param {number} firstMonth o primeiro mês que ainda não passou
 * @param {(month: number) => void} onAdd para a tela abrir o mês da ideia que entrou
 */
export function openYearIdeas(app, year, firstMonth, onAdd) {
  let subject = '';

  function remaining() {
    const taken = new Set(goalsOf(app.account, year, app.today).map(({ title }) => title));
    return SUBJECTS.map(({ title, ideas }) => ({
      title,
      ideas: ideas.filter(([name, month]) => month >= firstMonth && !taken.has(name)),
    })).filter(({ ideas }) => ideas.length);
  }

  const ideaRow = ([name, month, drawing]) =>
    listRow({
      title: name,
      note: MONTH_NAMES[month - 1],
      lead: duo(drawing),
      trail: icon('plus-lg'),
      data: { action: 'add', value: name, month },
    });

  const sheet = app.openSheet({
    draw() {
      const subjects = remaining();
      const shown = subjects.find(({ title }) => title === subject) || subjects[0];
      return h`${sheetHead('Ano', 'muted')}<h2 id="sheet-title">Ideias</h2>${
        shown
          ? h`<div class="chips" role="group" aria-label="Assunto">${subjects.map(({ title }) =>
              chip({ title, selected: title === shown.title, data: { action: 'subject', value: title } }),
            )}</div>${list(shown.ideas.map(ideaRow))}`
          : h`<p class="muted">Você já tem todas daqui.</p>`
      }`;
    },
    actions: {
      subject({ value }) {
        subject = value;
        sheet.redraw();
      },
      add({ value, month }) {
        let isAdded = false;
        const undo = app.change((draft) => {
          isAdded = addGoal(draft, year, value, Number(month));
        });
        if (!isAdded) return app.say(`São até ${GOAL_LIMITS.goals} por ano`);
        onAdd(Number(month));
        app.draw();
        app.say('Meta criada', undo);
      },
    },
  });
}
