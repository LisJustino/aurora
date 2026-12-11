import { renderPublicHeader } from '../appearance/public-controls.js';
import { initializeFaqDisclosure, renderLegalDialog } from '../footer/view.js';
import { brandMarkSvg } from '../../utils/brand-mark.js';
import { halfSun } from '../../utils/half-sun.js';
import { iconSvg } from '../../utils/icons.js';
import { branch, stroke } from '../../utils/line-art.js';
import { landing, login, privacy, signup, terms } from './links.js';

// A landing conta um dia: cada bloco tem a sua hora, o céu acompanha a rolagem
// e os celulares são miniaturas clicáveis do app (nada aqui é salvo).

const landingControllers = new WeakMap();
const TYPED_TASK = 'comprar pão amanhã 8h';

const initialDay = () => ({
  tasks: [
    { id: 'luz', title: 'Pagar a conta de luz', when: 'Hoje', done: true },
    { id: 'consulta', title: 'Marcar consulta de rotina', when: 'Hoje · 10h', done: false },
  ],
  typed: '',
  added: false,
  balance: 234000,
  bakery: false,
  water: 5,
  habit: false,
});
let day = initialDay();

const WATER_GOAL = 8;
const BUDGET = 380000;
const brl = (cents) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const liters = () => (day.water * 0.25).toLocaleString('pt-BR');

const LINE_ICONS = {
  list: stroke('M14 10h36v44H14Z') + stroke('M21 23l3 3 6-6M21 39l3 3 6-6', 300) + stroke('M35 23h9M35 39h9', 600),
  receipt: stroke('M16 8h32v48l-6-4-5 4-5-4-5 4-5-4-6 4Z') + stroke('M24 22h16M24 30h16M24 38h9', 300),
  book: stroke('M32 16c-6-5-14-6-22-4v38c8-2 16-1 22 4 6-5 14-6 22-4V12c-8-2-16-1-22 4Z') + stroke('M32 16v38', 400),
  moon: stroke('M40 10a22 22 0 1 0 14 34 18 18 0 1 1-14-34Z') + stroke('M16 14v6M13 17h6M50 52v4M48 54h4', 500),
  leaf: stroke('M32 56C14 44 8 30 12 18c6 4 14 4 20-6 6 10 14 10 20 6 4 12-2 26-20 38Z') + stroke('M32 26v20', 400),
  card: stroke('M10 22h44v28H10Z') + stroke('M10 30h44M18 42h10', 300) + stroke('M44 14l6 8M50 14l-6 8', 600),
  shield: stroke('M32 8l20 8v14c0 12-8 22-20 26-12-4-20-14-20-26V16Z') + stroke('M24 32l6 6 11-12', 400),
};
const lineIcon = (name) =>
  `<svg class="landing-line-icon" viewBox="0 0 64 64" aria-hidden="true">${LINE_ICONS[name]}</svg>`;
const tryArrow = '<svg viewBox="0 0 46 22" aria-hidden="true"><path d="M2 14c10-12 26-12 38-2M34 5l7 7-9 3"/></svg>';

/* ---------- Mini app ---------- */

const check = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6.5l2.6 2.6L10 3.5"/></svg>';
const taskRow = (task) => `<button type="button" class="day-task${task.done ? ' is-done' : ''}${
  task.fresh ? ' is-new' : ''
}" data-day-task="${task.id}" aria-pressed="${task.done}"><span class="day-check">${check}</span><span
  class="day-task-title">${task.title}<small>${task.when}</small></span></button>`;
const doneCount = () =>
  day.tasks.filter((task) => task.done).length + (day.habit ? 1 : 0) + (day.water >= WATER_GOAL ? 1 : 0);
const totalCount = () => day.tasks.length + 2;

// As miniaturas seguem as telas do app: data pequena no topo, título, e o meio sol como progresso.
// Tudo aqui é exemplo (nome, valores e tarefas); nada vem de uma conta de verdade.
const sun = (options) => halfSun({ size: 'lg', ...options }).s;
const screenHead = (kicker, title, avatar = true) =>
  `<div class="day-head"><div><p class="day-kicker">${kicker}</p><h3>${title}</h3></div>${
    avatar ? '<span class="day-avatar" aria-hidden="true">A</span>' : ''
  }</div>`;
