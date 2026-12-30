// @ts-check
import { dataset, h } from '../utils/dom.js';
import { sun } from './sun.js';

const LEVELS = 5;

/** O humor de um dia, em cinco faixas. Sem humor anotado, o sol fica apagado. @param {number | null} mood */
export const moodSun = (mood) => sun(LEVELS, mood || 0);

/**
 * O dia escolhido no mês: o humor, o que foi escrito e o que leva de volta à página.
 * @param {{ title: string, mood: number | null, text: string, data: Record<string, string> }} day
 */
export const dayCard = ({ title, mood, text, data }) =>
  h`<section class="day-card" aria-live="polite"><div>${moodSun(mood)}<b>${title}</b></div>${text && h`<p>${text}</p>`}
    <button class="btn btn-light btn-sm" type="button"${dataset(data)}>Abrir a página</button></section>`;

/** @param {{ value: number, title: string }[]} moods @param {number | null} chosen @param {string} [action] */
export const moodPicker = (moods, chosen, action = 'mood') =>
  h`<div class="mood-picker" role="group" aria-label="Como foi o dia">${moods.map(
    ({ value, title }) =>
      h`<button type="button" aria-pressed="${String(value === chosen)}" data-action="${action}" data-value="${value}">${moodSun(value)}${title}</button>`,
  )}</div>`;

/**
 * O mês pelo humor de cada dia. Dia sem página fica só com o número.
 * @param {{ label: string, letters: string[], blanks: number,
 *   days: { day: string, number: number, hasPage: boolean, mood: number | null, label: string, isToday: boolean, opens: boolean }[],
 *   selected?: string, isWeek?: boolean }} month
 *   `opens` nos dias que se pode tocar: mostra o que foi escrito ou começa uma página.
 *   `isWeek` são só sete dias: o sol é maior e aparece também, apagado, no dia sem página
 */
export const moodMonth = ({ label, letters, blanks, days, selected, isWeek = false }) =>
  h`<div class="mood-month${isWeek && ' is-week'}" role="group" aria-label="${label}">${letters.map((letter) => h`<small aria-hidden="true">${letter}</small>`)}${
    blanks > 0 && h`<i style="grid-column:span ${blanks}"></i>`
  }${days.map(({ day, number, hasPage, mood, label: name, isToday, opens }) => {
    const content = h`${(hasPage || isWeek) && moodSun(mood)}<b>${number}</b>`;
    return opens
      ? h`<button type="button" data-action="pick" data-day="${day}" aria-pressed="${String(day === selected)}" class="${isToday && 'is-today'}" aria-label="${name}">${content}</button>`
      : h`<span class="${isToday && 'is-today'}">${content}</span>`;
  })}</div>`;

/** Uma página antiga que volta. @param {{ title: string, text: string, note: string, day: string }} memory */
export const memoryPage = ({ title, text, note, day }) =>
  h`<section class="memory"><h2>${title}</h2><blockquote>${text}</blockquote><small>${note}</small>
    <div class="actions"><button class="btn btn-light btn-sm" type="button" data-action="page" data-day="${day}">Abrir a página</button><button class="btn btn-link btn-sm" type="button" data-action="hide-memory" data-day="${day}">Esconder</button></div></section>`;
