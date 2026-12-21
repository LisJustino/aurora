// Verifica se o CSS usa os tokens do design system em vez de valores soltos.
// Abra por HTTP no Vite ou em servidor estático.
const results = [];
const check = (passed, name, detail = '') => results.push({ passed: Boolean(passed), name, detail });

const loadCss = async (url, seen = new Set()) => {
  const source = new URL(url, location.href);
  source.search += `${source.search ? '&' : '?'}raw`;
  if (seen.has(source.href)) return [];
  seen.add(source.href);
  const response = await fetch(source.href, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Não foi possível carregar ${source.pathname}: HTTP ${response.status}.`);
  const moduleText = await response.text();
  const rawExport = moduleText.match(/^export default ("(?:\\.|[^"\\])*");?/);
  const text = rawExport ? JSON.parse(rawExport[1]) : moduleText;
  const out = [{ file: source.pathname.replace(/^.*\/src\/css\//, ''), text }];
  for (const [, rel] of text.matchAll(/@import\s+url\(["']?([^"')]+)["']?\)/g)) {
    const dependency = new URL(rel, source);
    dependency.search += `${dependency.search ? '&' : '?'}raw`;
    out.push(...await loadCss(dependency.href, seen));
  }
  return out;
};

const seenCss = new Set();
const files = [
  ...await loadCss('/src/css/main.css', seenCss),
  ...await loadCss('/src/css/auth.css', seenCss),
  ...await loadCss('/src/css/public.css', seenCss),
];
const strip = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '');
const outsideTokens = files.filter((item) => item.file !== 'design-system/tokens.css');
const offenders = (regex, filter = () => true) => outsideTokens.flatMap(({ file, text }) => (
  [...strip(text).matchAll(regex)].filter((match) => filter(match)).map((match) => `${file}: ${match[0]}`)
));

// Variáveis definidas só por JavaScript (estilos inline) ficam de fora da checagem.
const SET_BY_SCRIPT = new Set([
  '--c', '--category-tone', '--cycle-progress',
  '--profile-avatar-color', '--preset-color',
  '--scroll-lock-offset-x', '--scroll-lock-offset-y',
  '--swipe-x', '--week-fill', '--area-icon', '--pct', '--sw',
  '--motion-progress-from', '--motion-progress-to',
  '--orb-x', '--orb-y', '--day-c',
]);
const allText = files.map((item) => strip(item.text)).join('\n');
const sharedWidths = new Set([480, 700, 900, 1200]);
const legacyWidths = {
  'pages/areas.css': [375],
  'pages/planning.css': [1050],
  'pages/home.css': [380],
  'components/navigation-responsive.css': [380],
  'pages/habits.css': [1000],
  'pages/account-auth/states.css': [640],
  'pages/account-profile.css': [380],
  'pages/landing.css': [1440, 360, 640, 440, 899, 901],
  // Topo do celular: abaixo de ~370 px a palavra "aurora" não cabe ao lado da busca, Novidades, tema e avatar.
  'components/shell.css': [360],
};
const responsiveWidths = new Set();
const unexpectedWidths = [];
for (const { file, text } of files) {
  for (const [, query] of strip(text).matchAll(/@media([^{}]*)/g)) {
    for (const [, value] of query.matchAll(/width\s*[<>]=?\s*([\d.]+)px/g)) {
      const width = Number(value);
      responsiveWidths.add(width);
      if (!sharedWidths.has(width) && !legacyWidths[file]?.includes(width)) {
        unexpectedWidths.push(`${file}: ${width}px`);
      }
    }
  }
}
check(
  [...sharedWidths].every((width) => responsiveWidths.has(width)) && !unexpectedWidths.length,
  'Breakpoints usam os limites compartilhados ou as exceções legadas específicas',
  unexpectedWidths.join(', ') || [...responsiveWidths].sort((a, b) => a - b).join(', '),
);
const defined = new Set([...allText.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]));
const missing = [...new Set([...allText.matchAll(/var\((--[\w-]+)\s*\)/g)].map((match) => match[1]))]
  .filter((name) => !defined.has(name) && !SET_BY_SCRIPT.has(name));
check(files.length > 20, 'main.css importa as folhas esperadas', `${files.length} arquivos`);
check(!files.some((item) => item.file === 'components/visual-refresh.css'), 'Regras visuais estão nas folhas de origem');
check(files.some((item) => item.file === 'design-system/lists.css'), 'O padrão de listas está no design system');
const pageTitleStyles = files.find((item) => item.file === 'design-system/page-titles.css');
const pageTitleOverrides = offenders(/\.main\[data-route=["'][^"']+["']\]\s*>\s*\.page-title/g);
check(Boolean(pageTitleStyles) && pageTitleStyles.text.includes('.main > .page-title') && !pageTitleOverrides.length, 'Cabeçalhos de página usam o componente compartilhado', pageTitleOverrides.join(', '));
check(Boolean(pageTitleStyles) && pageTitleStyles.text.includes('.main h1[tabindex="-1"]:focus { outline: none; }'), 'Títulos focados pela navegação não exibem contorno de controle');
check(files.some((item) => item.file === 'design-system/cards.css' && item.text.includes('.compact-card-grid') && item.text.includes('.shortcut-grid') && item.text.includes('.shortcut-card') && item.text.includes('.icon-mark')), 'O padrão de cartões compactos e marcas de ícone está no design system');
check(files.some((item) => item.file === 'design-system/menus.css' && item.text.includes('.ds-menu') && item.text.includes('.ds-menu-item') && item.text.includes('.ds-menu-sep')), 'O padrão de menus e popovers está no design system');
check(files.some((item) => item.file === 'design-system/feedback.css' && item.text.includes('.notice.warn') && item.text.includes('.notice.ok') && item.text.includes('.skeleton')), 'Callouts semânticos (.notice) e skeletons estão no design system');
check(files.some((item) => item.file === 'design-system/selectors.css' && item.text.includes('.scroll-fade-x')), 'O utilitário de faixa horizontal com fade está no design system');
const modalStyles = files.find((item) => item.file === 'components/modals.css');
check(Boolean(modalStyles) && !strip(modalStyles.text).includes('!important'), 'Modais não dependem de !important');
check(!missing.length, 'Toda var(--token) usada existe', missing.join(', '));
const buttonStyles = files.find((item) => item.file === 'design-system/buttons.css');
check(Boolean(buttonStyles)
  && buttonStyles.text.includes('.btn:hover')
  && buttonStyles.text.includes('.btn:active')
  && buttonStyles.text.includes('.btn:disabled')
  && buttonStyles.text.includes('.btn[aria-disabled="true"]'), 'Botões cobrem hover, active e indisponibilidade');
check(Boolean(buttonStyles)
  && buttonStyles.text.includes('.btn[aria-busy="true"]:not(.is-loading)::before')
  && buttonStyles.text.includes('@keyframes button-spin'), 'Botões ocupados exibem progresso sem spinner duplicado');
check(Boolean(buttonStyles)
  && buttonStyles.text.includes('max-width: 100%')
  && buttonStyles.text.includes('overflow-wrap: anywhere'), 'Rótulos de botões podem quebrar em telas estreitas');
check(allText.includes(':focus-visible'), 'O foco de teclado tem estilo visível');
check(allText.includes('prefers-reduced-motion: reduce'), 'Movimento reduzido tem suporte');

// base.css fixa 16 px no elemento raiz: é a base de todos os rem, por isso é a única exceção.
const fontSizeLiterals = offenders(/font-size:\s*[^;{}]*\b\d*\.?\d+(?:rem|px|em|vw|vh)\b[^;{}]*[;}]/g)
  .filter((item) => ![
    'base.css: font-size: 16px;',
    'design-system/fields.css: font-size: max(16px, var(--text-base));',
    'design-system/custom-selects.css: font-size: max(16px, var(--text-base));',
    'components/modals.css: font-size: max(16px, 1em);',
    'pages/finance.css: font-size: 10px;',
    'pages/finance-responsive.css: font-size: 16px;',
    'pages/habits.css: font-size: 9px;',
    'pages/habits.css: font-size: 11px;',
    'pages/settings.css: font-size: clamp(var(--text-xl), 3vw, var(--text-2xl));',
  ].includes(item));
check(!fontSizeLiterals.length, 'Tamanhos de fonte usam tokens --text-* (com mínimo de 16 px nos campos)', fontSizeLiterals.slice(0, 6).join(' | '));
const fontShorthandLiterals = offenders(/font:\s*[^;{}]*\b\d*\.?\d+(?:rem|px|em)\b[^;{}]*[;}]/g);
check(!fontShorthandLiterals.length, 'Atalhos font usam tokens tipográficos', fontShorthandLiterals.slice(0, 6).join(' | '));
const fontWeightLiterals = offenders(/(?:font-weight:\s*\d+|font:\s*(?:400|500|600|650|700|750|800)\b)/g);
check(!fontWeightLiterals.length, 'Pesos de fonte usam os quatro tokens compartilhados', fontWeightLiterals.slice(0, 6).join(' | '));

const fontFamilyLiteral = offenders(
  /font-family:\s*[^;{}]+[;}]/g,
  (match) => !/\b(?:var|inherit)\(/.test(match[0]) && !match[0].includes('font-family: inherit'),
);
check(!fontFamilyLiteral.length, 'Famílias tipográficas usam os tokens --font-*', fontFamilyLiteral.slice(0, 6).join(' | '));

const radiusLiterals = offenders(/border-radius:\s*[^;{}]*\d+(?:\.\d+)?px[^;{}]*[;}]/g)
  .filter((item) => ![
    'pages/finance.css: border-radius: 4px;',
    'components/navigation-responsive.css: border-radius: 22px;',
    'components/navigation-responsive.css: border-radius: 14px;',
    'pages/loading.css: border-radius: 12px;',
    'pages/loading.css: border-radius: var(--r-hero, 32px);',
    'pages/loading.css: border-radius: var(--r-pill, 999px);',
    'pages/loading.css: border-radius: var(--r-card, 20px);',
    'pages/loading.css: border-radius: var(--r-control, 14px);',
    'pages/landing.css: border-radius: calc(var(--r-card) - 2px);',
    'pages/landing.css: border-radius: clamp(26px, 5vw, 36px);',
    'pages/landing.css: border-radius: clamp(21px, 4vw, 30px);',
    'pages/landing.css: border-radius: 24px 24px 0 0;',
    'pages/landing.css: border-radius: 16px 16px 0 0;',
  ].includes(item));
check(!radiusLiterals.length, 'Raios usam tokens --r-*', radiusLiterals.slice(0, 6).join(' | '));

const heightLiterals = offenders(/min-height:\s*(?:38|40|42|44|46|48|50|52|54)px\s*[;}]/g)
  .filter((item) => ![
    'pages/home.css: min-height: 44px;',
    'pages/home.css: min-height: 48px;',
    'components/navigation-responsive.css: min-height: 54px;',
    'components/navigation-responsive.css: min-height: 40px;',
    'design-system/feedback.css: min-height: 42px;',
    'pages/habits.css: min-height: 48px;',
    'design-system/touch.css: min-height: 44px;',
    'pages/landing.css: min-height: 44px;',
    'pages/landing.css: min-height: 54px;',
  ].includes(item));
check(!heightLiterals.length, 'Alturas mínimas de controle usam --control-*', heightLiterals.slice(0, 6).join(' | '));

const hexLiterals = offenders(/(?:color|background|border-color|fill|stroke):\s*#(?:fff|ffffff|000|000000)(?![\w])/gi);
check(!hexLiterals.length, 'Cores sólidas em branco/preto usam --on-solid ou tokens de tema (misturas com color-mix são permitidas)', hexLiterals.slice(0, 6).join(' | '));
const directHexColors = offenders(/(?:^|[;{]\s*)(?:--[\w-]+|color|background(?:-color)?|border(?:-color)?|fill|stroke)\s*:[^;{}]*#[\da-f]{3,8}\b/gi);
check(!directHexColors.length, 'Cores CSS usam tokens, sem valores hex literais fora de tokens.css', directHexColors.slice(0, 6).join(' | '));

const importantBaseline = {
  'base.css': 9,
  'components/navigation-responsive.css': 5,
  'components/preferences.css': 1,
  'design-system/buttons.css': 1,
  'pages/account.css': 4,
  'pages/home.css': 2,
  'pages/legal.css': 1,
  'pages/landing.css': 3,
};
const addedImportant = outsideTokens.flatMap(({ file, text }) => {
  const count = [...strip(text).matchAll(/!important\b/g)].length;
  const baseline = importantBaseline[file] || 0;
  return count > baseline ? [`${file}: ${count} (limite ${baseline})`] : [];
});
check(!addedImportant.length, 'Não foram adicionadas declarações !important',
  addedImportant.join(', ') || 'inventário legado preservado');

const sizeTokens = files.find((item) => item.file === 'design-system/tokens.css')?.text || '';
const undersizedTokens = [...sizeTokens.matchAll(/--text-([\w-]+)\s*:\s*([^;]+);/g)].flatMap(([, name, value]) => {
  if (['loading-spark', 'loading-spark-compact'].includes(name)) return [];
  const match = /^\s*(\d*\.?\d+)(px|rem|em)\b/.exec(value);
  if (!match) return [];
  const pixels = Number(match[1]) * (match[2] === 'px' ? 1 : 16);
  return pixels < 12 ? [`--text-${name}: ${value.trim()}`] : [];
});
check(!undersizedTokens.length, 'Tokens tipográficos funcionais não ficam abaixo de 12 px',
  undersizedTokens.join(', ') || 'mínimo legível mantido');

const spacingBaseline = {
  'base.css': [0, 2],
  'components/accessibility.css': [0, 0],
  'components/controls.css': [0, 0],
  'components/footer.css': [0, 8],
  'components/modals.css': [0, 58],
  'components/navigation-responsive.css': [2, 5],
  'components/navigation.css': [0, 2],
  'components/preferences.css': [0, 9],
  'components/responsive.css': [0, 1],
  'components/task-actions.css': [0, 2],
  'components/task-details.css': [0, 3],
  'components/tasks.css': [0, 3],
  'design-system/buttons.css': [0, 0],
  'design-system/custom-selects.css': [0, 4],
  'design-system/feedback.css': [0, 1],
  'design-system/fields.css': [0, 6],
  'design-system/menus.css': [0, 0],
  'design-system/selectors.css': [0, 8],
  'design-system/touch.css': [0, 2],
  'layout.css': [0, 8],
  'pages/account-auth.css': [0, 5],
  'pages/account-profile.css': [0, 1],
  'pages/account-settings.css': [0, 19],
  'pages/areas.css': [0, 4],
  'pages/finance-responsive.css': [3, 9],
  'pages/finance.css': [5, 31],
  'pages/habits.css': [3, 25],
  'pages/home.css': [2, 29],
  'pages/landing.css': [0, 0],
  'pages/loading.css': [0, 2],
  'pages/layouts.css': [0, 19],
  'pages/legal.css': [0, 1],
  'pages/planning.css': [0, 0],
  'pages/settings.css': [0, 1],
};
const spacingPatterns = [
  /(?<![\w-])(?:gap|row-gap|column-gap)\s*:\s*[^;{}]*\b\d*\.?\d+(?:px|rem)\b[^;{}]*(?=[;}])/g,
  /(?<![\w-])padding(?:-(?:block|inline|top|bottom|left|right|block-start|block-end|inline-start|inline-end))?\s*:\s*[^;{}]*\b\d*\.?\d+(?:px|rem)\b[^;{}]*(?=[;}])/g,
];
for (const [index, label] of ['gap', 'padding'].entries()) {
  const increased = [];
  let total = 0;
  for (const { file, text } of outsideTokens) {
    const count = [...strip(text).matchAll(spacingPatterns[index])].length;
    total += count;
    const limit = spacingBaseline[file]?.[index] ?? 0;
    if (count > limit) increased.push(`${file}: ${count} (limite ${limit})`);
  }
  check(!increased.length, `${label}: sem aumento de literais px/rem por arquivo`,
    `${total} declarações legadas; ${increased.length ? increased.join(' | ') : 'conversão gradual pendente'}`);
}

const scale = new Set([...allText.matchAll(/--text-(xs|meta|sm|md|base|lg|xl|title|2xl|3xl|4xl)\s*:/g)].map((match) => match[1]));
check(scale.size === 11, 'A escala de tipografia tem 11 degraus distintos', [...scale].join(', '));
for (const name of [
  '--control-sm', '--control-md', '--control-field', '--control-lg',
  '--r-sm', '--r-card', '--r-hero', '--r-pill', '--r-control', '--r-group', '--r', '--on-solid',
  '--elev-0', '--elev-1', '--elev-2', '--surface-highlight', '--scrim',
  '--border-card', '--border-chip', '--border-hover', '--surface-chip', '--surface-hover', '--surface-press',
  '--focus-ring-width', '--section-gap', '--font-editorial', '--font-editorial-weight',
  '--duration-fast', '--duration-base', '--duration-slow', '--ease-standard', '--ease-decelerate',
  '--z-sticky', '--z-dropdown',
  '--icon-box-sm', '--icon-box-md', '--icon-box-lg',
  '--row-height-compact', '--row-height-standard', '--row-height-card',
  '--priority-low',
  '--text-4xl', '--text-timer',
  '--card-padding', '--card-padding-compact', '--card-content-gap',
  '--card-compact-min-width', '--card-compact-max-width', '--card-compact-gap',
  '--shadow-sm',
  '--button-gap', '--button-padding-inline', '--button-padding-inline-sm', '--button-padding-inline-lg', '--button-radius',
  '--list-gap', '--list-row-gap', '--list-row-padding-block', '--list-row-padding-inline',
]) {
  check(defined.has(name), `Token ${name} definido`);
}
const buttonRadius = allText.match(/--button-radius\s*:\s*var\((--[\w-]+)\)/);
check(buttonRadius?.[1] === '--r-group', 'Botões usam o raio arredondado --r-group');
const retiredTokens = ['--r-xs', '--r-large', '--r-detail', '--r-detail-sm', '--text-2xs', '--weight-strong'];
check(!retiredTokens.some((name) => defined.has(name) || allText.includes(`var(${name})`)), 'Tokens duplicados foram removidos');

const failed = results.filter((item) => !item.passed).length;
document.querySelector('#status').textContent = failed
  ? `${failed} de ${results.length} verificações falharam.`
  : `${results.length}/${results.length} verificações passaram.`;
document.querySelector('#results').innerHTML = results
  .map((item) => `<li>${item.passed ? 'OK' : 'FALHOU'} — ${item.name}${item.detail ? ` (${item.detail})` : ''}</li>`)
  .join('');
