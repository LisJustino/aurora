// @ts-check
// Os dias em que a Lua muda de fase, pelo cálculo de Jean Meeus (Astronomical Algorithms, capítulo 49).
// Sem serviço de fora. Ficam de fora as correções de segundos: aqui só importa o dia, no fuso do aparelho.
import { dk } from '../../utils/dates.js';

export const PHASE_NAMES = Object.freeze(['Nova', 'Crescente', 'Cheia', 'Minguante']);

const RAD = Math.PI / 180;

/** @param {number} k 0 é a Lua nova de janeiro de 2000, e cada 0,25 é a fase seguinte */
function phaseTime(k) {
  const t = k / 1236.85;
  const quarter = ((Math.round(k * 4) % 4) + 4) % 4;
  const e = 1 - 0.002516 * t;
  const m = (2.5534 + 29.1053567 * k) * RAD;
  const mm = (201.5643 + 385.81693528 * k + 0.0107582 * t * t) * RAD;
  const f = (160.7108 + 390.67050284 * k - 0.0016118 * t * t) * RAD;
  const node = (124.7746 - 1.56375588 * k) * RAD;
  const sin = Math.sin;
  let day = 2451550.09766 + 29.530588861 * k + 0.00015437 * t * t - 0.00017 * sin(node);
  if (quarter === 0 || quarter === 2) {
    const isNew = quarter === 0;
    day +=
      (isNew ? -0.4072 : -0.40614) * sin(mm) +
      (isNew ? 0.17241 : 0.17302) * e * sin(m) +
      (isNew ? 0.01608 : 0.01614) * sin(2 * mm) +
      (isNew ? 0.01039 : 0.01043) * sin(2 * f) +
      (isNew ? 0.00739 : 0.00734) * e * sin(mm - m) -
      (isNew ? 0.00514 : 0.00515) * e * sin(mm + m) +
      (isNew ? 0.00208 : 0.00209) * e * e * sin(2 * m) -
      0.00111 * sin(mm - 2 * f) -
      0.00057 * sin(mm + 2 * f) +
      0.00056 * e * sin(2 * mm + m) -
      0.00042 * sin(3 * mm) +
      0.00042 * e * sin(m + 2 * f) +
      0.00038 * e * sin(m - 2 * f) -
      0.00024 * e * sin(2 * mm - m);
  } else {
    day +=
      -0.62801 * sin(mm) +
      0.17172 * e * sin(m) -
      0.01183 * e * sin(mm + m) +
      0.00862 * sin(2 * mm) +
      0.00804 * sin(2 * f) +
      0.00454 * e * sin(mm - m) +
      0.00204 * e * e * sin(2 * m) -
      0.0018 * sin(mm - 2 * f) -
      0.0007 * sin(mm + 2 * f) -
      0.0004 * sin(3 * mm) -
      0.00034 * e * sin(2 * mm - m) +
      0.00032 * e * sin(m + 2 * f) +
      0.00032 * e * sin(m - 2 * f) -
      0.00028 * e * e * sin(mm + 2 * m) +
      0.00027 * e * sin(2 * mm + m);
    const w =
      0.00306 -
      0.00038 * e * Math.cos(m) +
      0.00026 * Math.cos(mm) -
      0.00002 * Math.cos(mm - m) +
      0.00002 * Math.cos(mm + m) +
      0.00002 * Math.cos(2 * f);
    day += quarter === 1 ? w : -w;
  }
  return new Date((day - 2440587.5) * 86_400_000);
}

/**
 * As mudanças de fase de um mês, em ordem.
 * @param {string} month AAAA-MM
 * @returns {{ day: string, phase: number }[]} `phase` é a posição em `PHASE_NAMES`
 */
export function moonPhases(month) {
  const [year, number] = month.split('-').map(Number);
  const start = Math.floor((year + (number - 1) / 12 - 2000) * 12.3685) - 1;
  const phases = [];
  for (let step = 0; step < 16; step++) {
    const day = dk(phaseTime(start + step / 4));
    if (day.startsWith(month)) phases.push({ day, phase: (((start * 4 + step) % 4) + 4) % 4 });
  }
  return phases;
}
