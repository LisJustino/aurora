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
