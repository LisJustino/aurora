// Gera os arquivos da marca (icons/ e public/) a partir do desenho do sol em src/js/ui/sun.js.
// Uso: npm run brand:generate. Sem o Chromium do Playwright, use CHROME_PATH.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { bandPath } from '../src/js/ui/sun.js';

const file = (path) => new URL(`../${path}`, import.meta.url);

const ON_LIGHT = ['#452b1b', '#94694c', '#cfb49d'];
const ON_DARK = ['#fbeadd', '#cda78d', '#825e48'];
const INK_LIGHT = '#2a1910';
const INK_DARK = '#f7eee6';
const MUTED = '#766357';
// Do miolo para fora, como o sol grande da tela de entrar.
const RISING = ['#452b1b', '#5d3c27', '#774f36', '#94694c', '#b38c6f', '#cfb49d', '#e5d6c9', '#f5eee8'];
const ICON = { back: '#452b1b', bands: ['#f3e4d7', '#b38c6f', '#74503a'] };
// O app anterior ainda deixa escolher a cor do ícone em Ajustes.
const OTHER_ICONS = {
  cacau: ICON,
  caramelo: { back: '#a5795a', bands: ['#fff6ee', '#e9d2be', '#c7a284'] },
  creme: { back: '#f6ece3', bands: ['#452b1b', '#94694c', '#cfb49d'] },
  latte: { back: '#d9c1ac', bands: ['#452b1b', '#7d563d', '#b08b6f'] },
};
// “aurora” em Funnel Display 700, já em curvas: página solta não carrega a fonte.
const WORD =
  'M80.68 30.37Q77.13 30.37 75.13 28.66Q73.13 26.95 73.13 24.12Q73.13 21.17 75.2 19.57Q77.27 17.96 81.13 17.96H86.87V17.19Q86.87 13.97 82.99 13.97Q79.65 13.97 78.93 16.31H73.44Q74.09 13.01 76.53 11.31Q78.97 9.6 82.99 9.6Q87.45 9.6 89.81 11.6Q92.16 13.61 92.16 17.43V24.53H94.76V30H89.16V26.73H87.76Q86.73 28.48 85 29.42Q83.27 30.37 80.68 30.37ZM81.51 26.17Q83.06 26.17 84.27 25.61Q85.48 25.05 86.17 24.08Q86.87 23.12 86.87 21.94V21.64H81.39Q78.41 21.64 78.41 23.85Q78.41 24.95 79.24 25.56Q80.06 26.17 81.51 26.17ZM104.55 30.37Q100.36 30.37 98.13 28.17Q95.91 25.97 95.91 22.18V10H101.44V21.09Q101.44 23.28 102.55 24.36Q103.67 25.45 105.89 25.45Q108.21 25.45 109.45 24.27Q110.69 23.1 110.69 20.93V10H116.23V24.53H118.96V30H113.36V26.73H111.96Q110.77 28.5 109.04 29.43Q107.32 30.37 104.55 30.37ZM121.33 30V15.47H118.6V10H124.2V13.93H125.6Q126.39 11.85 128.12 10.8Q129.86 9.76 132.05 9.76H133.73V14.56H131.8Q129.2 14.56 127.98 16.03Q126.76 17.49 126.76 19.89V30ZM143.59 30.4Q140.34 30.4 137.92 29.11Q135.5 27.83 134.16 25.49Q132.83 23.15 132.83 19.98Q132.83 16.81 134.15 14.47Q135.48 12.14 137.91 10.87Q140.35 9.6 143.62 9.6Q146.91 9.6 149.3 10.87Q151.69 12.13 153 14.47Q154.31 16.8 154.31 20Q154.31 23.17 153 25.52Q151.69 27.87 149.29 29.13Q146.88 30.4 143.59 30.4ZM143.59 25.59Q146.09 25.59 147.43 24.08Q148.77 22.57 148.77 19.98Q148.77 17.37 147.43 15.89Q146.09 14.41 143.59 14.41Q141.07 14.41 139.72 15.9Q138.36 17.38 138.36 19.97Q138.36 22.57 139.72 24.08Q141.07 25.59 143.59 25.59ZM157.53 30V15.47H154.8V10H160.4V13.93H161.8Q162.59 11.85 164.32 10.8Q166.06 9.76 168.25 9.76H169.93V14.56H168Q165.4 14.56 164.18 16.03Q162.96 17.49 162.96 19.89V30ZM176.95 30.37Q173.4 30.37 171.4 28.66Q169.4 26.95 169.4 24.12Q169.4 21.17 171.47 19.57Q173.54 17.96 177.4 17.96H183.13V17.19Q183.13 13.97 179.26 13.97Q175.91 13.97 175.2 16.31H169.71Q170.36 13.01 172.8 11.31Q175.23 9.6 179.25 9.6Q183.72 9.6 186.07 11.6Q188.43 13.61 188.43 17.43V24.53H191.03V30H185.43V26.73H184.03Q182.99 28.48 181.27 29.42Q179.54 30.37 176.95 30.37ZM177.77 26.17Q179.33 26.17 180.54 25.61Q181.75 25.05 182.44 24.08Q183.13 23.12 183.13 21.94V21.64H177.66Q174.68 21.64 174.68 23.85Q174.68 24.95 175.5 25.56Q176.33 26.17 177.77 26.17Z';

