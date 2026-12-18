import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { brandArcSvg } from "../src/js/utils/brand-mark.js";

const output = process.env.AURORA_SOCIAL_OUTPUT
  ? resolve(process.env.AURORA_SOCIAL_OUTPUT)
  : fileURLToPath(new URL("../public/og/aurora-1200x630.png", import.meta.url));
const sansFont = (
  await readFile(new URL("../src/fonts/figtree-latin.woff2", import.meta.url))
).toString("base64");
const editorialFont = (
  await readFile(
    new URL("../src/fonts/newsreader-latin.woff2", import.meta.url),
  )
).toString("base64");
const brandFont = (
  await readFile(
    new URL("../src/fonts/fraunces-wordmark.woff2", import.meta.url),
  )
).toString("base64");
const displayFont = (
  await readFile(new URL("../src/fonts/fraunces-latin.woff2", import.meta.url))
).toString("base64");
const displayItalicFont = (
  await readFile(
    new URL("../src/fonts/fraunces-latin-italic.woff2", import.meta.url),
  )
).toString("base64");
const tokens = await readFile(
  new URL("../src/css/design-system/tokens.css", import.meta.url),
  "utf8",
);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
  });
  await page.setContent(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><style>
    ${tokens}
    @font-face { font-family: "Figtree"; src: url(data:font/woff2;base64,${sansFont}) format("woff2"); font-weight: 400 700; }
    @font-face { font-family: "Fraunces Wordmark"; src: url(data:font/woff2;base64,${brandFont}) format("woff2"); font-weight: 100 900; }
    @font-face { font-family: "Newsreader"; src: url(data:font/woff2;base64,${editorialFont}) format("woff2"); font-weight: 400 700; }
    @font-face { font-family: "Fraunces"; src: url(data:font/woff2;base64,${displayFont}) format("woff2"); font-weight: 400 700; }
    @font-face { font-family: "Fraunces"; font-style: italic; src: url(data:font/woff2;base64,${displayItalicFont}) format("woff2"); font-weight: 400 700; }
    :root {
      /* Amanhecer da landing */
      --public-hero-start: #ffffff;
      --public-hero-end: #fbf1e9;
      --public-hero-ink: #2b1a13;
      --public-hero-accent: #a8582a;
      --brand-sun: #c8703a;
      --brand-rays: #f0c7a6;
      --public-hero-ink-muted: color-mix(in oklch, var(--public-hero-ink) 82%, var(--public-hero-start));
      --gradient-public-hero: linear-gradient(180deg, var(--public-hero-start), var(--public-hero-end));
    }
    * { box-sizing: border-box; }
    body { margin: 0; width: 1200px; height: 630px; font-family: var(--font); background: var(--gradient-public-hero); color: var(--public-hero-ink); }
    main { display: flex; height: 100%; align-items: center; padding: 55px 76px; gap: 68px; }
    .copy { flex: 1; min-width: 0; }
    .brand { display: flex; align-items: center; gap: 18px; margin: 0 0 38px; color: var(--public-hero-ink); font-family: var(--font); font-size: 48px; font-weight: 700; letter-spacing: -0.03em; }
    .brand svg { width: auto; height: 56px; }
    h1 { margin: 0; font-family: var(--font); font-size: 72px; font-weight: 700; line-height: 1.02; letter-spacing: -0.04em; }
    h1 em { color: var(--public-hero-accent); font-style: normal; font-weight: 700; }
    .subtitle { max-width: 560px; margin: 30px 0 0; color: var(--public-hero-ink-muted); font-size: 24px; line-height: 1.4; }
    .device { display: flex; width: 340px; height: 520px; flex: none; flex-direction: column; padding: 24px 18px 16px; border: 8px solid var(--preview-phone-frame); border-radius: 40px; background: #ffffff; box-shadow: 0 22px 42px -24px rgb(18 10 10 / 45%); color: var(--ink); }
    .app-brand { display: flex; align-items: center; gap: 8px; color: var(--ink); font-family: var(--font); font-size: 22px; font-weight: 700; letter-spacing: -0.03em; }
    .app-brand svg { width: auto; height: 24px; }
    .greeting { margin: 28px 0 18px; font-family: var(--font); font-size: 24px; font-weight: 700; letter-spacing: -0.025em; }
    .card { padding: 16px; border: 1px solid var(--border-card); border-radius: var(--r-card); background: #ffffff; box-shadow: none; }
    .card-title { font-family: var(--font); font-size: 20px; font-weight: 700; letter-spacing: -0.02em; }
    .progress { margin: 7px 0 12px; color: var(--muted); font-size: 15px; }
    .task { display: flex; align-items: center; gap: 9px; padding: 10px 0; font-size: 15px; }
    .check { display: grid; width: 22px; height: 22px; flex: none; place-items: center; border: 2px solid #c8703a; border-radius: 50%; color: #c8703a; font-weight: 700; }
    .nav { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); margin-top: auto; padding-top: 15px; border-top: 1px solid var(--line); }
    .nav span { display: grid; justify-items: center; gap: 4px; color: var(--tone, var(--muted)); font-size: 12px; font-weight: 700; white-space: nowrap; }
    .nav span svg { color: var(--tone); }
  </style><main><div class="copy"><p class="brand">${brandArcSvg({ size: 70 })}aurora</p><h1>Organize sua vida num <em>app</em> só.</h1>
    <p class="subtitle">Tarefas, hábitos, água, contas e ciclo num app só.</p></div>
    <div class="device"><div class="app-brand">${brandArcSvg({ size: 30 })}aurora</div><div class="greeting">Uma coisa de cada vez.</div><div class="card"><div class="card-title">Para hoje</div><div class="progress">2 de 3 tarefas feitas</div><div class="task"><span class="check">✓</span>Pagar a conta de luz</div><div class="task"><span class="check">✓</span>Regar as plantas</div><div class="task"><span class="check"></span>Separar a roupa para amanhã</div></div><div class="nav"><span style="--tone: #c8703a">Hoje</span><span style="--tone: var(--muted)">Planejar</span><span style="--tone: var(--muted)">Dinheiro</span><span style="--tone: var(--muted)">Você</span></div></div>
  </main></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: output });
} finally {
  await browser.close();
}
