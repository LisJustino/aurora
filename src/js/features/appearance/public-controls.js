import { LOOK_DEFAULT, paletteColors } from './palettes.js';
import { iconSvg } from '../../utils/icons.js';
import { syncNativeAppearance } from '../../services/native-experience.js';
import { landing, login as loginUrl, signup as signupUrl } from '../landing/links.js';

// O site público ainda tem os controles próprios de leitura (a landing será refeita depois).
const PUBLIC_LOOK_DEFAULT = Object.freeze({
  ...LOOK_DEFAULT,
  density: 'comfy',
  font: 'm',
  readable: false,
  highlightLinks: false,
});
const PUBLIC_FONT_SCALE = Object.freeze({ s: 0.9, m: 1, l: 1.15 });
const publicLook = { ...PUBLIC_LOOK_DEFAULT };
let accessibilityOpen = false;
let systemThemeQuery = null;

const icon = iconSvg;
const brandLogo = new URL('../../../../icons/favicon.svg', import.meta.url).href;
const themeLabels = { auto: 'automático', light: 'claro', dark: 'escuro' };
const nextTheme = { auto: 'light', light: 'dark', dark: 'auto' };
const themeAction = (mode) => `Alternar para tema ${themeLabels[nextTheme[mode]]}`;
const themeTooltip = (mode) => `Tema atual: ${themeLabels[mode]}. ${themeAction(mode)}`;
function setAccessibilityOpen(open) {
  accessibilityOpen = open;
}

export function renderPublicHeader({ authMode = '' } = {}) {
  const isLanding = !authMode;
  const publicNav = `
    <nav class="public-header-nav" aria-label="Navegação principal">
      <a href="${isLanding ? '#faq' : '/#faq'}">Perguntas</a>
    </nav>`;
  // Na landing, o relógio acompanha a hora de cada bloco do dia.
  const clock = isLanding ? '<span class="landing-clock" data-landing-clock aria-hidden="true">6h02</span>' : '';
  const accountAction = (mode, label) => {
    const isCurrentMode = authMode === mode;
    const action = authMode ? `data-account-mode="${mode}"` : `data-public-action="${mode}"`;
    const current = isCurrentMode ? 'aria-current="page" disabled' : '';
    // Na landing, Criar conta é o botão cheio do topo. Nas telas de entrada o botão cheio é o do formulário,
    // então os dois do topo ficam com contorno, sem disputar a atenção.
    const variant = mode === 'signup' && !authMode ? 'primary' : '';
    const accessibleLabel = mode === 'signup' ? 'Criar conta grátis' : 'Entrar';
    if (!authMode) {
      const href = isLanding
        ? mode === 'signup'
          ? signupUrl
          : loginUrl
        : mode === 'signup'
          ? '/criar-conta'
          : '/entrar';
      return `<a class="btn ${variant} public-account-action" href="${href}" data-public-action="${mode}"
        aria-label="${accessibleLabel}">${label}</a>`;
    }
    return `<button type="button"
      class="btn ${variant} public-account-action ${isCurrentMode ? 'is-current' : ''}" ${action}
      aria-label="${accessibleLabel}" ${current}>${label}</button>`;
  };
  const accountSignupLabel =
    '<span class="public-signup-label">Criar conta<span class="landing-header-free"> grátis</span></span>';
  return `
    <header class="topbar public-topbar ${authMode ? 'account-public-header' : ''}">
      <a class="brand public-brand-link" href="${isLanding ? landing : './'}" data-public-action="landing"
        aria-label="aurora., página inicial"><img class="public-brand-icon" src="${brandLogo}" alt="" aria-hidden="true"
        width="36" height="36"><span class="wordmark">aurora<span>.</span></span></a>
      ${clock}
      ${publicNav}
      <span class="header-actions public-header-actions">
        ${accountAction('login', 'Entrar')}
        ${accountAction('signup', accountSignupLabel)}
        <span class="public-header-tools" role="group" aria-label="Preferências da página">
          <button type="button" class="iconbtn theme-trigger" data-public-control="theme-cycle"
            aria-label="${themeAction(publicLook.mode)}"
            title="${themeTooltip(publicLook.mode)}">${icon(publicLook.mode === 'auto' ? 'monitor' : publicLook.mode === 'dark' ? 'sun' : 'moon', 20)}</button>
        </span>
      </span>
    </header>`;
}

