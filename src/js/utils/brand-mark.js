const RAY_ANGLES = [158, 124, 90, 56, 22];

// Desenho em grade 64×64: meio sol de raio 15 apoiado no horizonte (y 44), raios a 24,5 do centro.
function sunShapes({ sun, rays, line }) {
  const drops = RAY_ANGLES.map((angle) => {
    const radians = (angle * Math.PI) / 180;
    const x = (32 + 24.5 * Math.cos(radians)).toFixed(2);
    const y = (44 - 24.5 * Math.sin(radians)).toFixed(2);
    return `<ellipse cx="${x}" cy="${y}" rx="3.4" ry="5.6" transform="rotate(${90 - angle} ${x} ${y})" fill="${rays}"/>`;
  }).join('');
  return `${drops}<path d="M17 44A15 15 0 0 1 47 44Z" fill="${sun}"/><line x1="7" y1="49.5" x2="57" y2="49.5" stroke="${line}" stroke-width="5.5" stroke-linecap="round"/>`;
}

/**
 * Ícone do app: o sol sobre um fundo chapado.
 * @param {object} [options]
 * @param {number} [options.size] largura e altura em px; sem valor, o SVG não fixa tamanho.
 * @param {'rounded'|'square'} [options.shape] cantos arredondados ou fundo inteiro (iOS e Android recortam sozinhos).
 * @param {number} [options.scale] escala do desenho dentro do fundo (ícone "maskable" usa menos que 1).
 * @param {{bg:string, sun:string, rays:string, line:string}} [options.colors] cores do ícone.
 */
export function brandMarkSvg({ size, shape = 'rounded', scale = 1, colors = BRAND_ICON_COLORS.cacau } = {}) {
  const dims = size ? ` width="${size}" height="${size}"` : '';
  const radius = shape === 'rounded' ? ' rx="14.5"' : '';
  const offset = 32 - 32 * scale;
  const shapes = sunShapes(colors);
  const placed = `<g transform="translate(${offset} ${offset + 2 * scale}) scale(${scale})">${shapes}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"${dims} aria-hidden="true"><rect width="64" height="64"${radius} fill="${colors.bg}"/>${placed}</svg>`;
}

/** Cores do ícone do app. A primeira é a padrão; as outras são as que a pessoa pode escolher. */
export const BRAND_ICON_COLORS = Object.freeze({
  cacau: Object.freeze({ bg: '#2B1A13', sun: '#E08A4E', rays: '#F3CFB2', line: '#F3CFB2' }),
  caramelo: Object.freeze({ bg: '#C8703A', sun: '#FFF3E8', rays: '#FFF3E8', line: '#FFF3E8' }),
  creme: Object.freeze({ bg: '#FAF1E8', sun: '#C8703A', rays: '#F0C7A6', line: '#2B1A13' }),
  latte: Object.freeze({ bg: '#E9CDB6', sun: '#2B1A13', rays: '#A8582A', line: '#2B1A13' }),
});

/** Cores do sol sem fundo para os arquivos de ícone (favicon claro e escuro). */
export const BRAND_ARC_LIGHT = Object.freeze({ sun: '#C8703A', rays: '#F0C7A6', line: '#2B1A13' });
export const BRAND_ARC_DARK = Object.freeze({ sun: '#E08A4E', rays: '#F3CFB2', line: '#FBEFE6' });

/**
 * O sol sem fundo (topo do app, landing, telas de conta). Por padrão segue o tema:
 * sol em --brand-sun, raios em --brand-rays e horizonte na cor do texto.
 */
export function brandArcSvg({
  size,
  sun = 'var(--brand-sun)',
  rays = 'var(--brand-rays)',
  line = 'currentColor',
} = {}) {
  const dims = size ? ` width="${size}" height="${Math.round(size * 0.8)}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 8 60 48"${dims} aria-hidden="true">${sunShapes({ sun, rays, line })}</svg>`;
}
