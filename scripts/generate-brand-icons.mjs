// Gera todos os arquivos da marca a partir de src/js/utils/brand-mark.js:
// favicon.svg transparente (raiz e icons/, claro e escuro), PNGs do PWA com fundo,
// apple-touch-icon e favicon.ico transparente (icons/ e public/).
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import {
  brandArcSvg,
  brandMarkSvg,
  BRAND_ARC_DARK,
  BRAND_ARC_LIGHT,
  BRAND_ICON_COLORS,
} from "../src/js/utils/brand-mark.js";

const root = new URL("../", import.meta.url);
const file = (path) => new URL(path, root);

const PNGS = [
  { path: "icons/favicon-32.png", size: 32, arc: BRAND_ARC_LIGHT },
  { path: "icons/favicon-512.png", size: 512, arc: BRAND_ARC_LIGHT },
  { path: "icons/aurora-192.png", size: 192, shape: "rounded" },
  { path: "icons/aurora-512.png", size: 512, shape: "rounded" },
  // iOS e Android recortam o formato sozinhos: fundo inteiro, sem transparência.
  // Ícone padrão da tela de início do iPhone: a versão clara (creme).
  {
    path: "icons/apple-touch-icon.png",
    size: 180,
    shape: "square",
    colors: BRAND_ICON_COLORS.creme,
  },
  {
    path: "icons/aurora-maskable-512.png",
    size: 512,
    shape: "square",
    scale: 0.84,
  },
  // Uma versão do ícone da tela de início para cada cor que a pessoa pode escolher em Ajustes.
  ...Object.entries(BRAND_ICON_COLORS).map(([key, colors]) => ({
    path: `icons/apple-touch-icon-${key}.png`,
    size: 180,
    shape: "square",
    colors,
  })),
];
const ICO_SIZES = [16, 32, 48];

const standalone = (colors) =>
  `${brandArcSvg({ ...colors })}\n`.replace(' aria-hidden="true"', "");
await writeFile(file("favicon.svg"), standalone(BRAND_ARC_LIGHT));
await writeFile(file("icons/favicon.svg"), standalone(BRAND_ARC_LIGHT));
await writeFile(file("icons/favicon-dark.svg"), standalone(BRAND_ARC_DARK));
// O servidor de desenvolvimento serve public/: espelha os transparentes para a aba funcionar no dev.
await mkdir(file("public/icons"), { recursive: true });
await writeFile(file("public/icons/favicon.svg"), standalone(BRAND_ARC_LIGHT));
await writeFile(
  file("public/icons/favicon-dark.svg"),
  standalone(BRAND_ARC_DARK),
);

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const render = async ({ size, shape, scale, arc, colors }) => {
    await page.setViewportSize({ width: size, height: size });
    const markup = arc
      ? brandArcSvg({ size, ...arc })
      : brandMarkSvg({ size, shape, scale, ...(colors ? { colors } : {}) });
    await page.setContent(
      `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block}</style>${markup}`,
    );
    return page.screenshot({
      omitBackground: true,
      clip: { x: 0, y: 0, width: size, height: size },
    });
  };

  for (const icon of PNGS) await writeFile(file(icon.path), await render(icon));

  // ICO com imagens PNG dentro (aceito por todos os navegadores atuais).
  const images = [];
  for (const size of ICO_SIZES)
    images.push({ size, data: await render({ size, arc: BRAND_ARC_LIGHT }) });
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
  await writeFile(file("icons/favicon.ico"), ico);
  await writeFile(file("public/favicon.ico"), ico);
} finally {
  await browser.close();
}
