// @ts-check
import { h, raw } from '../utils/dom.js';

const CENTER = { x: 120, y: 124 };
const OUTER = 118;

/**
 * O ciclo em riscos, um por dia. O de hoje é maior e os que ainda não vieram ficam claros.
 * @param {{ day: number, length: number, period: number, fertile: [number, number] }} cycle
 */
export function cycleArc({ day, length, period, fertile: [fertileStart, fertileEnd] }) {
  const line = (index) => {
    const angle = Math.PI * (1 - (index - 0.5) / length);
    const isToday = index === day;
    const at = (radius) => [CENTER.x + radius * Math.cos(angle), CENTER.y - radius * Math.sin(angle)];
    const [x1, y1] = at(isToday ? 88 : 96);
    const [x2, y2] = at(OUTER);
    const tone = index <= period ? 0 : index >= fertileStart && index <= fertileEnd ? 3 : 5;
    const color = isToday ? 'var(--ink)' : `var(--sun-${tone})`;
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="${isToday ? 9 : 7}" opacity="${index > day ? 0.45 : 1}"/>`;
  };
  const lines = Array.from({ length }, (_, index) => line(index + 1)).join('');
  return h`<svg viewBox="-4 0 248 132" role="img" aria-label="Dia ${day} de ${length}" stroke-linecap="round">${raw(lines)}</svg>`;
}