// Troca de tema: tudo muda de uma vez, com um único esmaecimento da página.
// Sem isso, cada elemento anima a cor no seu próprio ritmo e o conteúdo
// passa por um meio-termo turvo e ilegível.
function applyPublicLook() {
  const root = document.documentElement;
  const previousTheme = root.getAttribute('data-theme');
  const nextTheme = publicLook.mode === 'auto' ? (systemThemeQuery?.matches ? 'dark' : 'light') : publicLook.mode;
  if (!previousTheme || previousTheme === nextTheme) {
    setPublicLook();
    return;
  }
  root.setAttribute('data-theme-switching', '');
  const release = () =>
    requestAnimationFrame(() => requestAnimationFrame(() => root.removeAttribute('data-theme-switching')));
  const reduceMotion = publicLook.reduceMotion || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!reduceMotion && typeof document.startViewTransition === 'function') {
    // O tema novo se abre num círculo a partir do botão de tema, sem misturar as duas versões.
    const origin =
      document.activeElement?.closest?.('[data-public-control]') || document.querySelector('.theme-trigger');
    const rect = origin?.getBoundingClientRect();
    const x = rect ? rect.left + rect.width / 2 : window.innerWidth;
    const y = rect ? rect.top + rect.height / 2 : 0;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    const transition = document.startViewTransition(setPublicLook);
    transition.ready
      .then(() =>
        root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 520, easing: 'cubic-bezier(.4, 0, .2, 1)', pseudoElement: '::view-transition-new(root)' },
        ),
      )
      .catch(() => {});
    transition.finished.finally(release);
  } else {
    setPublicLook();
    release();
  }
}

function setPublicLook() {
  const root = document.documentElement;
  const [primary, accent] = paletteColors('rose', publicLook);
  const effectiveMode = publicLook.mode === 'auto' ? (systemThemeQuery?.matches ? 'dark' : 'light') : publicLook.mode;
  root.style.setProperty('--p', primary);
  root.style.setProperty('--pd', accent);
  root.setAttribute('data-palette', 'rose');
  root.setAttribute('data-theme', effectiveMode);
  window.auroraManifestTheme?.setMode(publicLook.mode);
  root.setAttribute('data-density', publicLook.density);
  root.style.setProperty('--text-scale', String(PUBLIC_FONT_SCALE[publicLook.font] || 1));
  root.setAttribute('data-contrast', publicLook.contrast ? 'high' : 'normal');
  root.setAttribute('data-readable', String(publicLook.readable));
  root.setAttribute('data-links', publicLook.highlightLinks ? 'highlight' : 'normal');
  root.setAttribute('data-motion', publicLook.reduceMotion ? 'reduce' : 'normal');
  const themeColor = getComputedStyle(root).getPropertyValue('--bg').trim();
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    meta.content = themeColor;
  });
  syncNativeAppearance(effectiveMode);
  syncPublicControls();
}

export function syncPublicControls() {
  const trigger = document.getElementById('public-accessibility-trigger');
  const panel = document.getElementById('public-accessibility-panel');
  if (trigger) trigger.setAttribute('aria-expanded', String(accessibilityOpen));
  if (panel) {
    panel.hidden = !accessibilityOpen;
    panel.querySelectorAll('[data-public-control="mode"]').forEach((item) => {
      item.setAttribute('aria-pressed', String(item.dataset.value === publicLook.mode));
    });
    const pressed = {
      contrast: publicLook.contrast,
      readable: publicLook.readable,
      links: publicLook.highlightLinks,
      spacing: publicLook.density === 'comfy',
      motion: publicLook.reduceMotion,
    };
    Object.entries(pressed).forEach(([key, value]) => {
      const item = panel.querySelector(`[data-public-control="${key}"]`);
      if (!item) return;
      item.setAttribute('aria-pressed', String(value));
      const state = item.querySelector('.accessibility-state');
      if (state) state.textContent = value ? 'Ativado' : 'Desativado';
    });
    const fontIndex = ['s', 'm', 'l'].indexOf(publicLook.font);
    panel.querySelector('[data-step="-1"]').disabled = fontIndex <= 0;
    panel.querySelector('[data-step="1"]').disabled = fontIndex >= 2;
    panel.querySelector('[data-public-control="font-reset"]').disabled = publicLook.font === 'm';
  }
  const theme = document.querySelector('.public-header-actions [data-public-control="theme-cycle"]');
  if (theme) {
    theme.setAttribute('aria-label', themeAction(publicLook.mode));
    theme.title = themeTooltip(publicLook.mode);
    theme.innerHTML = icon(publicLook.mode === 'auto' ? 'monitor' : publicLook.mode === 'dark' ? 'sun' : 'moon', 20);
  }
}

