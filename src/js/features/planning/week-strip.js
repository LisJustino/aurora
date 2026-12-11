// Faixa da semana do Planejar: um meio sol por dia com quanto das tarefas daquele dia foi feito.
// Tocar no dia troca a lista para as tarefas dele. Funções puras.
import { addDays } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { icon } from '../../utils/icons.js';
import { halfSun } from '../../utils/half-sun.js';
import { weekDays } from './week.js';

const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WEEKDAY_LONG = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

const weekday = (day) => new Date(`${day}T12:00:00`).getDay();

export function weekStripDays({ tasks = [], anchor, today, weekStart = 1 }) {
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
    };
  });
}

// Começo da semana vizinha (para as setas).
export const shiftWeek = (anchor, weeks) => addDays(anchor, weeks * 7);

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

export function dayStripLabel({ long, num, total, done, isToday }) {
  const when = isToday ? `Hoje, ${long} ${num}` : `${long.charAt(0).toUpperCase()}${long.slice(1)} ${num}`;
  if (!total) return `${when}: sem tarefas`;
  return `${when}: ${done} de ${total} ${total === 1 ? 'tarefa feita' : 'tarefas feitas'}`;
}

export function renderWeekStrip(days, selected = '') {
  return h`<section class="plan-week" aria-label="Semana de ${weekRangeLabel(days)}">
    <div class="plan-week-head"><button type="button" class="ibtn" data-action="plan-week-shift" data-v="-1"
      aria-label="Semana anterior">${icon('chevLeft', 18)}</button><span class="plan-week-range">${weekRangeLabel(days)}</span><button
      type="button" class="ibtn" data-action="plan-week-shift" data-v="1" aria-label="Próxima semana">${icon('chevRight', 18)}</button></div>
    <div class="plan-week-days">${days.map(
      (
        item,
      ) => h`<button type="button" class="plan-week-day${item.isToday ? ' is-today' : ''}${item.total ? '' : ' is-empty'}"
        data-action="plan-day" data-v="${item.day}" aria-pressed="${String(selected === item.day)}"
        aria-label="${dayStripLabel(item)}"><span class="plan-week-name" aria-hidden="true">${item.short}</span>${halfSun(
          {
            value: item.done,
            total: item.total || 1,
            label: '',
            size: 'sm',
            className: 'plan-week-sun',
          },
        )}<span class="plan-week-num" aria-hidden="true">${item.num}</span></button>`,
    )}</div>
  </section>`;
}

// Versão só para olhar (revisão da semana): os sete meios sóis sem botões nem setas.
export function renderWeekSuns(days) {
  return h`<ul class="plan-week-days plan-week-static" aria-label="Tarefas feitas em cada dia">${days.map(
    (item) => h`<li class="plan-week-day${item.isToday ? ' is-today' : ''}${item.total ? '' : ' is-empty'}"><span
      class="sr">${dayStripLabel(item)}</span><span class="plan-week-name" aria-hidden="true">${item.short}</span>${halfSun(
        {
          value: item.done,
          total: item.total || 1,
          label: '',
          size: 'sm',
          className: 'plan-week-sun',
        },
      )}<span class="plan-week-num" aria-hidden="true">${item.num}</span></li>`,
  )}</ul>`;
}