// A barra de baixo do app, só como desenho: a área da cena fica marcada.
const TABS = [
  ['inicio', 'Início', 'fillHome'],
  ['planejar', 'Planejar', 'fillCalendar'],
  ['financas', 'Finanças', 'fillWallet'],
  ['habitos', 'Hábitos', 'fillLeaf'],
  ['ciclo', 'Ciclo', 'fillFlower'],
];
const screenTabs = (current) =>
  `<div class="day-tabs" aria-hidden="true">${TABS.map(
    ([id, label, icon]) =>
      `<span class="day-tab${id === current ? ' is-current' : ''}">${iconSvg(icon, 20)}<span>${label}</span></span>`,
  ).join('')}</div>`;
const SCREEN_TAB = { inicio: 'inicio', financas: 'financas', habitos: 'habitos', noite: 'inicio' };
const screenMarkup = (screen) => `<div class="day-body">${SCREENS[screen]()}</div>${screenTabs(SCREEN_TAB[screen])}`;
const DAYS_LEFT = 20;

const SCREENS = {
  inicio: () => {
    const done = doneCount();
    const total = totalCount();
    return `${screenHead('Quinta-feira', 'Bom dia, Ana.')}
    <div class="day-card day-sun-card">${sun({
      value: done,
      total,
      big: String(done),
      unit: ` de ${total}`,
      small: 'feitos hoje',
      label: `${done} de ${total} feitos hoje`,
      color: 'var(--home-sun-morning, #c96f58)',
      className: 'day-sun',
    })}</div>
    <div class="day-input"><span class="day-field" data-day-typed>${day.added ? '' : day.typed}</span><button
      type="button" class="day-btn" data-day-action="add"${day.added ? ' disabled' : ''}>Adicionar</button></div>
    <div class="day-card" style="--day-c:var(--area-plan)"><div class="day-label">Hoje e amanhã</div>${day.tasks
      .map(taskRow)
      .join('')}</div>
    <div class="day-area-suns"><div class="day-area-sun">${sun({
      size: 'sm',
      fill: true,
      value: day.water,
      total: WATER_GOAL,
      big: `${liters()} L`,
      label: `Água: ${liters()} litros de 2`,
      color: 'var(--area-water)',
    })}<span>Água</span></div><div class="day-area-sun">${sun({
      size: 'sm',
      value: BUDGET - day.balance,
      total: BUDGET,
      big: brl(day.balance).replace(/,\d\d$/, ''),
      label: `${brl(day.balance)} livres no mês`,
      color: 'var(--area-finances)',
    })}<span>Finanças</span></div><div class="day-area-sun">${sun({
      size: 'sm',
      value: day.habit ? 1 : 0,
      total: 1,
      big: day.habit ? '1/1' : '0/1',
      label: day.habit ? 'Hábito de hoje feito' : 'Hábito de hoje por fazer',
      color: 'var(--area-habits)',
    })}<span>Hábitos</span></div></div>`;
  },
  financas: () => {
    const spent = BUDGET - day.balance;
    return `${screenHead('Dezembro', 'Finanças')}
    <div class="day-card day-sun-card">${sun({
      value: spent,
      total: BUDGET,
      big: brl(day.balance).replace(/,\d\d$/, ''),
      small: 'livres até o fim do mês',
      label: `${brl(day.balance)} livres até o fim do mês`,
      color: 'var(--area-finances)',
      className: 'day-sun',
    })}<div class="day-split"><div><span>Gasto no mês</span><b>${brl(spent)}</b></div><div><span>Por dia, até o fim</span><b>${brl(
      Math.floor(day.balance / DAYS_LEFT),
    )}</b></div></div></div>
    <div class="day-row-actions"><button type="button" class="day-btn" data-day-action="bakery"${
      day.bakery ? ' disabled' : ''
    }>+ Padaria R$ 12,50</button></div>
    <div class="day-card"><div class="day-label" style="--day-c:var(--area-finances)">Hoje</div>${
      day.bakery
        ? '<div class="day-row is-new"><span>Pão e frutas</span><span class="day-out">− R$ 12,50</span></div>'
        : ''
    }<div class="day-row"><span>Mercado</span><span class="day-out">− R$ 86,40</span></div><div class="day-row"><span>Salário</span><span
      class="day-in">+ R$ 3.800,00</span></div></div>`;
  },
  habitos: () => {
    const week = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
    const doneDays = [true, false, true, false, true, false, false];
    const full = day.water >= WATER_GOAL;
    return `${screenHead('Quinta-feira', 'Hábitos')}
    <div class="day-card day-water-card"><div class="day-water-top">${sun({
      fill: true,
      value: day.water,
      total: WATER_GOAL,
      label: `Água hoje: ${liters()} litros de 2`,
      color: 'var(--area-water)',
      className: 'day-water-sun',
    })}<div><p class="day-cap">Água hoje</p><p class="day-big">${liters()} L <small>de 2 L</small></p><p class="day-cap">${
      full ? 'Meta do dia atingida' : `Faltam ${WATER_GOAL - day.water} copos`
    }</p></div></div>
    <button type="button" class="day-btn day-btn-water" data-day-action="water"${full ? ' disabled' : ''}>${
      full ? 'Meta batida!' : '+ 1 copo'
    }</button></div>
    <div class="day-card" style="--day-c:var(--area-habits)"><div class="day-label">Ler 10 páginas</div><div class="day-week">${week
      .map((letter) => `<span aria-hidden="true">${letter}</span>`)
      .join('')}${doneDays
      .map((done, index) =>
        index === 1
          ? `<button type="button" class="is-today${day.habit ? ' is-on' : ''}" data-day-action="habit"
              aria-pressed="${day.habit}" aria-label="Marcar a leitura de hoje">${day.habit ? '✓' : ''}</button>`
          : `<span class="day-dot${done ? ' is-on' : ''}" aria-hidden="true">${done ? '✓' : ''}</span>`,
      )
      .join('')}</div><p class="day-streak">${day.habit ? '4 dias seguidos. Que bom!' : '3 dias seguidos'}</p></div>`;
  },
  noite: () => {
    const done = doneCount();
    const total = totalCount();
    return `${screenHead('22h05', 'Boa noite, Ana.')}
    <div class="day-card day-sun-card">${sun({
      value: done,
      total,
      big: String(done),
      unit: ` de ${total}`,
      small: done >= total - 1 ? 'Dia bem vivido.' : 'Amanhã tem mais.',
      label: `${done} de ${total} feitos hoje`,
      color: 'var(--day-line-night)',
      className: 'day-sun',
    })}</div>
    <div class="day-card"><div class="day-label" style="--day-c:var(--p)">Amanhã</div>${
      day.added ? '<div class="day-row"><span class="day-time">8h</span><span>Comprar pão</span></div>' : ''
    }<div class="day-row"><span class="day-time">7h</span><span>Caminhar 20 min</span></div></div>
    <div class="day-card day-cycle"><div class="day-label" style="--day-c:var(--area-cycle)">Ciclo</div><div class="day-cycle-row">${sun(
      {
        size: 'sm',
        value: 14,
        total: 28,
        big: '14',
        label: 'Dia 14 de 28 do ciclo',
        color: 'var(--area-cycle)',
      },
    )}<span>Dia 14 de 28</span></div></div>`;
  },
};