export function initializePublicAppearance() {
  publicLook.mode = PUBLIC_LOOK_DEFAULT.mode;
  publicLook.density = PUBLIC_LOOK_DEFAULT.density;
  publicLook.font = PUBLIC_LOOK_DEFAULT.font;
  publicLook.contrast = PUBLIC_LOOK_DEFAULT.contrast;
  publicLook.readable = PUBLIC_LOOK_DEFAULT.readable;
  publicLook.highlightLinks = PUBLIC_LOOK_DEFAULT.highlightLinks;
  publicLook.reduceMotion = PUBLIC_LOOK_DEFAULT.reduceMotion;
  setAccessibilityOpen(false);
  if (!systemThemeQuery && typeof window.matchMedia === 'function') {
    systemThemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const updateSystemTheme = () => {
      if (publicLook.mode === 'auto') applyPublicLook();
    };
    if (systemThemeQuery.addEventListener) systemThemeQuery.addEventListener('change', updateSystemTheme);
    else systemThemeQuery.addListener(updateSystemTheme);
  }
  applyPublicLook();
}

export function handlePublicKeydown(event) {
  if (event.key !== 'Escape' || !accessibilityOpen) return false;
  event.preventDefault();
  setAccessibilityOpen(false);
  syncPublicControls();
  document.getElementById('public-accessibility-trigger')?.focus({ preventScroll: true });
  return true;
}

export function handlePublicControl(event, root) {
  const control = event.target instanceof Element ? event.target.closest('[data-public-control]') : null;
  if (!control || control.disabled) return false;
  event.preventDefault();

  switch (control.dataset.publicControl) {
    case 'refresh':
      window.location.reload();
      return true;
    case 'accessibility-toggle':
      setAccessibilityOpen(!accessibilityOpen);
      syncPublicControls();
      if (accessibilityOpen) document.getElementById('public-accessibility-trigger')?.focus({ preventScroll: true });
      return true;
    case 'accessibility-close':
      setAccessibilityOpen(false);
      syncPublicControls();
      document.getElementById('public-accessibility-trigger')?.focus({ preventScroll: true });
      return true;
    case 'theme-cycle':
      publicLook.mode = nextTheme[publicLook.mode];
      break;
    case 'mode':
      if (!['auto', 'light', 'dark'].includes(control.dataset.value)) return true;
      publicLook.mode = control.dataset.value;
      break;
    case 'font':
      publicLook.font = ['s', 'm', 'l'][
        Math.max(0, Math.min(2, ['s', 'm', 'l'].indexOf(publicLook.font) + Number(control.dataset.step)))
      ];
      break;
    case 'font-reset':
      publicLook.font = 'm';
      break;
    case 'contrast':
      publicLook.contrast = !publicLook.contrast;
      break;
    case 'readable':
      publicLook.readable = !publicLook.readable;
      break;
    case 'links':
      publicLook.highlightLinks = !publicLook.highlightLinks;
      break;
    case 'spacing':
      publicLook.density = publicLook.density === 'comfy' ? 'compact' : 'comfy';
      break;
    case 'motion':
      publicLook.reduceMotion = !publicLook.reduceMotion;
      break;
    case 'reset':
      Object.assign(publicLook, PUBLIC_LOOK_DEFAULT);
      break;
    default:
      return false;
  }
  applyPublicLook();
  const active = event.target instanceof Element ? event.target.closest('[data-public-control]') : null;
  if (active?.isConnected) active.focus();
  return true;
}
