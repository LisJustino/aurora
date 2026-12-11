// Gera todos os arquivos da marca a partir de src/js/utils/brand-mark.js:
// favicon.svg (raiz e icons/), PNGs do PWA, apple-touch-icon e favicon.ico (icons/ e public/).
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { brandMarkSvg } from '../src/js/utils/brand-mark.js';

const root = new URL('../', import.meta.url);
const file = (path) => new URL(path, root);

const PNGS = [
  { path: 'icons/favicon-32.png', size: 32, shape: 'rounded' },
  { path: 'icons/favicon-512.png', size: 512, shape: 'rounded' },
  { path: 'icons/aurora-192.png', size: 192, shape: 'rounded' },
  { path: 'icons/aurora-512.png', size: 512, shape: 'rounded' },
  // iOS e Android recortam o formato sozinhos: fundo inteiro, sem transparência.
  { path: 'icons/apple-touch-icon.png', size: 180, shape: 'square' },
  {
    path: 'icons/aurora-maskable-512.png',
    size: 512,
    shape: 'square',
    scale: 0.84,
  },
];
const ICO_SIZES = [16, 32, 48];

const svg = `${brandMarkSvg()}\n`.replace(' aria-hidden="true"', '');
await writeFile(file('favicon.svg'), svg);
await writeFile(file('icons/favicon.svg'), svg);

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const render = async ({ size, shape, scale }) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block}</style>${brandMarkSvg({ size, shape, scale })}`,
    );
    return page.screenshot({
      omitBackground: true,
      clip: { x: 0, y: 0, width: size, height: size },
    });
  };

  for (const icon of PNGS) await writeFile(file(icon.path), await render(icon));

  // ICO com imagens PNG dentro (aceito por todos os navegadores atuais).
  const images = [];
  for (const size of ICO_SIZES) images.push({ size, data: await render({ size, shape: 'rounded' }) });
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, index) => {
    const entry = 6 + 16 * index;
    header.writeUInt8(size % 256, entry);
    header.writeUInt8(size % 256, entry + 1);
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
