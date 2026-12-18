// O meio sol sobre o horizonte é a forma de todo progresso do app (a mesma da logo).
// Função pura: devolve o HTML, sem tocar no DOM. As cores e tamanhos ficam em design-system/half-sun.css.
import { h, raw } from './dom.js';

const SIZES = Object.freeze({
  lg: { stroke: 14 },
  md: { stroke: 10 },
  sm: { stroke: 6 },
});

// Fração entre 0 e 1. Sem total, ou com valores inválidos, o sol fica na posição inicial.
export function halfSunProgress(value, total) {
  const amount = Number(value);
  const max = Number(total);
  if (!Number.isFinite(amount) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.min(1, Math.max(0, amount / max));
}

// Ponto do sol no arco: começa à esquerda do horizonte e chega à direita quando o progresso é completo.
export function halfSunPoint(progress, { cx = 110, cy = 112, r = 99 } = {}) {
  const angle = Math.PI * Math.min(1, Math.max(0, progress));
  return { x: cx - r * Math.cos(angle), y: cy - r * Math.sin(angle) };
}

const round = (number) => Math.round(number * 100) / 100;
let fillCount = 0;

/**
 * @param {object} options
 * @param {number} options.value Quanto já foi feito.
 * @param {number} options.total Quanto há no total.
 * @param {string} options.label Frase lida pelo leitor de tela, com o que o sol mostra.
 * @param {string} [options.color] Cor do arco (padrão: cor de destaque).
 * @param {'lg'|'md'|'sm'} [options.size]
 * @param {string} [options.big] Texto grande no centro.
 * @param {string} [options.small] Texto pequeno embaixo do grande.
 * @param {string} [options.unit] Complemento menor ao lado do número grande (ex.: " de 3").
 * @param {string} [options.className]
 * @param {boolean} [options.fill] Enche o meio sol por dentro, de baixo para cima (usado na água).
 * @param {boolean} [options.disc] Disco inteiro atrás do arco (o sol cheio do protótipo de Finanças).
 * @param {number} [options.stroke] Largura do arco em unidades (padrão: a do tamanho).
 */
export function halfSun({
  value,
  total,
  label,
  color = 'var(--p)',
  size = 'lg',
  big = '',
  small = '',
  unit = '',
  className = '',
  fill = false,
  disc = false,
  stroke: strokeOverride,
}) {
  const stroke = strokeOverride || (SIZES[size] || SIZES.lg).stroke;
  const cx = 110;
  const cy = 112;
  const r = 110 - stroke / 2 - 4;
  const progress = halfSunProgress(value, total);
  const percent = round(progress * 100);
  const { x, y } = halfSunPoint(progress, { cx, cy, r });
  const arc = `M${round(cx - r)} ${cy} A${round(r)} ${round(r)} 0 0 1 ${round(cx + r)} ${cy}`;
  const classes = ['half-sun', `half-sun--${SIZES[size] ? size : 'lg'}`, progress >= 1 ? 'is-complete' : '', className]
    .filter(Boolean)
    .join(' ');
  return h`<figure class="${classes}" role="img" aria-label="${label}" style="--half-sun-color:${color}">
    <svg class="half-sun-art" viewBox="0 0 220 130" aria-hidden="true" focusable="false">
      ${disc ? raw(discArt(arc)) : ''}
      ${fill ? raw(fillArt(arc, cx, cy, r, progress)) : ''}
      <path class="half-sun-track" d="${arc}" pathLength="100" stroke-width="${stroke}"/>
      ${percent > 0 ? raw(`<path class="half-sun-fill" d="${arc}" pathLength="100" stroke-width="${stroke}" stroke-dasharray="${percent} 100"/>`) : ''}
      <circle class="half-sun-halo" cx="${round(x)}" cy="${round(y)}" r="${stroke / 2 + 5}"/>
      <circle class="half-sun-dot" cx="${round(x)}" cy="${round(y)}" r="${stroke / 2 + 1}"/>
      <path class="half-sun-horizon" d="M2 ${cy + 10}H218"/>
    </svg>
    ${big || small ? h`<figcaption class="half-sun-center" aria-hidden="true">${big ? h`<b>${big}${unit ? h`<small>${unit}</small>` : ''}</b>` : ''}${small ? h`<span>${small}</span>` : ''}</figcaption>` : ''}
  </figure>`;
}

// Disco inteiro do meio sol: gradiente do protótipo de Finanças (o sol cheio atrás do arco);
// o progresso continua sendo só o arco colorido sobre o trilho claro.
let discCount = 0;
function discArt(arc) {
  discCount += 1;
  const id = `half-sun-disc-${discCount}`;
  return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2c9a8"/><stop offset="1" stop-color="#bd9773"/></linearGradient></defs><path class="half-sun-disc" d="${arc} Z" fill="url(#${id})"/>`;
}

// Água subindo dentro do meio sol: fundo bem claro e a parte cheia um pouco mais forte.
function fillArt(arc, cx, cy, r, progress) {
  fillCount += 1;
  const id = `half-sun-fill-${fillCount}`;
  const top = round(cy - r * progress);
  return `<clipPath id="${id}"><rect x="0" y="${top}" width="220" height="${round(cy - top)}"/></clipPath><path class="half-sun-water" d="${arc} Z"/>${
    progress > 0 ? `<path class="half-sun-water is-full" d="${arc} Z" clip-path="url(#${id})"/>` : ''
  }`;
}