const paths = (colors) =>
  colors
    .map((color, index) => `<path d="${bandPath(index, colors.length)}" fill="${color}"/>`)
    .reverse()
    .join('');

const mark = (colors) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -30 120 120">${paths(colors)}</svg>\n`;
const logo = (colors, ink) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 31"><g transform="scale(.5)">${paths(colors)}</g><path d="${WORD}" fill="${ink}"/></svg>\n`;

// No ícone, o sol nasce da borda de baixo e ocupa o quadrado.
function appIcon({ radius = 0, scale = 1, colors = ICON } = {}) {
  const circles = colors.bands
    .map((color, index) => `<circle cx="50" cy="100" r="${[44, 68, 92][index] * scale}" fill="${color}"/>`)
    .reverse()
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><clipPath id="edge"><rect width="100" height="100" rx="${radius}"/></clipPath><g clip-path="url(#edge)"><rect width="100" height="100" fill="${colors.back}"/>${circles}</g></svg>`;
}

const PNGS = [
  { path: 'icons/favicon-32.png', size: 32, svg: mark(ON_LIGHT) },
  { path: 'icons/favicon-512.png', size: 512, svg: mark(ON_LIGHT) },
  { path: 'icons/aurora-192.png', size: 192, svg: appIcon({ radius: 22.5 }) },
  { path: 'icons/aurora-512.png', size: 512, svg: appIcon({ radius: 22.5 }) },
  // iOS e Android recortam o formato sozinhos: fundo inteiro, sem transparência.
  { path: 'icons/apple-touch-icon.png', size: 180, svg: appIcon() },
  { path: 'icons/aurora-maskable-512.png', size: 512, svg: appIcon({ scale: 0.84 }) },
  ...Object.entries(OTHER_ICONS).map(([name, colors]) => ({
    path: `scripts/previous-app/icons/apple-touch-icon-${name}.png`,
    size: 180,
    svg: appIcon({ colors }),
  })),
];
const ICO_SIZES = [16, 32, 48];

async function fontFace(family) {
  const id = family.toLowerCase().replace(' ', '-');
  const path = `node_modules/@fontsource-variable/${id}/files/${id}-latin-wght-normal.woff2`;
  const data = (await readFile(file(path))).toString('base64');
  return `@font-face{font-family:'${family}';font-weight:300 800;src:url(data:font/woff2;base64,${data})}`;
}

/** O que aparece quando o link do site é compartilhado. */
const socialImage = async () => `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><style>
  ${await fontFace('Funnel Display')}${await fontFace('Funnel Sans')}
  body{position:relative;width:1200px;height:630px;margin:0;overflow:hidden;background:#fff;color:${INK_LIGHT}}
  .logo{position:absolute;top:76px;left:80px;width:290px}
  h1{position:absolute;top:232px;left:76px;margin:0;font:650 92px/1.02 'Funnel Display';letter-spacing:-.045em}
  p{position:absolute;top:458px;left:80px;width:520px;margin:0;color:${MUTED};font:500 33px/1.35 'Funnel Sans';text-wrap:balance}
  .sun{position:absolute;right:-260px;bottom:0;width:860px}
  </style><svg class="sun" viewBox="0 0 120 60">${paths(RISING)}</svg>${logo(ON_LIGHT, INK_LIGHT).replace('<svg', '<svg class="logo"')}
  <h1>Resolva o dia<br>numa tela só.</h1><p>Tarefas, hábitos, finanças e ciclo juntos.</p></html>`;

for (const folder of ['public/icons', 'public/og', 'scripts/previous-app/icons'])
  await mkdir(file(folder), { recursive: true });
for (const path of ['favicon.svg', 'icons/favicon.svg', 'public/icons/favicon.svg'])
  await writeFile(file(path), mark(ON_LIGHT));
for (const path of ['icons/favicon-dark.svg', 'public/icons/favicon-dark.svg'])
  await writeFile(file(path), mark(ON_DARK));
await writeFile(file('public/icons/logo.svg'), logo(ON_LIGHT, INK_LIGHT));
await writeFile(file('public/icons/logo-dark.svg'), logo(ON_DARK, INK_DARK));

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage();
  const render = async ({ size, svg }) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg}`);
    return page.screenshot({ omitBackground: true });
  };

  for (const { path, size, svg } of PNGS) await writeFile(file(path), await render({ size, svg }));

  await page.setViewportSize({ width: 1200, height: 630 });
  await page.setContent(await socialImage());
  await page.evaluate(() => document.fonts.ready);
  await writeFile(file('public/og/aurora-1200x630.png'), await page.screenshot());

  // ICO com imagens PNG dentro (aceito por todos os navegadores atuais).
  const images = [];
  for (const size of ICO_SIZES) images.push({ size, data: await render({ size, svg: mark(ON_LIGHT) }) });
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, index) => {
    const entry = 6 + 16 * index;
    header.writeUInt8(size, entry);
    header.writeUInt8(size, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  const ico = Buffer.concat([header, ...images.map(({ data }) => data)]);
  await writeFile(file('icons/favicon.ico'), ico);
  await writeFile(file('public/favicon.ico'), ico);
} finally {
  await browser.close();
}
