// @ts-check
// O sol do dia numa paisagem que muda com a hora. As faixas continuam contando o que foi resolvido.
import { raw } from '../utils/dom.js';
import { sunBands } from './sun.js';

/** @typedef {import('../features/day/mood-of-day.js').DayPart} DayPart */

const RAYS = 11;
const HORIZON = { x: 112, y: 100 };

const line = (d) => `<path class="sky-line" d="${d}"/>`;
const bird = (x, y, size) =>
  `<path class="sky-line" transform="translate(${x} ${y}) scale(${size})" d="M0 0q4-5 8 0q4-5 8 0"/>`;
const cloud = (x, y, size) =>
  `<path class="cloud" transform="translate(${x} ${y}) scale(${size})" d="M5 14a5 5 0 0 1 0-10a9 9 0 0 1 17-1a6.5 6.5 0 0 1 7 11Z"/>`;
/** @param {number[]} place */
const star = ([x, y, radius]) => `<circle class="star" cx="${x}" cy="${y}" r="${radius}"/>`;
const STARS = [
  [14, 52, 1.6],
  [62, 14, 1.7],
  [82, 26, 1.2],
  [150, 12, 1.4],
  [176, 26, 1.8],
  [204, 14, 1.3],
  [208, 48, 1.5],
];

/** @type {Record<DayPart, string>} */
const AROUND = {
  manha: bird(18, 34, 0.9) + bird(38, 23, 0.7) + cloud(180, 30, 0.95) + line('M194 62q-4-4 0-8t0-8'),
  tarde: cloud(8, 24, 1.15) + cloud(178, 12, 1.15) + cloud(196, 40, 0.7),
  fim:
    cloud(6, 38, 0.8) +
    bird(176, 30, 0.7) +
    bird(192, 22, 0.8) +
    bird(206, 33, 0.6) +
    line('M62 108h100M80 115h64M98 122h28'),
  noite: `<path class="moon" d="M34 17a14 14 0 1 0 15 20a12 12 0 0 1-15-20Z"/>${STARS.map(star).join('')}`,
};

function ray(index, isFull) {
  const angle = ((9 + index * 16.2) * Math.PI) / 180;
  const length = isFull && index % 2 === 0 ? 11 : 6;
  const point = (radius) =>
    `${(HORIZON.x + Math.cos(angle) * radius).toFixed(1)} ${(HORIZON.y - Math.sin(angle) * radius).toFixed(1)}`;
  return `<path style="--ray:${Math.abs(index - (RAYS - 1) / 2)}" d="M${point(60)}L${point(60 + length)}"/>`;
}

// O `id` muda a cada coisa resolvida: assim o brilho recomeça mesmo quando a tela só troca o que mudou.
const rays = (id, isFull) =>
  `<g class="rays ${isFull ? 'is-full' : ''}" id="${id}">${Array.from({ length: RAYS }, (_, index) => ray(index, isFull)).join('')}</g>`;

/**
 * @param {DayPart} part
 * @param {number} total
 * @param {number} done
 * @param {{ fresh?: boolean }} [options] `fresh` acende a última faixa com um brilho em volta
 */
export function sky(part, total, done, { fresh = false } = {}) {
  const isFull = done >= total && total > 0;
  const isLit = part === 'fim' || part === 'noite';
  return raw(`<svg class="sun sky" viewBox="0 0 224 126" aria-hidden="true">${AROUND[part]}${
    isFull ? rays('rays-full', true) : fresh ? rays(`rays-${done}`, false) : ''
  }<g class="sky-sun" transform="translate(58 46) scale(.9)">${sunBands(total, done, { fresh })}</g>
    <path class="hill" d="M4 100C18 86 32 79 46 84C60 89 68 95 78 100Z"/>
    <path class="hill" d="M146 100C160 87 176 79 192 83C206 87 214 93 220 100Z"/>
    <path class="hill" d="M182 84V71L190 64L198 71V84Z"/><path class="roof" d="M179 72.5L190 63L201 72.5"/>
    <rect class="house-window ${isLit ? 'is-lit' : ''}" x="187" y="74" width="6" height="6" rx="1"/>
    ${line('M2 100H222')}</svg>`);
}

/**
 * O sol completo com os raios abertos, para comemorar fora de Hoje.
 * @param {number} bands
 * @param {{ isStill?: boolean, id?: string }} [options] `isStill` já aparece aberto, sem o movimento
 */
export const openSun = (bands, { isStill = false, id = 'open-sun' } = {}) =>
  raw(`<svg class="sun open-sun ${isStill ? 'is-still' : ''}" id="${id}" viewBox="30 26 164 75" aria-hidden="true">${rays(`${id}-rays`, true)}
    <g class="sky-sun" transform="translate(58 46) scale(.9)">${sunBands(bands, bands, { fresh: !isStill })}</g></svg>`);