const SCREEN_LABELS = {
  inicio: 'Exemplo interativo da tela Início',
  financas: 'Exemplo interativo de Finanças',
  habitos: 'Exemplo interativo de Hábitos e água',
  noite: 'Exemplo do resumo do dia',
};
const phone = (screen, extra = '') => `<div class="landing-phone landing-reveal is-late" role="group"
  aria-label="${SCREEN_LABELS[screen]}"><div class="landing-screen${extra}" data-day-screen="${screen}">${screenMarkup(
    screen,
  )}</div></div>`;

/* ---------- Página ---------- */

const SCENES = [
  {
    sky: 'morning',
    clock: '7h15',
    icon: 'list',
    title: 'Bom dia. Tire da cabeça.',
    text: 'Escreva do jeito que você fala e vira tarefa com dia e hora. O que importa hoje aparece numa tela só.',
    hint: 'toque em Adicionar',
    screen: 'inicio',
  },
  {
    sky: 'noon',
    clock: '12h40',
    icon: 'receipt',
    title: 'Gastou? Anota em dois toques.',
    text: 'Sem conectar o banco. Você registra e já sabe quanto ainda cabe no mês.',
    hint: 'registre a padaria',
    screen: 'financas',
  },
  {
    sky: 'dusk',
    clock: '18h40',
    icon: 'book',
    title: 'Água e hábitos, sem culpa.',
    text: 'Marque cada copo e cada hábito. Esqueceu ontem? Registre depois, sem perder a sequência.',
    hint: 'beba um copo e marque hoje',
    screen: 'habitos',
  },
  {
    sky: 'night',
    clock: '22h05',
    icon: 'moon',
    title: 'Feche o dia em paz.',
    text: 'Veja o que ficou feito e o que já está guardado para amanhã. Tudo o que você tocou acima aparece aqui.',
    screen: 'noite',
    screenClass: ' is-night',
  },
];

