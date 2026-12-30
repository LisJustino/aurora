// Ideias para o ano, por assunto. Cada uma entra no seu mês e sai da lista.
import { goalIcon } from '../../features/planning/goal-icons.js';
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
      ['Começar uma reserva', 1],
      ['Fazer o imposto de renda', 4],
      ['Rever os gastos', 6],
    ],
  },
  {
    title: 'Saúde',
    ideas: [
      ['Marcar os exames', 2],
      ['Fazer um check-up', 10],
    ],
  },
  {
    title: 'Vida',
    ideas: [
      ['Ler um livro', 3],
      ['Escolher o presente das mães', 5],
      ['Viajar', 7],
      ['Fazer um curso', 8],
      ['Cuidar da casa', 9],
      ['Planejar as festas', 11],
      ['Fechar o ano', 12],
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

  const ideaRow = ([name, month]) =>
    listRow({
      title: name,
      note: MONTH_NAMES[month - 1],
      lead: duo(goalIcon({ title: name })),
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
