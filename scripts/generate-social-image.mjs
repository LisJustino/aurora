import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { iconSvg } from '../src/js/utils/icons.js';
import { brandMarkSvg } from '../src/js/utils/brand-mark.js';

const output = process.env.AURORA_SOCIAL_OUTPUT
  ? resolve(process.env.AURORA_SOCIAL_OUTPUT)
  : fileURLToPath(new URL('../public/og/aurora-1200x630.png', import.meta.url));
const sansFont = (await readFile(new URL('../src/fonts/figtree-latin.woff2', import.meta.url))).toString('base64');
const editorialFont = (await readFile(new URL('../src/fonts/newsreader-latin.woff2', import.meta.url))).toString('base64');
const brandFont = (await readFile(new URL('../src/fonts/fraunces-wordmark.woff2', import.meta.url))).toString('base64');
const displayFont = (await readFile(new URL('../src/fonts/fraunces-latin.woff2', import.meta.url))).toString('base64');
const displayItalicFont = (await readFile(new URL('../src/fonts/fraunces-latin-italic.woff2', import.meta.url))).toString(
  'base64',
);
const tokens = await readFile(new URL('../src/css/design-system/tokens.css', import.meta.url), 'utf8');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><style>
    ${tokens}
    @font-face { font-family: "Figtree"; src: url(data:font/woff2;base64,${sansFont}) format("woff2"); font-weight: 400 700; }
    @font-face { font-family: "Fraunces Wordmark"; src: url(data:font/woff2;base64,${brandFont}) format("woff2"); font-weight: 100 900; }
    @font-face { font-family: "Newsreader"; src: url(data:font/woff2;base64,${editorialFont}) format("woff2"); font-weight: 400 700; }
    @font-face { font-family: "Fraunces"; src: url(data:font/woff2;base64,${displayFont}) format("woff2"); font-weight: 400 700; }
    @font-face { font-family: "Fraunces"; font-style: italic; src: url(data:font/woff2;base64,${displayItalicFont}) format("woff2"); font-weight: 400 700; }
    :root {
      /* Amanhecer da landing */
      --public-hero-start: #f2c9ba;
      --public-hero-end: #fbf0ea;
      --public-hero-ink: #3b241b;
      --public-hero-accent: #7e4c38;
      --public-hero-ink-muted: color-mix(in oklch, var(--public-hero-ink) 82%, var(--public-hero-start));
      --gradient-public-hero: linear-gradient(180deg, var(--public-hero-start), var(--public-hero-end));
    }
    * { box-sizing: border-box; }
    body { margin: 0; width: 1200px; height: 630px; font-family: var(--font); background: var(--gradient-public-hero); color: var(--public-hero-ink); }
    main { display: flex; height: 100%; align-items: center; padding: 55px 76px; gap: 68px; }
    .copy { flex: 1; min-width: 0; }
    .brand { display: flex; align-items: center; gap: 18px; margin: 0 0 38px; color: var(--public-hero-ink); font-family: var(--font-brand); font-size: 48px; font-weight: 500; letter-spacing: -0.02em; }
    h1 { margin: 0; font-family: "Fraunces", serif; font-variation-settings: "SOFT" 100; font-size: 76px; font-weight: 600; line-height: 1; letter-spacing: -0.035em; }
    h1 em { color: var(--public-hero-accent); font-style: italic; font-weight: 400; }
    .subtitle { max-width: 500px; margin: 30px 0 0; color: var(--public-hero-ink-muted); font-size: 24px; line-height: 1.4; }
    .device { display: flex; width: 340px; height: 520px; flex: none; flex-direction: column; padding: 24px 18px 16px; border: 8px solid var(--preview-phone-frame); border-radius: 40px; background: var(--bg); box-shadow: 0 22px 42px -24px rgb(18 10 10 / 65%); color: var(--ink); }
    .app-brand { color: var(--accent); font-family: var(--font-brand); font-size: 24px; font-weight: 500; letter-spacing: -0.02em; }
    .greeting { margin: 28px 0 18px; font-family: var(--font); font-size: 24px; font-weight: 700; letter-spacing: -0.025em; }
    .card { padding: 16px; border: 1px solid var(--border-card); border-radius: var(--r-card); background: var(--surface); box-shadow: var(--elev-1); }
    .card-title { font-family: var(--font); font-size: 20px; font-weight: 700; letter-spacing: -0.02em; }
    .progress { margin: 7px 0 12px; color: var(--muted); font-size: 15px; }
    .task { display: flex; align-items: center; gap: 9px; padding: 10px 0; font-size: 15px; }
    .check { display: grid; width: 22px; height: 22px; flex: none; place-items: center; border: 2px solid var(--accent); border-radius: 50%; color: var(--accent); font-weight: 700; }
    .nav { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); margin-top: auto; padding-top: 15px; border-top: 1px solid var(--line); }
    .nav span { display: grid; justify-items: center; gap: 4px; color: var(--muted); font-size: 10px; font-weight: 700; white-space: nowrap; }
    .nav span svg { color: var(--tone); }
  </style><main><div class="copy"><p class="brand">${brandMarkSvg({ size: 64 })}aurora.</p><h1>Do primeiro café <em>à última luz.</em></h1>
    <p class="subtitle">Tarefas, hábitos, água, contas e ciclo num app só.</p></div>
    <div class="device"><div class="app-brand">aurora.</div><div class="greeting">Uma coisa de cada vez.</div><div class="card"><div class="card-title">Para hoje</div><div class="progress">2 de 3 tarefas feitas</div><div class="task"><span class="check">✓</span>Pagar a conta de luz</div><div class="task"><span class="check">✓</span>Regar as plantas</div><div class="task"><span class="check"></span>Separar a roupa para amanhã</div></div><div class="nav"><span style="--tone: var(--accent)">${iconSvg('home', 17)}Início</span><span style="--tone: var(--area-plan)">${iconSvg('calendarCheck', 17)}Planejar</span><span style="--tone: var(--area-habits)">${iconSvg('leaf', 17)}Hábitos</span><span style="--tone: var(--area-cycle)">${iconSvg('heart', 17)}Ciclo</span><span style="--tone: var(--area-finances)">${iconSvg('wallet', 17)}Finanças</span></div></div>
  </main></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: output });
} finally {
  await browser.close();
}
