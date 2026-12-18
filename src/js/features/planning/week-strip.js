// Faixa da semana do Planejar: um meio sol por dia com quanto das tarefas daquele dia foi feito.
// Funções puras. A faixa interativa antiga saiu na Parte 2 (a aba Hoje usa os selos da
// semana); ficam as funções usadas pela revisão (shell.js) e pelos testes.
import { h } from '../../utils/dom.js';
import { halfSun } from '../../utils/half-sun.js';
import { weekDays } from './week.js';

const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WEEKDAY_LONG = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

const weekday = (day) => new Date(`${day}T12:00:00`).getDay();

// phaseOf (opcional): fase do ciclo de cada dia, quando o Ciclo pode aparecer no Planejar.
export function weekStripDays({ tasks = [], anchor, today, weekStart = 1, phaseOf = null }) {
  return weekDays(anchor || today, weekStart).map((day) => {
    const own = tasks.filter((task) => task.dueDate === day);
    const done = own.filter((task) => task.done).length;
    return {
      day,
      short: WEEKDAY_SHORT[weekday(day)],
      long: WEEKDAY_LONG[weekday(day)],
      num: Number(day.slice(8, 10)),
      total: own.length,
      done,
      open: own.length - done,
      isToday: day === today,
      isPast: day < today,
      phase: phaseOf ? phaseOf(day) : null,
    };
  });
}

// "1 a 7 de dezembro" ou "29 de dezembro a 4 de janeiro".
export function weekRangeLabel(days) {
  const first = days[0].day;
  const last = days[days.length - 1].day;
  const month = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('pt-BR', { month: 'long' });
  const d = (day) => Number(day.slice(8, 10));
  return month(first) === month(last)
    ? `${d(first)} a ${d(last)} de ${month(last)}`
    : `${d(first)} de ${month(first)} a ${d(last)} de ${month(last)}`;
}

export function dayStripLabel({ long, num, total, done, isToday, phase = null }) {
  const when = isToday ? `Hoje, ${long} ${num}` : `${long.charAt(0).toUpperCase()}${long.slice(1)} ${num}`;
  const tasks = total ? `${done} de ${total} ${total === 1 ? 'tarefa feita' : 'tarefas feitas'}` : 'sem tarefas';
  return `${when}: ${tasks}${phase ? `. Ciclo: ${phase.label}` : ''}`;
}

// Fases da semana em uma linha curta, só nos dias em que a fase muda.
export function weekPhaseLine(days) {
  const parts = [];
  for (const item of days) {
    if (!item.phase) continue;
    const last = parts[parts.length - 1];
    if (last?.key === item.phase.key && last.label === item.phase.label) last.to = item.num;
    else parts.push({ key: item.phase.key, label: item.phase.label, from: item.num, to: item.num });
  }
  return parts.map((part) => ({
    ...part,
    text: `${part.label} ${part.from === part.to ? `dia ${part.from}` : `${part.from} a ${part.to}`}`,
  }));
}

// Versão só para olhar (revisão da semana): os sete meios sóis sem botões nem setas.
export function renderWeekSuns(days) {
  return h`<ul class="plan-week-days plan-week-static" aria-label="Tarefas feitas em cada dia">${days.map(
    (item) => h`<li class="plan-week-day${item.isToday ? ' is-today' : ''}"><span
      class="sr">${dayStripLabel(item)}</span><span class="plan-week-name" aria-hidden="true">${item.short}</span>${halfSun(
        {
          value: item.done,
          total: item.total || 1,
          label: '',
          size: 'md',
          fill: item.isToday,
          className: 'plan-week-sun',
        },
      )}<span class="plan-week-num" aria-hidden="true">${item.num}</span></li>`,
  )}</ul>`;
}
