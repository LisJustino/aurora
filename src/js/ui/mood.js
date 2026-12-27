// @ts-check
import { h } from '../utils/dom.js';
import { sun } from './sun.js';

const LEVELS = 5;

/** O humor de um dia, em cinco faixas. Sem humor anotado, o sol fica apagado. @param {number | null} mood */
export const moodSun = (mood) => sun(LEVELS, mood || 0);

/**
 * A página de um dia já guardada, para ler.
 * @param {{ mood: { value: number, title: string } | null, text: string }} page
 */
export const journalPage = ({ mood, text }) =>
  h`<div class="journal-page"><div class="journal-kept">${moodSun(mood?.value ?? null)}<div>${mood && h`<b>${mood.title}</b>`}<small>Guardado no seu diário</small></div></div>${text && h`<p>${text}</p>`}</div>`;

/** @param {{ value: number, title: string }[]} moods @param {number | null} chosen @param {string} [action] */
export const moodPicker = (moods, chosen, action = 'mood') =>
  h`<div class="mood-picker" role="group" aria-label="Como foi o dia">${moods.map(
    ({ value, title }) =>
      h`<button type="button" aria-pressed="${String(value === chosen)}" data-action="${action}" data-value="${value}">${moodSun(value)}${title}</button>`,
  )}</div>`;

/**
 * O mês pelo humor de cada dia. Dia sem página fica só com o número.
 * @param {{ label: string, letters: string[], blanks: number,
 *   days: { day: string, number: number, hasPage: boolean, mood: number | null, label: string, isToday: boolean, opens: boolean }[] }} month
 *   `opens` nos dias que já passaram: abre a página ou começa uma
 */
export const moodMonth = ({ label, letters, blanks, days }) =>
  h`<div class="mood-month" role="group" aria-label="${label}">${letters.map((letter) => h`<small aria-hidden="true">${letter}</small>`)}${
    blanks > 0 && h`<i style="grid-column:span ${blanks}"></i>`
  }${days.map(({ day, number, hasPage, mood, label: name, isToday, opens }) => {
    const content = h`${hasPage && moodSun(mood)}<b>${number}</b>`;
    return opens
      ? h`<button type="button" data-action="page" data-day="${day}" aria-label="${name}">${content}</button>`
      : h`<span class="${isToday && 'is-today'}">${content}</span>`;
  })}</div>`;

/** Uma página antiga que volta. @param {{ title: string, text: string, note: string, day: string }} memory */
export const memoryPage = ({ title, text, note, day }) =>
  h`<section class="memory"><h2>${title}</h2><blockquote>${text}</blockquote><small>${note}</small>
    <div class="actions"><button class="btn btn-light btn-sm" type="button" data-action="page" data-day="${day}">Abrir a página</button><button class="btn btn-link btn-sm" type="button" data-action="hide-memory" data-day="${day}">Esconder</button></div></section>`;
