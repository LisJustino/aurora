// Alvos de toque: no celular, todo botão compacto precisa de uma área de pelo menos 44 px (pedido da Apple).
// Confere no CSS, sem abrir o navegador, que os botões abaixo de 44 px ganham a área invisível de touch.css.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const touch = readFileSync('src/css/design-system/touch.css', 'utf8');
const start = touch.indexOf('/* ---- Área de toque de 44 px no celular ----');
assert.ok(start >= 0, 'touch.css precisa do bloco da área de toque de 44 px');
const block = touch.slice(start);
assert.match(block, /inset:\s*min\(0px, calc\(\(100% - var\(--target-size\)\) \/ 2\)\)/);

// Botões e links com altura escrita abaixo de 44 px no CSS. Cada um precisa estar no bloco.
const compact = [
  '.capture-chip',
  'a.footer-link',
  '.toast button',
  '.screen-head .btn',
  '.home-notice-actions .btn',
  '.home-notice-close',
  '.screen-pill',
  '.main .tabs > .tab',
  '.shared-item-check',
  ".main[data-route='financas'] .mnav .ibtn",
  '.list-folder-chip',
  '.list-menu-folder-chip',
  '.list-create-close',
  '.list-swatch',
  '.list-item-menu .task-menu-trigger',
  '.topbar .header-actions .iconbtn',
  '.topbar .nav .profile-menu-trigger',
];
const [positioned, rest = ''] = block.split('position: relative;');
const expanded = rest.split(')::after {')[0];
const missing = compact.filter((selector) => !positioned.includes(selector) || !expanded.includes(selector));
assert.deepEqual(missing, [], `sem área de toque de 44 px: ${missing.join(', ')}`);

// Nenhum desses pode ter ::after próprio em outro arquivo, senão a área de toque apaga o desenho.
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (name.endsWith('.css') && !path.endsWith('touch.css')) files.push(path);
  }
};
walk('src/css');
const classes = ['capture-chip', 'footer-link', 'home-notice-close', 'screen-pill', 'shared-item-check', 'list-folder-chip', 'list-menu-folder-chip', 'list-create-close', 'list-swatch', 'task-menu-trigger', 'profile-menu-trigger', 'header-account-trigger'];
const clashes = [];
for (const file of files) {
  const css = readFileSync(file, 'utf8');
  for (const name of classes) {
    if (new RegExp(`\\.${name}(?![\\w-])[^,{]*::?after`).test(css)) clashes.push(`${file}: .${name}`);
  }
}
assert.deepEqual(clashes, [], `::after em conflito com a área de toque: ${clashes.join(', ')}`);
