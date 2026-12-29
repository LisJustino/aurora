// @ts-check
import { h, raw } from '../utils/dom.js';

const MAX_BANDS = 10;

function bandColor(index, bands) {
  const position = bands < 2 ? 0 : (index / (bands - 1)) * 5;
  const tone = Math.floor(position);
  const mix = Math.round((position - tone) * 100);
  return mix ? `color-mix(in oklab, var(--glow-${tone + 1}) ${mix}%, var(--glow-${tone}))` : `var(--glow-${tone})`;
}

/** Meia faixa do sol, apoiada na base de um quadro de 120 por 60. */
export function bandPath(index, bands) {
  const radius = bands === 1 ? 60 : (60 / (bands + 1)) * (index + 2);
  return `M${60 - radius} 60A${radius} ${radius} 0 0 1 ${60 + radius} 60Z`;
}

// Dia com mais de dez coisas divide as faixas: a última só acende quando tudo acabou.
function litBands(total, done) {
  if (total <= MAX_BANDS) return done;
  if (done >= total) return MAX_BANDS;
  return Math.min(MAX_BANDS - 1, Math.max(done ? 1 : 0, Math.round((done / total) * MAX_BANDS)));
}

/**
 * As faixas do meio sol, num quadro de 120 por 60, para pôr dentro de um desenho.
 * @param {number} total
 * @param {number} done
 * @param {{ fresh?: boolean, colors?: string[] }} [options] `fresh` anima a última faixa acesa
 */
export function sunBands(total, done, { fresh = false, colors } = {}) {
  const bands = Math.max(1, Math.min(total, MAX_BANDS));
  const lit = litBands(total, done);
  let paths = '';
  for (let index = bands - 1; index >= 0; index--) {
    const on = index < lit;
    const fill = on ? colors?.[index] || bandColor(index, bands) : 'var(--sun-off)';
    const edge = on ? '' : ' stroke="var(--bg)" stroke-width="1.8"';
    const isNew = fresh && index === lit - 1 ? ' class="is-new"' : '';
    paths += `<path${isNew} style="--band:${index}" d="${bandPath(index, bands)}" fill="${fill}"${edge}/>`;
  }
  return paths;
}

/**
 * Meio sol: uma faixa por coisa do dia, acesa do miolo para fora.
 * @param {number} total
 * @param {number} done
 * @param {{ fresh?: boolean, colors?: string[] }} [options] `fresh` anima a última faixa acesa
 */
export const sun = (total, done, options) =>
  raw(`<svg class="sun" viewBox="0 0 120 60" aria-hidden="true">${sunBands(total, done, options)}</svg>`);

const MARK_COLORS = [0, 1, 3, 5].map((tone) => `var(--sun-${tone})`);

/** Sol pequeno de um dia, café porque marca o que foi feito: vazio, pela metade ou cheio. `share` vai de 0 a 1. */
export const markSun = (share) =>
  share > 0 && share < 1
    ? sun(4, Math.max(1, Math.round(share * 4)), { colors: MARK_COLORS })
    : sun(1, share ? 1 : 0, { colors: ['var(--sun-1)'] });

const LOGO_COLORS = ['var(--logo-0)', 'var(--logo-1)', 'var(--logo-2)'];

export const logo = () => h`${sun(3, 3, { colors: LOGO_COLORS })}<span translate="no">aurora</span>`;

export const RISING_COLORS = [
  'var(--logo-0)',
  ...[1, 2, 3, 4, 5].map((tone) => `var(--sun-${tone})`),
  'color-mix(in oklab, var(--sun-5) 48%, var(--bg))',
  'color-mix(in oklab, var(--sun-5) 20%, var(--bg))',
];

/** O sol grande que nasce ao lado das telas de entrada. */
export const risingSun = () =>
  h`<div class="split-sun" aria-hidden="true">${sun(8, 8, { colors: RISING_COLORS })}</div>`;
