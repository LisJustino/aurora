// O design system: contraste em cada tema, cor e canto só nas variáveis e nenhuma peça sem exemplo.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { compile } from 'sass';

const root = resolve(import.meta.dirname, '..');
const styles = join(root, 'src/css/design-system');
const read = (path) => readFileSync(join(root, path), 'utf8');
const { css } = compile(join(root, 'src/css/app.scss'), {
  loadPaths: [join(root, 'node_modules')],
  quietDeps: true,
  silenceDeprecations: ['import', 'global-builtin', 'color-functions', 'if-function'],
});

/** Variáveis declaradas em um seletor, na primeira vez em que ele aparece. */
function variablesOf(selector) {
  const block = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(
    ([, name, body]) => name.trim() === selector && body.includes('--muted:'),
  );
  assert.ok(block, `sem cores em ${selector}`);
  return Object.fromEntries([...block[2].matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value]));
}

const light = variablesOf(':root');
const dark = { ...light, ...variablesOf('[data-bs-theme=dark]') };
const THEMES = {
  claro: light,
  escuro: dark,
  'claro com mais contraste': { ...light, ...variablesOf(':root[data-contrast=high]') },
  'escuro com mais contraste': { ...dark, ...variablesOf('[data-bs-theme=dark][data-contrast=high]') },
};

function luminance(hex) {
  const full = hex.length === 4 ? hex.replace(/[^#]/g, '$&$&') : hex;
  const [red, green, blue] = [1, 3, 5]
    .map((start) => parseInt(full.slice(start, start + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first, second) {
  const [bright, deep] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (bright + 0.05) / (deep + 0.05);
}

const colorOf = (theme, name) => {
  const alias = theme[name].match(/^var\(--([\w-]+)\)$/);
  return alias ? colorOf(theme, alias[1]) : theme[name];
};

const TEXT = [
  ['ink', ['bg', 'tint', 'tint-strong', 'thumb']],
  ['muted', ['bg', 'tint', 'tint-strong', 'track']],
  ['on-brand', ['brand', 'brand-strong']],
  ['on-accent', ['accent', 'accent-strong']],
  ['bad', ['bg', 'tint-strong']],
  ['holiday', ['bg', 'holiday-tint']],
  ['on-bad', ['bad-fill']],
  ['bg', ['ink']],
  ['card-ink', ['card', 'card-sun-5', 'card-sun-4', 'card-sun-3', 'card-sun-2']],
  ['card-muted', ['card', 'card-sun-5', 'card-sun-4', 'card-sun-3']],
];
const OUTLINES = ['ring', 'brand'];

for (const [name, theme] of Object.entries(THEMES)) {
  const least = name.includes('mais contraste') ? 7 : 4.5;
  test(`contraste no ${name}`, () => {
    for (const [text, backgrounds] of TEXT)
      for (const background of backgrounds) {
        const goal = background.startsWith('card') ? 4.5 : least;
        const ratio = contrast(colorOf(theme, text), colorOf(theme, background));
        assert.ok(ratio >= goal, `${text} em ${background}: ${ratio.toFixed(2)}, precisa de ${goal}`);
      }
    for (const outline of OUTLINES) {
      const ratio = contrast(colorOf(theme, outline), theme.bg);
      assert.ok(ratio >= 3, `contorno ${outline}: ${ratio.toFixed(2)}, precisa de 3`);
    }
  });
}

const partials = readdirSync(styles).filter((file) => file !== '_tokens.scss');

test('cor e canto só entram pelas variáveis', () => {
  for (const file of partials) {
    const source = readFileSync(join(styles, file), 'utf8');
    const loose = [
      ...(source.match(/#[\da-f]{3,8}\b(?!\{)|rgba?\([^)]*\)/gi) ?? []),
      ...(source.match(/border-radius: [^;]*\d+(px|rem)[^;]*;/g) ?? []),
    ];
    assert.deepEqual(loose, [], file);
  }
});

test('toda cor e todo canto têm explicação na página', () => {
  const explained = read('src/js/design-system/foundations.js');
  const names = Object.keys(light).filter((name) => /^#|^var/.test(light[name]) || name.startsWith('radius-'));
  const missing = names.filter((name) => !explained.includes(`'${name}'`) && !/^card-sun-\d$/.test(name));
  assert.deepEqual(missing, []);
});

test('toda peça tem exemplo na página ou uso no app', () => {
  const sources = ['src/js/design-system/examples.js', 'src/js/design-system/page.js'];
  for (const folder of ['src/js/app', 'src/js/app/screens', 'src/js/app/sheets', 'src/js/ui'])
    sources.push(
      ...readdirSync(join(root, folder))
        .filter((file) => file.endsWith('.js'))
        .map((file) => `${folder}/${file}`),
    );
  const used = sources.map(read).join('\n');
  const classes = new Set(
    partials.flatMap((file) =>
      [
        ...readFileSync(join(styles, file), 'utf8')
          .replace(/\/\/.*$/gm, '')
          .matchAll(/\.([a-z][\w-]*)(?=[\s,.:{)>+[])/g),
      ].map(([, name]) => name),
    ),
  );
  // Os exemplos montam o nome do botão com o tipo: btn-${'danger'}.
  const isUsed = (name) =>
    new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(used) || used.includes(`'${name.replace('btn-', '')}'`);
  const unused = [...classes].filter((name) => !isUsed(name));
  assert.deepEqual(unused, []);
});
