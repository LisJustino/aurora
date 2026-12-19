// Revisão da semana: quatro destaques, cada um comparado com o mesmo trecho da semana passada.
// Sem histórias nem gráficos: número, o que ele é e a comparação em uma frase. Funções puras.
import { brl } from '../../utils/currency.js';

const plural = (n, one, many) => (n === 1 ? one : many);

export function compareCount(current, previous, one, many) {
  const diff = current - previous;
  if (!previous && !current) return '';
  if (diff === 0) return 'Igual à semana passada.';
  const n = Math.abs(diff);
  return `${n} ${plural(n, one, many)} a ${diff > 0 ? 'mais' : 'menos'} que na semana passada.`;
}

export function reviewHighlights({ review, previous, money = null }) {
  const items = [
    {
      id: 'tasks',
      value: String(review.tasks.completed),
      label: plural(review.tasks.completed, 'tarefa feita', 'tarefas feitas'),
      compare: compareCount(review.tasks.completed, previous.tasks.completed, 'tarefa', 'tarefas'),
    },
  ];
  if (review.habits.count) {
    items.push({
      id: 'habits',
      value: `${review.habits.completed} de ${review.habits.scheduled}`,
      label: 'hábitos marcados',
      compare: compareCount(review.habits.completed, previous.habits.completed, 'marcação', 'marcações'),
    });
  }
  items.push({
    id: 'water',
    value: String(review.waterDays),
    label: plural(review.waterDays, 'dia com a meta de água', 'dias com a meta de água'),
    compare: compareCount(review.waterDays, previous.waterDays, 'dia', 'dias'),
  });
  if (money) {
    const { current, previous: before, hasPrevious } = money.spending;
    const diff = current - before;
    items.push({
      id: 'money',
      value: money.hidden ? '••••' : brl(current),
      label: 'gastos até hoje',
      compare:
        money.hidden || !hasPrevious
          ? ''
          : diff === 0
            ? 'Igual ao mesmo trecho da semana passada.'
            : `${brl(Math.abs(diff))} a ${diff > 0 ? 'mais' : 'menos'} que no mesmo trecho da semana passada.`,
    });
  }
  // Sem hábitos ou sem finanças, as atrasadas completam os quatro destaques.
  if (items.length < 4) {
    items.push({
      id: 'overdue',
      value: String(review.tasks.overdue),
      label: plural(review.tasks.overdue, 'tarefa atrasada', 'tarefas atrasadas'),
      compare: review.tasks.overdue ? '' : 'Nada ficou para trás.',
    });
  }
  return items.slice(0, 4);
}
