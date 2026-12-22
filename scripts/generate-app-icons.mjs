// Gera os ícones e as telas de abertura dos apps de Android e iPhone a partir de src/js/utils/brand-mark.js.
// Cada imagem mantém o tamanho do arquivo que substitui.
import { chromium } from 'playwright';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { brandArcSvg, brandMarkSvg, BRAND_ARC_LIGHT, BRAND_ICON_COLORS } from '../src/js/utils/brand-mark.js';

const root = new URL('../', import.meta.url);
const ANDROID = 'android/app/src/main/res/';
const IOS = 'ios/App/App/Assets.xcassets/';
const PAPER = '#fbf8f6';

// Largura e altura ficam no cabeçalho do PNG.
const sizeOf = async (path) => {
  const data = await readFile(new URL(path, root));
  return [data.readUInt32BE(16), data.readUInt32BE(20)];
};
const pngs = async (folder) =>
  (await readdir(new URL(folder, root), { recursive: true }))
    .map((name) => folder + name.replaceAll('\\', '/'))
    .filter((name) => name.endsWith('.png'));

function artFor(path, width, height) {
  if (/\/splash/.test(path)) {
    // A arte ocupa o meio: as bordas são cortadas em telas mais estreitas.
    const size = Math.round(Math.min(width, height) * (path.startsWith(IOS) ? 0.14 : 0.3));
    return { background: PAPER, svg: brandArcSvg({ size, ...BRAND_ARC_LIGHT }) };
  }
  if (path.startsWith(IOS))
    return { background: 'none', svg: brandMarkSvg({ size: width, shape: 'square', colors: BRAND_ICON_COLORS.creme }) };
  // O Android recorta a camada da frente em círculo ou quadrado: o desenho fica na área segura.
  if (/_foreground\.png$/.test(path))
    return {
      transparent: true,
      svg: brandArcSvg({ size: Math.round(width * 0.5), ...BRAND_ICON_COLORS.cacau }),
    };
  const round = /_round\.png$/.test(path);
  return {
    transparent: true,
    clip: round ? '50%' : '0',
    svg: brandMarkSvg({ size: width, shape: round ? 'square' : 'rounded' }),
  };
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const path of [...(await pngs(ANDROID)), ...(await pngs(IOS))]) {
    const [width, height] = await sizeOf(path);
    const art = artFor(path, width, height);
    await page.setViewportSize({ width, height });
    await page.setContent(
      `<!doctype html><style>html,body{margin:0;height:100%;background:${art.transparent ? 'transparent' : art.background}}
      body{display:grid;place-items:center;overflow:hidden}svg{display:block;border-radius:${art.clip || '0'}}</style>${art.svg}`,
    );
    // A App Store recusa ícone com transparência: só os do Android a mantêm.
    await writeFile(new URL(path, root), await page.screenshot({ omitBackground: Boolean(art.transparent) }));
    console.log(`${path} ${width}x${height}`);
  }
} finally {
  await browser.close();
}
