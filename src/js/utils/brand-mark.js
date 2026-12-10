// Marca Aurora "Amanhecer": meio sol sobre o horizonte, centralizado no quadrado.
// Fonte única do desenho: o ícone da barra do app e os arquivos de icons/ saem daqui
// (scripts/generate-brand-icons.mjs).

export const BRAND_COLORS = Object.freeze({
  cacau: '#7E4C38',
  po: '#F4E1D8',
});

// Desenho em grade 64×64, com o conjunto (sol + duas linhas) centrado em y = 32.
const MARK_SHAPES = `<path d="M19 34A13 13 0 0 1 45 34Z" fill="${BRAND_COLORS.po}"/><path d="M11 34H53M22 41.5H42"
  fill="none" stroke="${BRAND_COLORS.po}" stroke-width="4" stroke-linecap="round"/>`;

/**
 * SVG da marca.
 * @param {object} [options]
 * @param {number} [options.size] largura e altura em px; sem valor, o SVG não fixa tamanho.
 * @param {'rounded'|'square'} [options.shape] cantos arredondados ou fundo inteiro (iOS e Android recortam sozinhos).
 * @param {number} [options.scale] escala do desenho dentro do fundo (ícone "maskable" usa menos que 1).
 */
export function brandMarkSvg({ size, shape = 'rounded', scale = 1 } = {}) {
  const dims = size ? ` width="${size}" height="${size}"` : '';
  const radius = shape === 'rounded' ? ' rx="14.5"' : '';
  const offset = 32 - 32 * scale;
  const shapes =
    scale === 1 ? MARK_SHAPES : `<g transform="translate(${offset} ${offset}) scale(${scale})">${MARK_SHAPES}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"${dims} aria-hidden="true"><rect width="64" height="64"${radius} fill="${BRAND_COLORS.cacau}"/>${shapes}</svg>`;
}
