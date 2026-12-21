/* Paletas de cor e cálculo de contraste do tema. Funções puras, sem acesso a estado ou DOM. */
// As cores de destaque prontas, quentes e terrosas como a marca. A chave 'rose' é o padrão salvo nas contas (banco e
// migrações) e guarda o Cacau. Cada entrada: [nome, cor clara, cor escura com contraste mínimo 4,5 contra branco].
export const PALETTES = {
  rose: ['Caramelo', '#c8703a', '#a8582a'],
  blush: ['Rosé', '#c4697f', '#a0485e'],
  sage: ['Sálvia', '#7f9a66', '#5e7a45'],
  ocean: ['Oceano', '#5f8fa8', '#3f6e86'],
  plum: ['Ameixa', '#8f72ab', '#6d4f8a'],
  terracotta: ['Terracota', '#c46f4f', '#94482d'],
  honey: ['Mel', '#cf9c4a', '#7f5a1c'],
  olive: ['Oliva', '#9a9150', '#625a24'],
  wine: ['Vinho', '#a65468', '#86394c'],
  sand: ['Areia', '#c4a47c', '#735a38'],
  petrol: ['Petróleo', '#4f8a86', '#2f6763'],
};
// Cor escolhida pela pessoa: o tema guarda 'custom' e a cor fica em look.custom (junto da conta, como o resto da aparência).
export const CUSTOM_PALETTE = 'custom';
export const CUSTOM_DEFAULT = '#c8703a';
// Paletas antigas passam para a cor da marca mais próxima.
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
});
export function normalizePaletteId(value) {
  if (Object.hasOwn(PALETTES, value)) return value;
  return LEGACY_PALETTES[value] || 'rose';
}
// O tema da conta: uma cor pronta ou a personalizada (só quando há uma cor válida guardada).
export function normalizeThemeId(value, look) {
  if (value === CUSTOM_PALETTE) return hexOk(look?.custom) ? CUSTOM_PALETTE : 'rose';
  return normalizePaletteId(value);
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
  underlineLinks: false,
  weekStart: 1,
  voice: 'calmo',
  start: 'inicio',
  appIcon: 'creme',
};
// Cores do ícone da tela de início (as mesmas de BRAND_ICON_COLORS em utils/brand-mark.js).
export const APP_ICONS = [
  ['cacau', 'Cacau'],
  ['caramelo', 'Caramelo'],
  ['creme', 'Creme'],
  ['latte', 'Latte'],
];
export const appIconOk = (v) => APP_ICONS.some(([id]) => id === v);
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
// Mistura a com b (t de a), como o color-mix do CSS.
function mixHex(a, b, t) {
  return (
    '#' +
    [1, 3, 5]
      .map((i) =>
        Math.round(parseInt(a.slice(i, i + 2), 16) * t + parseInt(b.slice(i, i + 2), 16) * (1 - t))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
// No escuro o destaque é 74% da cor com branco (tokens.css) e leva texto #2b1912 por cima, sobre o fundo #221713.
// Uma cor escura demais clareia até os dois passarem de 4,5; as cores prontas já passam e ficam iguais.
export const DARK_BG = '#1a110e';
export const DARK_ON_ACCENT = '#1a120f';
export function darkAccentFor(hex) {
  let c = hex;
  for (let i = 0; i < 40; i++) {
    const accent = mixHex(c, '#ffffff', 0.74);
    if (contrast(accent, DARK_BG) >= 4.5 && contrast(accent, DARK_ON_ACCENT) >= 4.5) break;
    c = mixHex(c, '#ffffff', 0.9);
  }
  return c;
}
export const darkAccentColor = (hex) => mixHex(hex, '#ffffff', 0.74);
export function paletteColors(t, look) {
  if (t === CUSTOM_PALETTE && hexOk(look?.custom)) {
    const base = look.custom.toLowerCase();
    return [base, darkenFor(base)];
  }
  const x = PALETTES[normalizePaletteId(t)];
  return [x[1], x[2]];
}