const PROMISES = [
  { icon: 'leaf', title: 'Sem anúncios', text: 'Você abre, resolve e segue o dia.' },
  { icon: 'card', title: 'Sem conectar seu banco', text: 'Nunca pedimos senha nem acesso à sua conta.' },
  { icon: 'shield', title: 'Seus dados são seus', text: 'Baixe uma cópia ou apague a conta quando quiser.' },
];

const FAQ = [
  [
    'O Aurora é gratuito mesmo?',
    'Sim. Não tem assinatura nem limite de tarefas. Se isso mudar, você fica sabendo antes.',
  ],
  [
    'Preciso baixar na loja de aplicativos?',
    'Não. Ele abre no navegador e pode ser instalado na tela inicial do Android ou do iPhone.',
  ],
  [
    'O que dá para fazer em Ciclo?',
    'Anotar datas e sintomas e ver médias, só se você quiser. É informativo e não substitui orientação médica.',
  ],
];

function sceneMarkup(scene, index) {
  const id = `landing-scene-${index + 1}`;
  return `<section class="landing-scene" data-sky="${scene.sky}" data-clock="${scene.clock}" aria-labelledby="${id}">
      <div class="landing-scene-copy">
        <span class="landing-time landing-reveal">${lineIcon(scene.icon)}${scene.clock}</span>
        <h2 id="${id}" class="landing-reveal">${scene.title}</h2>
        <p class="landing-reveal is-late">${scene.text}</p>
        ${scene.hint ? `<span class="landing-try landing-reveal is-late">${tryArrow}${scene.hint}</span>` : ''}
      </div>
      ${phone(scene.screen, scene.screenClass || '')}
    </section>`;
}

function landingFooter() {
  return `<footer class="landing-footer">
    <a class="landing-footer-brand" href="${landing}" data-public-action="landing" aria-label="aurora., página inicial"
      >${brandMarkSvg({ size: 28 })}<span>aurora<span>.</span></span></a>
    <nav class="landing-footer-nav" aria-label="Links do Aurora">
      <a href="${login}" data-public-action="login">Entrar</a>
      <button type="button" class="landing-footer-link" data-action="pwa-install">Instalar o app</button>
      <a href="${privacy}" data-legal-document="privacy">Privacidade</a>
      <a href="${terms}" data-legal-document="terms">Termos de uso</a>
    </nav>
    <p>© ${new Date().getFullYear()} Aurora</p>
  </footer>`;
}

