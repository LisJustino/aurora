// @ts-check
import { PHASE_NAMES } from '../features/planning/moon.js';
import { addDays, MESES, MESES_L, pk } from '../utils/dates.js';
import { h, raw } from '../utils/dom.js';
import { moon } from './moon.js';
import { sun } from './sun.js';

const MAX_NAMES = 3;
const LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

/** @typedef {{ key: string, title: string, time?: string, done?: boolean, late?: boolean, opens?: boolean, moves?: boolean }} DayName */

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

const DAY_TONES = 5;
/** Meio sol pequeno, um a cada 10 de largura. */
const dot = (index) => `M${index * 10 + 0.6} 8a4.4 4.4 0 0 1 8.8 0Z`;

/** De 0, apagado, a 5, o tom mais forte. @param {number | null} share */
export const dayTone = (share) => Math.ceil((share || 0) * DAY_TONES);

/**
 * O ano dia por dia, um mês em cada linha. O leitor de tela não passa por aqui: o texto ao lado diz os números.
 * @param {(number | null)[][]} months quanto de cada dia, de 0 a 1
 * @param {number[]} [best] posições dos meses em destaque. Os outros ficam mais claros
 */
export const yearDots = (months, best = []) =>
  h`<ol class="year-dots" aria-hidden="true">${months.map((days, month) => {
    const tones = Array.from({ length: DAY_TONES + 1 }, () => '');
    days.forEach((share, index) => (tones[dayTone(share)] += dot(index)));
    const paths = tones.map(
      (path, tone) => path && `<path d="${path}" fill="var(--sun-${tone ? DAY_TONES - tone : 'off'})"/>`,
    );
    return h`<li class="${best.length > 0 && (best.includes(month) ? 'is-best' : 'is-dim')}" style="--row:${month}"><small>${MESES[month]}</small>${raw(`<svg viewBox="0 0 310 9">${paths.join('')}</svg>`)}</li>`;
  })}</ol>`;

/**
 * O que há em cada dia, para a tela larga. O leitor de tela não passa por aqui: o botão do dia já conta quantas
 * coisas há, e tocar nele abre a lista.
 */
function dayNames(names, holiday) {
  const shown = names.length > MAX_NAMES ? names.slice(0, MAX_NAMES - 1) : names;
  const rest = names.length - shown.length;
  return h`<ul class="day-names" aria-hidden="true">${holiday && h`<li class="is-holiday">${holiday}</li>`}${shown.map(
    ({ key, title, time, done, late, opens, moves }) => {
      const classes = [done && 'is-done', late && 'is-late', moves && 'is-movable'].filter(Boolean).join(' ');
      return h`<li class="${classes}" title="${late ? `${title}, atrasada` : title}"${
        opens && h` data-action="open" data-key="${key}"`
      }>${time && h`<time>${time}</time> `}<span>${title}</span></li>`;
    },
  )}${rest > 0 && h`<li class="day-rest">mais ${rest}</li>`}</ul>`;
}

/**
 * O mês: o dia que passou é mais escuro quanto mais foi resolvido, e o que vem ganha um ponto se há algo marcado.
 * Os feriados têm cor, e o nome deles fica embaixo.
 * @param {{ month: string, today: string, selected: string, firstDay?: number,
 *   dayOf: (day: string) => { share: number | null, note?: string, holiday?: string, isOptional?: boolean, names?: DayName[],
 *     moonPhase?: number } }} view
 *   `share` nulo é dia sem nada marcado. Com `names`, a tela larga mostra o nome das coisas em cada dia
 */
export function monthGrid({ month, today, selected, firstDay = 1, dayOf }) {
  const start = `${month}-01`;
  const blanks = (pk(start).getDay() + 7 - firstDay) % 7;
  const days = [];
  for (let day = start; day.startsWith(month); day = addDays(day, 1))
    days.push({ day, number: Number(day.slice(8)), ...dayOf(day) });
  const holidays = days.filter(({ holiday }) => holiday);

  const hasNames = days.some(({ names }) => names);
  const weeks = Math.ceil((blanks + days.length) / 7);

  return h`<div class="calendar ${hasNames && 'has-names'}" style="--weeks:${weeks}">${LETTERS.map((_, index) => h`<small aria-hidden="true">${LETTERS[(index + firstDay) % 7]}</small>`)}${
    blanks > 0 && h`<span style="grid-column:span ${blanks}"></span>`
  }${days.map(({ day, number, share, note, holiday, isOptional, names, moonPhase }) => {
    const label = [
      `${number} de ${MESES_L[pk(day).getMonth()]}`,
      day === today && 'hoje',
      holiday && `${isOptional ? 'ponto facultativo' : 'feriado'}, ${holiday}`,
      note,
      moonPhase !== undefined && `Lua ${PHASE_NAMES[moonPhase].toLowerCase()}`,
    ];
    const done = `--share:${day < today ? share || 0 : 0}`;
    const button = h`<button class="${day > today && 'is-ahead'} ${holiday && 'is-holiday'}" type="button" data-action="day"
      data-day="${day}" aria-pressed="${String(day === selected)}"${day === today && raw(' aria-current="date"')}
      aria-label="${label.filter(Boolean).join(', ')}"><b style="${done}">${number}</b>${
        day > today && share !== null && h`<i></i>`
      }${moonPhase !== undefined && moon(moonPhase)}</button>`;
    return names
      ? h`<div class="day" style="${done}" data-drop="${day}">${button}${(names.length > 0 || holiday) && dayNames(names, holiday)}</div>`
      : button;
  })}</div>${
    holidays.length > 0 &&
    h`<ul class="holidays" aria-label="Feriados do mês">${holidays.map(
      ({ number, holiday, isOptional }) =>
        h`<li><b>${number}</b> ${holiday}${isOptional && ', ponto facultativo'}</li>`,
    )}</ul>`
  }`;
}
