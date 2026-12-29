// @ts-check
// O dia de exemplo da página inicial. As linhas e o sol são os mesmos de Hoje.
import { dayHead, dayList, nowCard } from '../app/path.js';
import { h } from '../utils/dom.js';

const DAY = '2026-12-22';

/** @returns {import('../features/day/describe.js').DayItem} */
const item = (kind, id, title, extra) => ({
  key: `${kind}:${id}`,
  kind,
  id,
  title,
  day: DAY,
  hour: null,
  moment: '',
  done: false,
  late: false,
  priority: 0,
  isFixed: true,
  ...extra,
});

export const demoDay = () => [
  item('habit', 'agua', 'Beber água', { moment: 'manha', icon: 'droplet', done: true }),
  item('task', 'relatorio', 'Enviar o relatório', { hour: 11 }),
  item('event', 'consulta', 'Consulta', { hour: 14 }),
  item('bill', 'luz', 'Conta de luz', { cents: 14230 }),
  item('habit', 'ler', 'Ler 10 minutos', { moment: 'noite', icon: 'book' }),
];

/** @param {any[]} items @param {{ doneOpen?: boolean, fresh?: boolean }} [options] */
export const demoView = (items, { doneOpen = false, fresh = false } = {}) =>
  h`${dayHead(items, { fresh, tag: 'h2' })}${items
    .filter(({ done }) => !done)
    .slice(0, 1)
    .map((next) => nowCard(next, DAY))}${dayList({ items, today: DAY, doneOpen })}${
    items.every(({ done }) => done) &&
    h`<div class="actions"><button class="btn btn-light" type="button" data-action="restart">Começar de novo</button></div>`
  }`;
