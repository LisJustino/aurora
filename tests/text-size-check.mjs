// Etapa 0.1 do plano: nada abaixo de 12 px no app. Confere os tamanhos de fonte escritos no CSS
// (px, rem e os tokens de texto) sem abrir o navegador.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const MIN_PX = 12;
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (name.endsWith('.css')) files.push(path);
  }
};
walk('src/css');

// O menor tamanho de texto dos Ajustes é 85% do tamanho do celular: um rem solto abaixo de 12 / 0,85 px
// cairia abaixo de 12 px. Esses ficam dentro de max(12px, …).
const MIN_SCALE = 0.85;

const toPx = (value) => {
  const match = /^(\d*\.?\d+)(px|rem)$/.exec(value.trim());
  if (!match) return null;
  return match[2] === 'rem' ? Number(match[1]) * 16 : Number(match[1]);
};

const tooSmall = [];
for (const file of files) {
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((line, index) => {
      const size = /font-size:\s*([^;}\s]+)/.exec(line)?.[1];
      const px = size ? toPx(size) : null;
      if (px !== null && px < MIN_PX) tooSmall.push(`${file}:${index + 1} ${size}`);
      else if (px !== null && size.endsWith('rem') && px * MIN_SCALE < MIN_PX)
        tooSmall.push(`${file}:${index + 1} ${size} (no menor tamanho de texto)`);
    });
}
assert.deepEqual(tooSmall, [], `Texto abaixo de ${MIN_PX} px:\n${tooSmall.join('\n')}`);

const tokens = readFileSync('src/css/design-system/tokens.css', 'utf8');
assert.match(tokens, /--text-xs:\s*max\(12px, 0\.75rem\);/, 'o menor degrau da escala nunca fica abaixo de 12 px');
assert.match(tokens, /--text-meta:\s*max\(12px, 0\.8125rem\);/, 'o texto de apoio nunca fica abaixo de 12 px');
assert.match(tokens, /--text-chart-label:\s*var\(--text-xs\);/, 'rótulos dos gráficos não encolhem abaixo de 12 px');
console.log('text-size-check: ok');
