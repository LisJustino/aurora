import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// O bloco de reserva (sem data-theme, tema escuro do sistema) tem de ser espelho do tema escuro:
// os mesmos tokens, com os mesmos valores. Só --canvas-initial existe apenas nele.
const css = readFileSync(new URL('../src/css/design-system/tokens.css', import.meta.url), 'utf8');

function tokens(text) {
  const out = new Map();
  for (const [, name, value] of text.matchAll(/(--[\w-]+):\s*((?:[^;]|\n)*?);/g)) {
    out.set(name, value.replace(/\s+/g, ' ').trim());
  }
  return out;
}

function block(start, end) {
  const from = css.indexOf(start);
  assert.ok(from >= 0, `bloco não encontrado: ${start}`);
  return css.slice(from, css.indexOf(end, from));
}

test('o bloco de reserva do tema escuro espelha o tema escuro', () => {
  const dark = tokens(block(':root[data-theme="dark"] {\n', '\n}\n'));
  const fallback = tokens(block('@media (prefers-color-scheme: dark) {\n  :root:not([data-theme]) {\n', '\n  }\n}\n'));
  fallback.delete('--canvas-initial');
  assert.ok(dark.size > 60);
  assert.deepEqual([...fallback.keys()].sort(), [...dark.keys()].sort());
  for (const [name, value] of dark) assert.equal(fallback.get(name), value, name);
});

test('sombras usam --shadow-ink: tinta quente no claro e preto no escuro', () => {
  assert.match(css, /--shadow-ink: 43 26 19;/);
  assert.match(css, /--shadow-ink: 0 0 0;/);
});
