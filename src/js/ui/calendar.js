// @ts-check
import { addDays, MESES, MESES_L, pk } from '../utils/dates.js';
import { h, raw } from '../utils/dom.js';
import { sun } from './sun.js';

const LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

/**
 * Os doze meses de um ano, um sol para cada.
 * @param {(number | null)[]} shares de 0 a 1, nulo no mês sem nada
 * @param {(share: number) => string} describe o que o leitor de tela ouve
 */
export const yearSuns = (shares, describe) =>
  h`<ol class="month-suns">${shares.map(
    (
      share,
      index,
    ) => h`<li>${sun(4, Math.round((share || 0) * 4))}<small><span aria-hidden="true">${MESES[index]}</span>
      <span class="visually-hidden">${MESES_L[index]}, ${share === null ? 'sem registro' : describe(share)}</span></small></li>`,
  )}</ol>`;

/**
 * O mês: o dia que passou é mais escuro quanto mais foi resolvido, e o que vem ganha um ponto se há algo marcado.
 * Os feriados têm cor, e o nome deles fica embaixo.
 * @param {{ month: string, today: string, selected: string, firstDay?: number,
 *   dayOf: (day: string) => { share: number | null, note?: string, holiday?: string } }} view
 *   `share` nulo é dia sem nada marcado
 */
export function monthGrid({ month, today, selected, firstDay = 1, dayOf }) {
  const start = `${month}-01`;
  const blanks = (pk(start).getDay() + 7 - firstDay) % 7;
  const days = [];
  for (let day = start; day.startsWith(month); day = addDays(day, 1))
    days.push({ day, number: Number(day.slice(8)), ...dayOf(day) });
  const holidays = days.filter(({ holiday }) => holiday);

  return h`<div class="calendar">${LETTERS.map((_, index) => h`<small aria-hidden="true">${LETTERS[(index + firstDay) % 7]}</small>`)}${
    blanks > 0 && h`<span style="grid-column:span ${blanks}"></span>`
  }${days.map(({ day, number, share, note, holiday }) => {
    const label = [
      `${number} de ${MESES_L[pk(day).getMonth()]}`,
      day === today && 'hoje',
      holiday && `feriado, ${holiday}`,
      note,
    ];
    return h`<button class="${day > today && 'is-ahead'} ${holiday && 'is-holiday'}" type="button" data-action="day"
      data-day="${day}" aria-pressed="${String(day === selected)}"${day === today && raw(' aria-current="date"')}
      aria-label="${label.filter(Boolean).join(', ')}"><b style="--share:${day < today ? share || 0 : 0}">${number}</b>${
        day > today && share !== null && h`<i></i>`
      }</button>`;
  })}</div>${
    holidays.length > 0 &&
    h`<ul class="holidays" aria-label="Feriados do mês">${holidays.map(
      ({ number, holiday }) => h`<li><b>${number}</b> ${holiday}</li>`,
    )}</ul>`
  }`;
}
