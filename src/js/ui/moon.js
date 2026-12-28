// @ts-check
// A Lua em cada fase, como se vê do Brasil: a crescente tem a luz à esquerda, e a minguante, à direita.
import { PHASE_NAMES } from '../features/planning/moon.js';
import { h, raw } from '../utils/dom.js';

const LIT = ['', 'M10 2a8 8 0 0 0 0 16z', 'M10 2a8 8 0 1 1 0 16a8 8 0 1 1 0-16z', 'M10 2a8 8 0 0 1 0 16z'];

/** @param {number} phase posição em `PHASE_NAMES` */
export const moon = (phase) =>
  raw(
    `<svg class="moon" viewBox="0 0 20 20" aria-hidden="true"><circle class="moon-dark" cx="10" cy="10" r="8"/><path class="moon-lit" d="${LIT[phase]}"/><circle class="moon-edge" cx="10" cy="10" r="8"/></svg>`,
  );

/** A faixa embaixo do mês. @param {{ day: string, phase: number }[]} phases */
export const moonStrip = (phases) =>
  h`<ul class="moon-strip" aria-label="Fases da lua no mês">${phases.map(
    ({ day, phase }) => h`<li>${moon(phase)}<b>${Number(day.slice(8))}</b><small>${PHASE_NAMES[phase]}</small></li>`,
  )}</ul>`;