export function landingMarkup() {
  return `
    <div class="public-site landing-marketing landing-day">
      <a class="skip" href="#landing-main" data-public-action="skip">Pular para o conteúdo principal</a>
      <div class="landing-sky" aria-hidden="true"><div class="landing-stars" data-landing-stars></div><div
        class="landing-orb"></div></div>
      ${renderPublicHeader()}
      <main class="public-main" id="landing-main" tabindex="-1">
        <section class="public-hero landing-hero" data-sky="dawn" data-clock="6h02" aria-labelledby="landing-title">
          <div class="landing-hero-copy">
            <span class="landing-time">6h02, amanhecendo</span>
            <h1 id="landing-title">Do amanhecer <em>à última luz.</em></h1>
            <p class="landing-hero-lead">Tarefas, hábitos, água, contas e ciclo num app só. Calmo, em português e feito
              para a rotina de verdade.</p>
            <div class="landing-actions">
              <a class="btn primary large" href="${signup}" data-public-action="signup">Criar minha conta grátis</a>
              <span class="landing-proof">Grátis e sem cartão.</span>
            </div>
          </div>
          <svg class="landing-sunrise" viewBox="0 0 520 420" aria-hidden="true">
            <defs><clipPath id="landing-above-horizon"><rect width="520" height="300"/></clipPath></defs>
            <g clip-path="url(#landing-above-horizon)"><circle class="landing-sunrise-glow" cx="260" cy="300"
              r="190"/><path class="landing-sunrise-sun" d="M120 300A140 140 0 0 1 400 300Z"/></g>
            <g class="landing-ink landing-ink-bold">${stroke('M30 300H490', 400)}${stroke('M150 334H370', 700)}${stroke(
              'M215 366H305',
              900,
            )}</g>
            <g class="landing-ink"><g transform="translate(52 300) rotate(-12)">${branch(150, 6, 1, 900)}</g><g
              transform="translate(470 300) rotate(14)">${branch(120, 5, -1, 1200)}</g></g>
          </svg>
        </section>

        ${SCENES.map(sceneMarkup).join('')}

        <section class="landing-promises" data-sky="night" data-clock="23h30" aria-labelledby="landing-promises-title">
          <h2 id="landing-promises-title" class="landing-reveal">Feito para dar paz, não para prender sua atenção.</h2>
          <div class="landing-promises-grid">
            ${PROMISES.map(
              (item, index) =>
                `<article class="landing-reveal${index ? ' is-late' : ''}">${lineIcon(item.icon)}<h3>${
                  item.title
                }</h3><p>${item.text}</p></article>`,
            ).join('')}
          </div>
          <p class="landing-privacy-link">Quer os detalhes? <a href="${privacy}" data-legal-document="privacy">Política de Privacidade</a>.</p>
        </section>

        <section class="public-faq landing-faq" id="faq" data-sky="night" data-clock="23h50"
          aria-labelledby="landing-faq-title">
          <h2 id="landing-faq-title">Antes de começar.</h2>
          <div class="public-faq-list">
            ${FAQ.map(
              ([question, answer]) => `<details class="public-faq-item" name="landing-faq">
              <summary>${question}</summary><p>${answer}</p></details>`,
            ).join('')}
          </div>
        </section>

        <section class="landing-final" data-sky="dawn2" data-clock="6h01" aria-labelledby="landing-final-title">
          <h2 id="landing-final-title" class="landing-reveal">Amanhã, a gente <em>começa de novo.</em></h2>
          <p class="landing-reveal is-late">Crie sua conta em um minuto. É grátis.</p>
          <div class="landing-actions landing-reveal is-late">
            <a class="btn primary large" href="${signup}" data-public-action="signup">Criar minha conta grátis</a>
            <a class="landing-text-link" href="${login}" data-public-action="login">Já tenho conta</a>
          </div>
          <svg class="landing-horizon" viewBox="0 0 900 120" aria-hidden="true">
            <defs><clipPath id="landing-final-horizon"><rect width="900" height="100"/></clipPath></defs>
            <g clip-path="url(#landing-final-horizon)"><path class="landing-final-sun"
              d="M370 100A80 80 0 0 1 530 100Z"/></g>
            <g class="landing-ink">${stroke('M20 100H880')}${stroke('M330 116H570', 300)}<g
              transform="translate(60 100) rotate(-20)">${branch(90, 5, 1, 500)}</g><g
              transform="translate(840 100) rotate(20)">${branch(80, 5, -1, 700)}</g></g>
          </svg>
        </section>
      </main>
      ${landingFooter()}
      <a class="public-mobile-cta btn primary" href="${signup}" data-public-action="signup" aria-hidden="true"
        hidden>Criar minha conta grátis</a>
      ${renderLegalDialog()}
    </div>`;
}

/* ---------- Céu: cada bloco tem a sua hora, em versão clara e escura ---------- */

