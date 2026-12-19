// Confere o contraste (WCAG AA, 4.5:1 para texto) dos pares de tokens em cada paleta, tema e modo de alto contraste.
// Rode em http://localhost:8765/tests/contrast-check.html — usa o CSS real, sem dependências.
import { PALETTES } from '../src/js/features/appearance/palettes.js';

const probe = document.getElementById('probe');
probe.classList.add('main');
probe.dataset.route = 'contrast-check';
probe.style.display = 'none';
const root = document.documentElement;
const transitionOverride = document.createElement('style');
transitionOverride.textContent = '*, *::before, *::after { transition: none !important; }';
document.head.append(transitionOverride);
// O navegador pode devolver color(srgb …) para color-mix; o canvas normaliza tudo para RGBA de 8 bits.
const canvas = document.createElement('canvas');
canvas.width = canvas.height = 1;
const context = canvas.getContext('2d', { willReadFrequently: true });
const colorToRgb = (value) => {
  context.clearRect(0, 0, 1, 1);
  context.fillStyle = '#000';
  context.fillStyle = value;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
  return { r, g, b, a: a / 255 };
};
const toRgb = (token) => {
  probe.style.color = `var(${token})`;
  return colorToRgb(getComputedStyle(probe).color);
};
const lum = ({ r, g, b }) => {
  const [x, y, z] = [r, g, b].map((v) => { const c = v / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
  return .2126 * x + .7152 * y + .0722 * z;
};
// Cores com transparência são compostas sobre o fundo antes de medir.
const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
const ratio = (fg, bg) => { const f = over(fg, bg), a = lum(f), b = lum(bg); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
const effectiveBackground = (element, fallback) => {
  const layers = [];
  for (let current = element; current && current !== fixture; current = current.parentElement) {
    const background = colorToRgb(getComputedStyle(current).backgroundColor);
    if (background.a > 0) layers.unshift(background);
  }
  return layers.reduce((surface, layer) => over(layer, surface), fallback);
};

// [texto, fundo, mínimo, descrição]
const PAIRS = [
  ['--ink', '--bg', 4.5, 'texto sobre o fundo'],
  ['--ink', '--surface', 4.5, 'texto sobre cartões'],
  ['--muted', '--surface', 4.5, 'texto secundário sobre cartões'],
  ['--ink', '--surface-strong', 4.5, 'texto sobre superfícies principais'],
  ['--muted', '--surface-strong', 4.5, 'texto secundário sobre superfícies principais'],
  ['--accent', '--surface-strong', 4.5, 'destaque sobre superfícies principais'],
  ['--muted', '--bg', 4.5, 'texto secundário sobre o fundo'],
  ['--ink', '--hero', 4.5, 'texto sobre destaque neutro'],
  ['--muted', '--hero', 4.5, 'texto secundário sobre destaque neutro'],
  ['--on-hero-home', '--hero-home', 4.5, 'texto sobre saudação'],
  ['--muted', '--hero-home', 4.5, 'texto secundário sobre saudação'],
  ['--accent', '--hero-home', 4.5, 'destaque sobre saudação'],
  ['--ink', '--brand-surface', 4.5, 'texto sobre saudação colorida'],
  ['--muted', '--brand-surface', 4.5, 'texto secundário sobre saudação colorida'],
  ['--accent', '--brand-surface', 4.5, 'destaque sobre saudação colorida'],
  ['--ink', '--brand-surface-strong', 4.5, 'texto sobre chamada pública'],
  ['--muted', '--brand-surface-strong', 4.5, 'texto secundário sobre chamada pública'],
  ['--accent', '--surface', 4.5, 'destaque sobre cabeçalhos e cartões'],
  ['--ok', '--ok-soft', 4.5, 'selo de sucesso'],
  ['--warn', '--warn-soft', 4.5, 'selo de aviso'],
  ['--bad', '--bad-soft', 4.5, 'selo de erro'],
  ['--on-btn', '--btn', 4.5, 'texto do botão primário'],
  ['--focus', '--surface', 3, 'anel de foco sobre cartões'],
  ['--focus', '--bg', 3, 'anel de foco sobre o fundo'],
];

const results = [];
const failures = [];
const modes = [['light', 'normal'], ['dark', 'normal'], ['light', 'high'], ['dark', 'high']];
const areaRoutes = ['planejar', 'habitos', 'agua', 'financas', 'ciclo'];
const areaBackgrounds = [
  ['--surface', 4.5, 'texto e chip'],
  ['--surface-soft', 3, 'anel de progresso'],
  ['--area-track', 3, 'trilha de progresso'],
  ['--surface', 3, 'ícone e borda'],
];
const fixture = document.createElement('div');
fixture.style.cssText = 'position:fixed;top:0;left:-10000px;width:800px;visibility:hidden;pointer-events:none;';
fixture.innerHTML = '<header class="topbar"><nav class="nav"><a class="nav-item" aria-current="page"><span class="ni"></span></a></nav></header><main class="main"><header class="page-title"><span class="page-title-eyebrow">Área</span><h1>Título</h1></header><button class="chip" aria-pressed="true">Filtro</button><div class="bar"><span></span></div><div class="annual-plan-progress-ring"></div><div class="cycle-day-ring" style="--cycle-progress:50%"></div><section class="water-tracker"><progress></progress></section><section class="empty empty-state"><span class="eic empty-state-icon" aria-hidden="true"></span><div class="empty-copy"><h3 class="empty-state-title">Nada por aqui.</h3><p class="empty-state-description">Uma frase de apoio para esta área.</p></div><div class="empty-action"><button type="button" class="btn primary">Começar</button></div></section></main><div class="dlg-back"><section class="dlg"><button class="chip" aria-pressed="true">Filtro</button></section></div>';
document.body.append(fixture);
const navItem = fixture.querySelector('.nav-item');
const main = fixture.querySelector('.main');
const dialog = fixture.querySelector('.dlg-back');
let checks = 0;
const checkContrast = (foreground, background, minimum, label) => {
  const value = ratio(foreground, background);
  checks += 1;
  if (value < minimum) failures.push(`${label}: ${value.toFixed(2)} (mín. ${minimum})`);
};
for (const [paletteKey, [, p, pd]] of Object.entries(PALETTES)) {
  root.style.setProperty('--p', p);
  root.style.setProperty('--pd', pd);
  root.setAttribute('data-palette', paletteKey);
  for (const [theme, contrast] of modes) {
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-contrast', contrast);
    probe.dataset.route = 'contrast-check';
    const bg = toRgb('--bg');
    for (const [fgToken, bgToken, min, label] of PAIRS) {
      let background;
      try { background = toRgb(bgToken); } catch { continue; }
      if (background.a < 1) background = over(background, bg);
      checkContrast(toRgb(fgToken), background, min, `${paletteKey} · ${theme}/${contrast} · ${label}`);
    }
    for (const route of areaRoutes) {
      probe.dataset.route = route;
      navItem.dataset.route = route;
      main.dataset.route = route;
      dialog.dataset.route = route;
      probe.style.setProperty('--area-track', 'color-mix(in srgb, var(--area) 13%, var(--surface))');
      const areaColor = toRgb('--area');
      const emptyState = main.querySelector('.empty-state');
      const emptyTitle = emptyState.querySelector('.empty-state-title');
      const emptyDescription = emptyState.querySelector('.empty-state-description');
      const emptyIcon = emptyState.querySelector('.empty-state-icon');
      const emptyButton = emptyState.querySelector('.empty-action > .btn');
      const bg = toRgb('--bg');
      checkContrast(colorToRgb(getComputedStyle(emptyTitle).color), effectiveBackground(emptyTitle, bg),
        4.5, `${paletteKey} · ${theme}/${contrast} · ${route} · título do estado vazio`);
      checkContrast(colorToRgb(getComputedStyle(emptyDescription).color), effectiveBackground(emptyDescription, bg),
        4.5, `${paletteKey} · ${theme}/${contrast} · ${route} · apoio do estado vazio`);
      checkContrast(colorToRgb(getComputedStyle(emptyIcon).color), effectiveBackground(emptyIcon, bg),
        3, `${paletteKey} · ${theme}/${contrast} · ${route} · ícone do estado vazio`);
      checkContrast(colorToRgb(getComputedStyle(emptyButton).color), effectiveBackground(emptyButton, bg),
        4.5, `${paletteKey} · ${theme}/${contrast} · ${route} · botão do estado vazio`);
      for (const [element, property, minimum, label] of [
        [navItem, 'color', 4.5, 'menu'],
        [navItem.querySelector('.ni'), 'color', 3, 'ícone do menu'],
        [main.querySelector('.chip'), 'color', 4.5, 'chip'],
        [dialog.querySelector('.chip'), 'color', 4.5, 'chip do diálogo'],
      ]) {
        if (element) {
          checkContrast(colorToRgb(getComputedStyle(element)[property]), effectiveBackground(element, bg),
            minimum, `${paletteKey} · ${theme}/${contrast} · ${route} · ${label}`);
        }
      }
      for (const [backgroundToken, min, label] of areaBackgrounds) {
        checkContrast(areaColor, toRgb(backgroundToken), min,
          `${paletteKey} · ${theme}/${contrast} · ${route} · ${label}`);
      }
    }
  }
}
results.push({
  passed: !failures.length,
  name: `${checks} verificações de contraste WCAG AA`,
  detail: failures.length ? failures.slice(0, 12).join(' | ') : 'Todas atendem aos mínimos declarados.',
});

const list = document.getElementById('results');
results.forEach(({ passed, name, detail }) => {
  const li = document.createElement('li');
  li.textContent = `${passed ? 'OK' : 'FALHA'} — ${name}${detail ? ` — ${detail}` : ''}`;
  list.append(li);
});
document.getElementById('status').textContent = failures.length
  ? `${failures.length} verificações abaixo do mínimo`
  : `Todas as ${checks} verificações passaram`;
window.__contrastFailures = failures;
