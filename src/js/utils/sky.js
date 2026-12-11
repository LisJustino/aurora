import { say } from './voice.js';
import { branch, stroke } from './line-art.js';

// Céu da hora: o mesmo amanhecer/dia/noite da landing, usado nas telas de conta
// e no Início do app. As cores ficam em design-system/sky.css.

export function clockLabel(now = new Date()) {
  return `${now.getHours()}h${String(now.getMinutes()).padStart(2, '0')}, ${SKY_LABELS[skyForHour(now.getHours())]}`;
}

export function skyForHour(hour) {
  if (hour < 5) return 'night';
  if (hour < 8) return 'dawn';
  if (hour < 11) return 'morning';
  if (hour < 16) return 'noon';
  if (hour < 19) return 'dusk';
  return 'night';
}

export const SKY_LABELS = {
  dawn: 'amanhecendo',
  morning: 'manhã',
  noon: 'meio do dia',
  dusk: 'fim de tarde',
  night: 'noite',
};

export function greetingForHour(hour) {
  if (hour >= 5 && hour < 12) return say('Bom dia.', 'Bom dia!');
  if (hour >= 12 && hour < 18) return say('Boa tarde.', 'Boa tarde!');
  return say('Boa noite.', 'Boa noite!');
}

// Posição do sol (ou da lua) no desenho, por hora do dia.
const SKY_BODIES = {
  dawn: { x: 210, y: 196, r: 64 },
  morning: { x: 300, y: 104, r: 36 },
  noon: { x: 214, y: 64, r: 32 },
  dusk: { x: 316, y: 188, r: 52 },
  night: { x: 300, y: 70, r: 28 },
};

const STARS = [
  [48, 40],
  [96, 92],
  [150, 30],
  [196, 120],
  [252, 44],
  [360, 128],
  [384, 36],
  [120, 150],
];

export function skyArtSvg(sky, idPrefix = 'sky') {
  const body = SKY_BODIES[sky];
  const night = sky === 'night';
  const draw = 'sky-draw';
  const celestial = night
    ? `<mask id="${idPrefix}-moon-mask"><rect width="420" height="260" fill="#fff"/><circle cx="${body.x + 12}" cy="${
        body.y - 9
      }" r="${body.r}" fill="#000"/></mask><circle class="sky-orb" cx="${body.x}" cy="${body.y}" r="${
        body.r
      }" mask="url(#${idPrefix}-moon-mask)"/>${STARS.map(
        ([x, y], index) => `<circle class="sky-star" cx="${x}" cy="${y}" r="${index % 3 ? 1.4 : 2}"/>`,
      ).join('')}`
    : `<g clip-path="url(#${idPrefix}-above-horizon)"><circle class="sky-glow" cx="${body.x}" cy="${body.y}" r="${Math.round(
        body.r * 1.6,
      )}"/><circle class="sky-orb" cx="${body.x}" cy="${body.y}" r="${body.r}"/></g>`;
  return `<svg class="sky-svg" viewBox="0 0 420 260" role="presentation" focusable="false">
    <defs><clipPath id="${idPrefix}-above-horizon"><rect width="420" height="200"/></clipPath></defs>
    ${celestial}
    <g class="sky-ink sky-ink-bold">${stroke('M12 200H408', 300, draw)}${stroke(
      'M120 226H300',
      600,
      draw,
    )}${stroke('M172 250H248', 800, draw)}</g>
    <g class="sky-ink"><g transform="translate(40 200) rotate(-10)">${branch(112, 5, 1, 700, draw)}</g><g
      transform="translate(384 200) rotate(12)">${branch(92, 4, -1, 1000, draw)}</g></g>
  </svg>`;
}

// Sol nascendo das telas de entrar e de cadastro: o meio sol sobe do horizonte.
// No cadastro, --rise (0 a 1) diz quanto ele já subiu: um pouco a cada pergunta.
const SUNRISE_RAYS = [-60, -30, 0, 30, 60].map((angle) => {
  const rad = ((angle - 90) * Math.PI) / 180;
  const point = (r) => `${Math.round(210 + r * Math.cos(rad))} ${Math.round(140 + r * Math.sin(rad))}`;
  return `M${point(82)}L${point(100)}`;
});

export function sunriseArtSvg(idPrefix = 'sunrise') {
  return `<svg class="sunrise-svg" viewBox="0 0 420 176" role="presentation" focusable="false">
    <defs><clipPath id="${idPrefix}-above-horizon"><rect width="420" height="140"/></clipPath></defs>
    <g clip-path="url(#${idPrefix}-above-horizon)"><g class="sunrise-body"><g class="sunrise-lift"><circle class="sunrise-glow"
      cx="210" cy="140" r="104"/><path class="sunrise-sun" d="M146 140A64 64 0 0 1 274 140Z"/><g
      class="sunrise-rays">${SUNRISE_RAYS.map((d) => `<path d="${d}"/>`).join('')}</g></g></g></g>
    <g class="sky-ink sky-ink-bold">${stroke('M12 140H408', 200, 'sky-draw')}${stroke(
      'M130 158H290',
      500,
      'sky-draw',
    )}${stroke('M184 172H236', 700, 'sky-draw')}</g>
  </svg>`;
}
