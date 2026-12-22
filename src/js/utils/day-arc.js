// Arco do progresso do dia (cartão-herói do Início e do Planejar): trilho claro,
// progresso na cor da área e bolinha vazada na ponta.
// Funções puras: devolvem HTML, sem tocar no DOM. Não confundir com o meio sol de
// progresso (half-sun.js), usado nos sóis das áreas e nos primeiros passos.

import { h, raw } from './dom.js';
import { halfSunProgress } from './half-sun.js';

// Geometria do arco: viewBox 0 0 340 200, arco de 146 de raio
// centrado em (170, 186), do ponto (24, 186) ao ponto (316, 186).
const DAY_ARC = Object.freeze({
  width: 340,
  height: 200,
  cx: 170,
  cy: 186,
  r: 146,
  startX: 24,
  endX: 316,
  horizonY: 188,
});

const ARC_PATH = `M${DAY_ARC.startX} ${DAY_ARC.cy} A${DAY_ARC.r} ${DAY_ARC.r} 0 0 1 ${DAY_ARC.endX} ${DAY_ARC.cy}`;
const round = (number) => Math.round(number * 100) / 100;
const clamp01 = (value) => Math.min(1, Math.max(0, Number(value) || 0));

// Raios do sol na ponta do arco: o leque abre para fora da curva, sem passar por cima dela.
function sunRays(x, y) {
  // Perto do horizonte o leque para de deitar, para o sol não brilhar para baixo.
  const lowest = (24 * Math.PI) / 180;
  const outward = -Math.min(Math.PI - lowest, Math.max(lowest, Math.atan2(DAY_ARC.cy - y, x - DAY_ARC.cx)));
  const rays = [-48, -24, 0, 24, 48]
    .map((deg) => {
      const a = outward + (deg * Math.PI) / 180;
      const from = 24;
      const to = 38;
      return `<line x1="${round(x + from * Math.cos(a))}" y1="${round(y + from * Math.sin(a))}" x2="${round(
        x + to * Math.cos(a),
      )}" y2="${round(y + to * Math.sin(a))}"/>`;
    })
    .join('');
  return `<g class="day-arc-rays" style="transform-origin:${x}px ${y}px">${rays}</g>`;
}

/**
 * @param {object} options
 * @param {number} options.done Quanto já foi feito hoje.
 * @param {number} options.total Quanto há no total hoje.
 * @param {string} options.label Frase lida pelo leitor de tela, com o que o arco mostra.
 * @param {string} [options.phrase] Legenda sob o número. Sem ela, vale o texto padrão do Início.
 * @param {boolean} [options.count] Mostra "x de y" no meio do arco (Dinheiro mostra o valor ao lado).
 */
export function dayArc({ done, total, label, phrase, count = true, alive = false } = {}) {
  const progress = halfSunProgress(done, total);
  const percent = Math.round(progress * 100);
  const angle = Math.PI * (1 - clamp01(progress));
  const kx = round(DAY_ARC.cx + DAY_ARC.r * Math.cos(angle));
  const ky = round(DAY_ARC.cy - DAY_ARC.r * Math.sin(angle));
  const caption = phrase ?? 'feitos hoje entre tarefas e hábitos';
  return h`<figure class="day-arc sun-wrap${progress >= 1 ? ' is-complete' : ''}${alive ? ' is-alive' : ''}" role="img" aria-label="${label}">
    <svg class="day-arc-art sun-svg" viewBox="0 0 ${DAY_ARC.width} ${DAY_ARC.height}" aria-hidden="true" focusable="false">
      <line class="day-arc-horizon" x1="12" y1="${DAY_ARC.cy}" x2="328" y2="${DAY_ARC.cy}"/>
      <path class="day-arc-track" d="${ARC_PATH}"/>
      ${percent > 0 ? raw(`<path class="day-arc-fill" pathLength="1" d="M${DAY_ARC.startX} ${DAY_ARC.cy} A${DAY_ARC.r} ${DAY_ARC.r} 0 0 1 ${kx} ${ky}"/>`) : ''}
      ${percent > 0 || alive ? raw(`<circle class="day-arc-knob" cx="${kx}" cy="${ky}" r="${alive ? 14 : 9}"/>`) : ''}
      ${progress >= 1 || alive ? raw(sunRays(kx, ky)) : ''}
    </svg>
    ${
      count
        ? h`<figcaption class="day-arc-count sun-center" aria-hidden="true"><b class="big-num num">${done}<small> de ${total}</small></b><span
      class="sun-cap">${caption}</span></figcaption>`
        : ''
    }
  </figure>`;
}