const LIGHT_TEXT = { ink: '#3b241b', muted: '#6e5045', line: '#7e4c38' };
const DARK_TEXT = { ink: '#f6ece6', muted: '#cdb8ae', line: '#dca096' };
const NIGHT = { top: '#221713', bottom: '#2b1912', orb: '#f4e1d8', ...DARK_TEXT, x: 91, y: 13, night: true };
const SKIES = {
  light: {
    dawn: { top: '#f2c9ba', bottom: '#fbf0ea', orb: '#e9967f', ...LIGHT_TEXT, x: 88, y: 130 },
    morning: { top: '#f8e1d5', bottom: '#fbf5f1', orb: '#f0a585', ...LIGHT_TEXT, x: 86, y: 20 },
    noon: { top: '#fcf1e9', bottom: '#fdf9f6', orb: '#f5be97', ...LIGHT_TEXT, x: 46, y: 12 },
    dusk: {
      top: '#cf8576',
      bottom: '#edbba9',
      orb: '#fbe1cf',
      ink: '#2b1912',
      muted: '#4e2a1f',
      line: '#4e2a1f',
      x: 90,
      y: 78,
      dusk: true,
    },
    night: NIGHT,
    dawn2: { top: '#f2c9ba', bottom: '#fbf0ea', orb: '#e9967f', ...LIGHT_TEXT, x: 12, y: 130 },
  },
  dark: {
    dawn: { top: '#3e2620', bottom: '#1f1512', orb: '#c9776d', ...DARK_TEXT, x: 88, y: 130 },
    morning: { top: '#3a2620', bottom: '#211815', orb: '#d98b72', ...DARK_TEXT, x: 86, y: 20 },
    noon: { top: '#3f2a22', bottom: '#241a17', orb: '#e0a080', ...DARK_TEXT, x: 46, y: 12 },
    dusk: { top: '#4d2b25', bottom: '#271a16', orb: '#e9967f', ...DARK_TEXT, x: 90, y: 78 },
    night: NIGHT,
    dawn2: { top: '#3e2620', bottom: '#1f1512', orb: '#c9776d', ...DARK_TEXT, x: 12, y: 130 },
  },
};

const prefersReducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
  document.documentElement.dataset.motion === 'reduce';

