import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import '@fontsource-variable/funnel-display/wght.css';
import '@fontsource-variable/funnel-sans/wght.css';
import '../../css/app.scss';
import '../../css/design-system-page.scss';
import { chip, segmented } from '../ui/controls.js';
import { iconSheet } from '../ui/icons.js';
import { logo } from '../ui/sun.js';
import { $, $$, h } from '../utils/dom.js';
import { groups } from './examples.js';
import { colors, letters, radii, spaces } from './foundations.js';

const root = document.documentElement;
const setAttribute = (name, value) => (on) => (on ? root.setAttribute(name, value) : root.removeAttribute(name));
const MODES = {
  contrast: { title: 'Mais contraste', apply: setAttribute('data-contrast', 'high') },
  text: {
    title: 'Texto grande',
    apply(on) {
      root.style.setProperty('--text-scale', on ? '1.5' : '1');
      setAttribute('data-text', 'large')(on);
    },
  },
  font: { title: 'Letra mais legível', apply: setAttribute('data-font', 'legible') },
  spacing: { title: 'Mais espaço', apply: setAttribute('data-spacing', 'wide') },
  links: { title: 'Links sublinhados', apply: setAttribute('data-links', 'underline') },
  motion: { title: 'Menos movimento', apply: setAttribute('data-motion', 'reduce') },
};
const themes = [
  { title: 'Claro', selected: root.dataset.bsTheme !== 'dark', data: { theme: 'light' } },
  { title: 'Escuro', selected: root.dataset.bsTheme === 'dark', data: { theme: 'dark' } },
];

const section = (id, title, content) =>
  h`<section class="guide-section" id="${id}"><h2>${title}</h2>${content}</section>`;

const palette = colors.map(
  ({ title, tokens }) =>
    h`<h3>${title}</h3><ul class="guide-colors">${tokens.map(
      ({ name, use }) =>
        h`<li><i style="background:var(--${name})"></i><div><b>${name}</b><code data-token="${name}"></code><small>${use}</small></div></li>`,
    )}</ul>`,
);

const lettering = h`<ul class="guide-letters">${letters.map(
  ({ title, sample, target, use }) =>
    h`<li data-letter="${target}">${sample}<div><b>${title}</b><code></code><small>${use}</small></div></li>`,
)}</ul>`;

const measures = h`<ul class="guide-measures">${radii.map(
  ({ name, use }) =>
    h`<li><i style="border-radius:var(--${name})"></i><div><b>${name}</b><code data-token="${name}"></code><small>${use}</small></div></li>`,
)}${spaces.map(
  ({ value, use }) =>
    h`<li><i class="is-space" style="width:${value}px"></i><div><b>${value} px</b><small>${use}</small></div></li>`,
)}</ul>`;

const piece = ({ id, title, use, frame = 'plain', html }) =>
  h`<article class="guide-piece" id="${id}"><h3>${title}</h3><p>${use}</p><div class="demo demo-${frame}">${html}</div></article>`;

const sectionId = (index) => `parte-${index + 1}`;
const index = [
  ['cores', 'Cores'],
  ['letras', 'Letras'],
  ['medidas', 'Medidas'],
  ...groups.map((group, position) => [sectionId(position), group.title]),
];

document.body.innerHTML = h`${iconSheet()}<div class="guide">
  <header class="guide-side"><span class="word">${logo()}</span><h1>Design system</h1>
    <div class="guide-controls">${segmented('Tema', themes)}
      <div class="chips" role="group" aria-label="Leitura">${Object.entries(MODES).map(([mode, { title }]) => chip({ title, data: { mode } }))}</div></div>
    <nav aria-label="Partes">${index.map(([id, title]) => h`<a href="#${id}">${title}</a>`)}</nav></header>
  <main>${section('cores', 'Cores', palette)}${section('letras', 'Letras', lettering)}${section('medidas', 'Medidas', measures)}
    ${groups.map((group, position) => section(sectionId(position), group.title, group.pieces.map(piece)))}</main></div>`.s;

function readValues() {
  const styles = getComputedStyle(root);
  $$('[data-token]').forEach((code) => {
    code.textContent = styles.getPropertyValue(`--${code.dataset.token}`).trim();
  });
  $$('[data-letter]').forEach((item) => {
    const { fontFamily, fontSize, fontWeight } = getComputedStyle(item.querySelector(item.dataset.letter));
    $('code', item).textContent =
      `${fontFamily.split(',')[0].replace(/"| Variable/g, '')}, ${Math.round(parseFloat(fontSize) * 10) / 10} px, ${fontWeight}`;
  });
}

// Nos exemplos, escolher e marcar funcionam. Nada é guardado.
document.addEventListener('click', (event) => {
  const target = event.target.closest('button, a');
  if (!target) return;
  if (target.matches('.demo a')) event.preventDefault();
  if (target.getAttribute('role') === 'checkbox')
    target.setAttribute('aria-checked', String(target.getAttribute('aria-checked') !== 'true'));
  if (!target.hasAttribute('aria-pressed')) return;

  const oneOf = target.closest('.segmented, .mood-picker, .calendar, .column-chart');
  const pressed = Boolean(oneOf) || target.getAttribute('aria-pressed') !== 'true';
  if (oneOf) $$('[aria-pressed]', oneOf).forEach((other) => other.setAttribute('aria-pressed', 'false'));
  target.setAttribute('aria-pressed', String(pressed));

  const { theme, mode } = target.dataset;
  if (theme) root.dataset.bsTheme = theme;
  if (mode) MODES[mode].apply(pressed);
  if (theme || mode) readValues();
});

document.fonts.ready.then(readValues);
