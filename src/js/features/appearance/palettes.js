/* Paletas de cor e cálculo de contraste do tema. Funções puras, sem acesso a estado ou DOM. */
// As cinco cores de destaque da marca. A chave 'rose' é o padrão salvo nas contas (banco e migrações) e guarda o Cacau.
// Cada entrada: [nome, cor clara, cor escura com contraste mínimo 4,5 contra branco].
export const PALETTES = {
  rose: ['Cacau', '#c9776d', '#7e4c38'],
  blush: ['Rosé', '#c4697f', '#a0485e'],
  sage: ['Sálvia', '#7f9a66', '#5e7a45'],
  ocean: ['Oceano', '#5f8fa8', '#3f6e86'],
  plum: ['Ameixa', '#8f72ab', '#6d4f8a'],
};
// Paletas antigas (e a cor personalizada) passam para a cor da marca mais próxima.
const LEGACY_PALETTES = Object.freeze({
  coral: 'blush',
  crimson: 'blush',
  lavender: 'plum',
  indigo: 'plum',
  sky: 'ocean',
  teal: 'ocean',
  mint: 'sage',
  amber: 'rose',
  earth: 'rose',
  graphite: 'rose',
  custom: 'rose',
});
export function normalizePaletteId(value) {
  if (Object.hasOwn(PALETTES, value)) return value;
  return LEGACY_PALETTES[value] || 'rose';
}
// Tamanho do texto: 1 é o tamanho escolhido no celular ou no navegador; o ajuste vai de 85% a 140%.
export const TEXT_SCALE_MIN = 0.85;
export const TEXT_SCALE_MAX = 1.4;
const LEGACY_FONT_SCALE = Object.freeze({ s: 0.9, m: 1, l: 1.15 });
export function normalizeTextScale(value, legacyFont) {
  const number = Number(value);
  if (Number.isFinite(number) && value !== null && value !== '') {
    return Math.round(Math.min(TEXT_SCALE_MAX, Math.max(TEXT_SCALE_MIN, number)) * 100) / 100;
  }
  return LEGACY_FONT_SCALE[legacyFont] || 1;
}
export const LOOK_DEFAULT = {
  mode: 'light',
  textScale: 1,
  contrast: false,
  reduceMotion: false,
  weekStart: 1,
  voice: 'calmo',
  start: 'inicio',
};
export const hexOk = (v) => /^#[0-9a-f]{6}$/i.test(String(v));
export function lum(hex) {
  const c = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function darkenFor(hex) {
  let c = hex;
  for (let i = 0; i < 40 && 1.05 / (lum(c) + 0.05) < 5; i++) {
    const n = [1, 3, 5].map((j) =>
      Math.round(parseInt(c.slice(j, j + 2), 16) * 0.93)
        .toString(16)
        .padStart(2, '0'),
    );
    c = '#' + n.join('');
  }
  return c;
}
export function paletteColors(t) {
  const x = PALETTES[normalizePaletteId(t)];
  return [x[1], x[2]];
}