function initializeLandingDay(root) {
  const site = root.querySelector?.('.landing-day');
  if (!site || typeof window === 'undefined') return () => {};
  const cleanups = [];
  let current = { sky: 'dawn', clock: '6h02' };

  const stars = site.querySelector('[data-landing-stars]');
  if (stars && !stars.childElementCount) {
    // Posições fixas, para as estrelas não mudarem a cada visita.
    stars.innerHTML = Array.from({ length: 40 }, (_, index) => {
      const x = (index * 37.3) % 100;
      const y = (index * 53.7) % 62;
      return `<i style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;opacity:${(0.35 + ((index * 7) % 10) / 15).toFixed(2)}"></i>`;
    }).join('');
  }

  const applySky = ({ sky, clock }) => {
    current = { sky, clock };
    const dark = document.documentElement.dataset.theme === 'dark';
    const palette = SKIES[dark ? 'dark' : 'light'][sky] || SKIES.light.dawn;
    const values = {
      '--sky-top': palette.top,
      '--sky-bottom': palette.bottom,
      '--sky-orb': palette.orb,
      '--day-ink': palette.ink,
      '--day-muted': palette.muted,
      '--day-line': palette.line,
      '--orb-x': palette.x,
      '--orb-y': palette.y,
      '--stars': palette.night ? 1 : dark ? 0.35 : 0,
    };
    Object.entries(values).forEach(([name, value]) => site.style.setProperty(name, String(value)));
    site.classList.toggle('is-night', Boolean(palette.night));
    site.classList.toggle('is-dusk', Boolean(palette.dusk));
    site.querySelectorAll('[data-landing-clock]').forEach((node) => {
      node.textContent = clock;
    });
  };
  applySky(current);

  const themeObserver = new MutationObserver(() => applySky(current));
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  cleanups.push(() => themeObserver.disconnect());

  if ('IntersectionObserver' in window) {
    const skyObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) applySky({ sky: entry.target.dataset.sky, clock: entry.target.dataset.clock });
        });
      },
      { rootMargin: '-45% 0px -45% 0px' },
    );
    site.querySelectorAll('[data-sky]').forEach((section) => skyObserver.observe(section));
    cleanups.push(() => skyObserver.disconnect());

    if (!prefersReducedMotion()) {
      site.classList.add('is-animated');
      const revealObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('is-in');
            revealObserver.unobserve(entry.target);
          });
        },
        { threshold: 0.18 },
      );
      site
        .querySelectorAll('.landing-scene, .landing-promises, .landing-final')
        .forEach((section) => revealObserver.observe(section));
      cleanups.push(() => {
        revealObserver.disconnect();
        site.classList.remove('is-animated');
      });
    }

    // O campo do Início se escreve sozinho quando a cena aparece.
    const inicio = site.querySelector('[data-day-screen="inicio"]');
    let typingTimer = 0;
    if (inicio && !day.added && !day.typed) {
      const typingObserver = new IntersectionObserver(
        (entries) => {
          if (!entries[0]?.isIntersecting) return;
          typingObserver.disconnect();
          if (prefersReducedMotion()) {
            day.typed = TYPED_TASK;
            renderScreens(site);
            return;
          }
          let length = 0;
          const tick = () => {
            if (day.added) return;
            length += 1;
            day.typed = TYPED_TASK.slice(0, length);
            const field = site.querySelector('[data-day-typed]');
            if (field) field.textContent = day.typed;
            if (length < TYPED_TASK.length) typingTimer = window.setTimeout(tick, 70 + ((length * 37) % 60));
          };
          typingTimer = window.setTimeout(tick, 600);
        },
        { threshold: 0.5 },
      );
      typingObserver.observe(inicio);
      cleanups.push(() => {
        typingObserver.disconnect();
        window.clearTimeout(typingTimer);
      });
    }
  }

  const onClick = (event) => {
    if (!(event.target instanceof Element)) return;
    const control = event.target.closest('[data-day-task], [data-day-action]');
    if (!control || !site.contains(control) || control.disabled) return;
    const focusKey = control.dataset.dayTask ? `[data-day-task="${control.dataset.dayTask}"]` : null;
    const screen = control.closest('[data-day-screen]')?.dataset.dayScreen;
    day.tasks.forEach((task) => delete task.fresh);
    if (control.dataset.dayTask) {
      const task = day.tasks.find((item) => item.id === control.dataset.dayTask);
      if (task) task.done = !task.done;
    }
    switch (control.dataset.dayAction) {
      case 'add':
        day.added = true;
        day.typed = TYPED_TASK;
        day.tasks.push({ id: 'pao', title: 'Comprar pão', when: 'Amanhã · 8h', done: false, fresh: true });
        break;
      case 'bakery':
        day.bakery = true;
        day.balance -= 1250;
        break;
      case 'water':
        day.water = Math.min(WATER_GOAL, day.water + 1);
        break;
      case 'habit':
        day.habit = !day.habit;
        break;
      default:
    }
    renderScreens(site);
    // Mantém o foco no mesmo controle depois de redesenhar a tela.
    const selector = focusKey || `[data-day-action="${control.dataset.dayAction}"]`;
    const next = site.querySelector(`[data-day-screen="${screen}"] ${selector}`);
    const fallback = site.querySelector(
      `[data-day-screen="${screen}"] .day-task, [data-day-screen="${screen}"] .day-btn:not(:disabled)`,
    );
    (next && !next.disabled ? next : fallback)?.focus({ preventScroll: true });
  };
  site.addEventListener('click', onClick);
  cleanups.push(() => site.removeEventListener('click', onClick));

  return () => cleanups.forEach((cleanup) => cleanup());
}

function renderScreens(site) {
  site.querySelectorAll('[data-day-screen]').forEach((screen) => {
    screen.innerHTML = screenMarkup(screen.dataset.dayScreen);
  });
}

export function renderLanding(root) {
  landingControllers.get(root)?.();
  document.title = 'Aurora — tarefas, hábitos, finanças e ciclo num app só';
  if (!root.querySelector?.('.public-site[data-prerendered]')) {
    day = initialDay();
    root.innerHTML = landingMarkup();
  }
  initializeFaqDisclosure(root);
  landingControllers.set(root, initializeLandingDay(root));
}
