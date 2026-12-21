import { setVoiceTone } from '../utils/voice.js';
import { $, $$, h, raw } from '../utils/dom.js';
import { morphHtml } from '../utils/dom-morph.js';

import { pk, today } from '../utils/dates.js';
import { routeFromLocation, routePathFor, settingsRootPath } from '../core/router.js';
import { feedbackPromptNextAt, isFeedbackPromptDue } from '../features/feedback/prompt.js';
import { initializeFaqDisclosure } from '../features/footer/view.js';
import { hasCurrentCycleDataConsent } from '../services/cycle-consent.js';
import { brl as formatBRL } from '../utils/currency.js';
import {
  animateCounters,
  animateProgressRings,
  captureCounters,
  captureProgressRings,
  prefersReducedMotion,
  slideTabContent,
} from '../utils/motion.js';
import { MAX_CYCLE_PERIOD_DAYS } from '../features/cycle/period.js';
import { HOME_AREA_COLORS } from '../features/home/personalization.js';
import { financePage } from '../features/finance/pages.js';
import { areaPageOf, openAreaPage } from '../features/area-pages.js';
import { habitIsSkipped } from '../features/habits/model.js';
import { appIconOk, darkAccentFor, normalizeThemeId, paletteColors } from '../features/appearance/palettes.js';
import { renderTaskRow } from '../features/planning/task-row.js';
import { homeBadgeCount } from '../features/home/day-summary.js';
import { syncNativeAppearance, updateAppIconBadge } from '../services/native-experience.js';
import { CYCLE_CONTRACEPTION_METHODS, CYCLE_TEST_RESULTS } from '../features/cycle/log.js';
import { CAT_ICONS, CATEGORY_ICON_LABELS, LIST_COLORS, PRIO } from './core.js';
import { CYC, CYC_ICON, CYC_OPTION_ICON, CYC_SHORT_LABEL, cycLabel } from './cycle.js';
import { closeBtn, dlgField, dlgWrap, profileSetupComplete, renderDialog } from './dialogs.js';
import { anticipationCandidates } from './finance-dialogs.js';
import { recById } from './finance-extras.js';
import { accById, accName, accountOptionLabel, isCredit } from './finance-view.js';
import { tick } from './global-events.js';
import { requestHabitsTemplate } from './habits.js';
import { habitCompletedFor } from './home.js';
import { accountDataReady, saveSlices, unsyncedIds } from './persistence.js';
import { toast } from './samples-backup.js';
import { ROUTES, SETTINGS_SECTIONS, settingsTabId } from './settings.js';
import {
  acquireActiveScrollLocks,
  areaAvailable,
  areaOn,
  expenseTitle,
  money,
  areaPageTitle,
  shell,
  updateDocumentTitle,
} from './shell.js';
import {
  accountSession,
  categoryMatch,
  catInfo,
  catNames,
  cycleDialogViews,
  cycleModulesPromise,
  financeDialogViews,
  financeModulesPromise,
  planningModulesPromise,
  planningViewBundle,
  profileAutosaveTimer,
  pwaUpdateAutoBlocked,
  registerStateHooks,
  renderedRoute,
  routeScrollPositions,
  S,
  saveProfileDraft,
  setCycleDialogViews,
  setCycleModulesPromise,
  setEstimatedCyclePhase,
  setFinanceDialogViews,
  setFinanceModulesPromise,
  setFinancePanelViews,
  setFinancePrivacyNotice,
  setPlanningModulesPromise,
  setPlanningViewBundle,
  setProfileAutosaveTimer,
  setRenderCycleView,
  setRenderedRoute,
  setRenderFinanceView,
  setSettingsModulesPromise,
  setSettingsViewBundle,
  settingsModulesPromise,
  settingsViewBundle,
  plannedTasks,
  settingsView,
  syncState,
  toastController,
  topCategoryNames,
  ui,
} from './state.js';
import { applyPwaUpdate, hasUnsavedPwaChanges, registerPwaSupport, renderPwaUpdateNotice } from './pwa-update.js';
import { describeDialogOpener, restoreDialogOpener } from './dialog-opener.js';
import { isScrollStrip, markScrollEdges, updateScrollEdge } from './scroll-edges.js';
import { skyForHour } from '../utils/sky.js';
export {
  applyPwaUpdate,
  registerPwaSupport,
  renderPwaUpdateNotice,
  describeDialogOpener,
  restoreDialogOpener,
  isScrollStrip,
  markScrollEdges,
  updateScrollEdge,
};

// Tarefas (reuso)
// Itens ainda não confirmados pela nuvem (ponto dourado): calculados uma vez por desenho da tela, em ui.unsynced.
export function taskRow(t, reviewNextWeek = false, homeNextStep = false, options = {}) {
  const safeOptions = options && typeof options === 'object' ? options : {};
  return renderTaskRow(t, reviewNextWeek, homeNextStep, {
    route: ui.route,
    sort: ui.filters.sort,
    hideTodayBadge: Boolean(safeOptions.hideTodayBadge),
    unsynced: Boolean(ui.unsynced?.tasks?.has(t.id)),
  });
}
export const prioOptions = (cur) =>
  Object.entries(PRIO).map(([k, v]) => h`<option value="${k}" ${k === cur ? raw('selected') : ''}>${v}</option>`);

// render principal
export function applyTheme(theme) {
  const settings = settingsView();
  const r = document.documentElement,
    L = settings.look,
    th = normalizeThemeId(theme || settings.theme, L),
    [p, pd] = paletteColors(th, L);
  const effectiveMode = L.mode === 'auto' ? (systemThemeQuery?.matches ? 'dark' : 'light') : L.mode;
  r.setAttribute('data-palette', th);
  // No escuro, uma cor muito fechada clareia o bastante para o destaque e o texto dos botões ficarem legíveis.
  r.style.setProperty('--p', effectiveMode === 'dark' ? darkAccentFor(p) : p);
  r.style.setProperty('--pd', pd);
  r.setAttribute('data-theme', effectiveMode);
  // A demonstração não grava nada no navegador, nem o tema.
  window.auroraManifestTheme?.setMode(L.mode, { persist: !ui.preview && !ui.demo });
  // As cores das áreas são fixas (cor + ícone próprios); a escolha antiga por área deixa de valer.
  HOME_AREA_COLORS.forEach(({ css }) => r.style.removeProperty(`--area-${css}`));
  // 1 é o tamanho de texto do celular ou do navegador; o ajuste multiplica a partir dele.
  r.style.setProperty('--text-scale', String(L.textScale || 1));
  r.removeAttribute('data-fs');
  r.removeAttribute('data-density');
  r.removeAttribute('data-readable');
  r.setAttribute('data-links', L.underlineLinks ? 'underline' : 'normal');
  syncAppIcon(L.appIcon);
  r.setAttribute('data-contrast', L.contrast ? 'high' : 'normal');
  r.setAttribute('data-motion', L.reduceMotion ? 'reduce' : 'normal');
  const themeColor = getComputedStyle(r).getPropertyValue('--bg').trim();
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    meta.content = themeColor;
  });
  syncNativeAppearance(effectiveMode);
}
// Cor da barra de status: a mesma do topo da tela (o tom do céu da hora sobre o fundo), para o fundo do app ir até a
// borda do iPhone sem uma faixa mais clara em cima.
function syncTopColor() {
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;width:0;height:0;color:var(--sky-top, var(--bg))';
  document.body.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  if (!color) return;
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    if (meta.content !== color) meta.content = color;
  });
}
const systemThemeQuery =
  typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
let headerScrollFrame = 0;
// Altura real do cabeçalho fixo (muda ao rolar); os títulos de dia das listas grudam logo abaixo dele.
// No computador o .topbar é o menu lateral (altura da tela); o que fica no topo é a faixa .header-actions.
function syncTopbarOffset() {
  const topbar = document.querySelector('.app > .topbar');
  if (!topbar) return;
  const bar = window.innerWidth >= 900 ? topbar.querySelector(':scope > .header-actions') || topbar : topbar;
  document.documentElement.style.setProperty('--topbar-stick', `${bar.offsetHeight}px`);
}
// O atributo no documento persiste quando o shell é renderizado novamente.
function syncHeaderScrollState() {
  if (headerScrollFrame) return;
  headerScrollFrame = requestAnimationFrame(() => {
    if (window.scrollY > 8) document.documentElement.setAttribute('data-scrolled', 'true');
    else document.documentElement.removeAttribute('data-scrolled');
    syncTopbarOffset();
    headerScrollFrame = 0;
  });
}
const MODE_NEXT = { auto: 'light', light: 'dark', dark: 'auto' },
  MODE_NAME = { auto: 'automático', light: 'claro', dark: 'escuro' };

export function cycleThemeMode() {
  setThemeMode(MODE_NEXT[settingsView().look.mode] || 'auto');
}
export function setThemeMode(mode) {
  if (!MODE_NAME[mode] || mode === settingsView().look.mode) return;
  const previousSettings = S.settings;
  S.settings = { ...S.settings, look: { ...S.settings.look, mode } };
  if (!saveSlices('settings')) {
    S.settings = previousSettings;
    render();
    return;
  }
  if (ui.settingsDraft) {
    ui.settingsDraftBase.look.mode = mode;
    ui.settingsDraft.look.mode = mode;
  }
  render();
}
export function accessibilityOption(id, action, label, description, pressed) {
  return h`<button type="button" id="${id}" class="accessibility-option" data-action="${action}"
    aria-pressed="${String(pressed)}"><span
    class="accessibility-option-copy"><b>${label}</b><small>${description}</small></span><span
    class="accessibility-state" aria-hidden="true">${pressed ? 'Ativado' : 'Desativado'}</span></button>`;
}
function cycleDataConsentGate() {
  return h`${areaPageTitle('ciclo', 'Ciclo')}
    <section class="card cycle-consent-card" aria-labelledby="cycle-consent-title">
      <h2 id="cycle-consent-title">Usar dados no Ciclo<i>?</i></h2>
      <p>O Ciclo pode guardar apenas os dados que você decidir registrar, como fluxo, sintomas, atividades, peso, medicações e o seu objetivo, como gravidez ou transição para a menopausa.</p>
      <p>Você pode retirar o consentimento depois. Nesse caso, o Ciclo fica bloqueado, mas seus registros não são apagados. Veja como excluir dados na <a
        href="/privacy.html" data-legal-document="privacy" target="_blank"
        rel="noopener noreferrer">Política de Privacidade</a>.</p>
      <form class="cycle-consent-form" data-form="cycle-data-consent">
        <label class="cycle-consent-check"><input type="checkbox" name="cycleConsent"
          required ${ui.cycleConsentBusy ? raw('disabled') : ''}><span>Permito que o Aurora use esses dados no Ciclo.</span></label>
        <p class="notice warn" role="alert" ${ui.cycleConsentError ? '' : raw('hidden')}>${ui.cycleConsentError}</p>
        <div class="row cycle-consent-actions"><button class="btn primary"
          type="submit" ${ui.cycleConsentBusy ? raw('disabled aria-busy="true"') : ''}>${ui.cycleConsentBusy ? 'Registrando…' : 'Concordar e abrir Ciclo'}</button><a
          class="btn back" href="/inicio">Agora não</a></div>
      </form>
    </section>`;
}
// Itens de lista quebram linha; sem field-sizing no navegador, a altura é ajustada aqui.
const SIZES_FIELDS = typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content');
function fitListItemFields(root) {
  if (SIZES_FIELDS) return;
  root.querySelectorAll('textarea.list-item-input').forEach((field) => {
    if (!field.offsetParent) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
  });
}

export function render() {
  if (!accountDataReady()) return;
  if (!ui.preview && !S.settings.prefs.sample) {
    const day = today();
    void updateAppIconBadge(
      homeBadgeCount({
        tasks: plannedTasks(),
        habits: S.habits,
        day,
        weekday: pk(day).getDay(),
        habitsEnabled: areaOn('habits'),
        isComplete: habitCompletedFor,
        isSkipped: (habit, targetDay) => habitIsSkipped(habit, targetDay, targetDay),
      }),
    );
  }
  maybeShowFeedbackPrompt();
  // Quem marcou "Homem" no perfil não tem Ciclo: um link antigo para /ciclo cai no Início.
  if (ui.route === 'ciclo' && !areaAvailable('cycle')) {
    ui.route = 'inicio';
    history.replaceState(history.state, '', routePathFor('inicio'));
  }
  const routeChanged = renderedRoute !== null && renderedRoute !== ui.route;
  syncAreaPageAddress();
  const reducedMotion = prefersReducedMotion(settingsView().look.reduceMotion);
  if (routeChanged && !reducedMotion && typeof document.startViewTransition === 'function') {
    // A barra de baixo fica sólida e parada só durante a troca (ver is-route-changing em screens.css).
    const root = document.documentElement;
    root.classList.add('is-route-changing');
    const transition = document.startViewTransition(() => renderApp(true, true));
    transition.ready.catch(() => {});
    transition.updateCallbackDone.catch(() => {});
    transition.finished.catch(() => {}).finally(() => root.classList.remove('is-route-changing'));
    return;
  }
  renderApp(routeChanged, false);
}

// Planejar e Cuidados: muita ação muda de página só pelo estado (busca, atalhos, "ver no calendário").
// Aqui o endereço acompanha, para o Voltar do celular levar à página anterior.
let readingRoute = false;
function syncAreaPageAddress() {
  const page = areaPageOf(ui.route, ui);
  if (!page || ui.dlg || !ui.booted) return;
  const here = routeFromLocation(location, new Set(Object.keys(ROUTES)));
  if (here.route !== ui.route) return;
  const params = new URLSearchParams(location.search);
  if ((params.get('tela') || areaPageOf(ui.route, {}).id) === page.id) return;
  params.set('tela', page.id);
  ['revisao', 'aba'].forEach((key) => params.delete(key));
  const destination = `${location.pathname}?${params}`;
  if (readingRoute) history.replaceState(history.state, '', destination);
  else pushRouteEntry(destination);
  const next = routeFromLocation(location, new Set(Object.keys(ROUTES)));
  activeRouteLocationKey = `${next.route}?${next.query}`;
  if (!readingRoute) requestAnimationFrame(() => window.scrollTo(0, 0));
}

function maybeShowFeedbackPrompt() {
  if (ui.feedbackPromptVisible) return;
  if (ui.feedbackPromptScheduleAttempted) {
    if (syncState.pending.size || syncState.failed.size || ui.persistFailed.size) return;
    ui.feedbackPromptScheduleAttempted = false;
  }
  if (
    ui.preview ||
    !accountSession ||
    ui.route !== 'inicio' ||
    !profileSetupComplete() ||
    S.settings.prefs.sample ||
    ui.dlg ||
    ui.profileDraft ||
    ui.profileSaving ||
    ui.settingsDraft ||
    ui.settingsSaving ||
    ui.persistBlocked.has('settings') ||
    ui.persistFailed.size ||
    syncState.pending.size ||
    syncState.failed.size ||
    navigator.onLine === false
  )
    return;

  const now = Date.now();
  const previousNextAt = S.settings.prefs.feedbackPromptNextAt;
  const nextAtMs = typeof previousNextAt === 'string' ? Date.parse(previousNextAt) : NaN;
  const hasNextAt = Number.isFinite(nextAtMs);
  if (hasNextAt && !isFeedbackPromptDue(previousNextAt, now)) return;

  ui.feedbackPromptScheduleAttempted = true;
  S.settings.prefs.feedbackPromptNextAt = feedbackPromptNextAt(now);
  if (!saveSlices('settings')) {
    S.settings.prefs.feedbackPromptNextAt = previousNextAt;
    return;
  }
  if (hasNextAt) ui.feedbackPromptVisible = true;
}

/* Esqueleto de página: aparece se uma área carregada sob demanda demorar, no lugar de uma tela parada. */
const ROUTE_SKELETON_HTML = `<div class="skeleton-page" role="status" aria-live="polite"><span
  class="sr">Carregando…</span><div aria-hidden="true">
  <div class="skeleton-card"><span class="skeleton skeleton-title"></span><span
    class="skeleton skeleton-line-lg"></span><span class="skeleton skeleton-line-md"></span></div>
  <div class="skeleton-card"><span class="skeleton skeleton-line-sm"></span><span
    class="skeleton skeleton-block"></span><span class="skeleton skeleton-block"></span></div>
  <div class="skeleton-card"><span class="skeleton skeleton-line-md"></span><span
    class="skeleton skeleton-block"></span></div>
</div></div>`;
function scheduleRouteSkeleton(delay = 120) {
  const timer = setTimeout(() => {
    const main = document.querySelector('.app > .main');
    if (!main || main.dataset.skeleton) return;
    main.dataset.skeleton = 'true';
    main.setAttribute('aria-busy', 'true');
    main.innerHTML = ROUTE_SKELETON_HTML;
  }, delay);
  return () => {
    clearTimeout(timer);
    return Boolean(document.querySelector('.app > .main[data-skeleton]'));
  };
}
// Parte do dia para o céu do topo das telas (madrugada, manhã, tarde, noite).
function dayPart(hour) {
  if (hour < 5) return 'madrugada';
  if (hour < 12) return 'manha';
  if (hour < 18) return 'tarde';
  return 'noite';
}
function renderApp(routeChanged, viewTransition) {
  if (!$('#app')) return;
  acquireActiveScrollLocks();
  const scrollLocked = document.documentElement.hasAttribute('data-scroll-locked');
  const preservedScroll = !routeChanged && !ui.dlg && !scrollLocked ? { x: window.scrollX, y: window.scrollY } : null;
  ui.dirty = false;
  ui.unsynced = {
    tasks: unsyncedIds('tasks', S.tasks),
    finance: unsyncedIds('finance', S.finance?.tx),
    habits: unsyncedIds('habits', S.habits),
  };
  setVoiceTone(settingsView().look.voice);
  applyTheme();
  document.documentElement.dataset.daypart = dayPart(new Date().getHours());
  // O app inteiro usa as cores do céu da hora, como a landing e as telas de conta.
  document.documentElement.dataset.daySky = skyForHour(new Date().getHours());
  // A rota na raiz deixa o CSS reagir à tela aberta (o "+" flutuante some no Início
  // e a barra inferior vira pílula por lá).
  document.documentElement.dataset.route = ui.route;
  document.querySelectorAll('#app details[id^="d-"]').forEach((details) => {
    ui.openDetails[details.id.slice(2)] = details.open;
  });
  const keep = {};
  $$('[data-keep]').forEach((el) => {
    if (el.id) keep[el.id] = el.type === 'checkbox' ? el.checked : el.value;
  });
  const active = document.activeElement;
  const af = active && active.id;
  if (ui.dlg && !$('#dlg') && !ui.lastFocus) ui.lastFocus = describeDialogOpener(active);
  const needsCycleConsent =
    ui.route === 'ciclo' && !ui.preview && areaOn('cycle') && !hasCurrentCycleDataConsent(accountSession?.user);
  const page = needsCycleConsent ? cycleDataConsentGate() : (ROUTES[ui.route] || ROUTES.inicio)();
  const app = $('#app');
  const previousProgressRings = routeChanged ? [] : captureProgressRings(app);
  const previousCounters = routeChanged ? [] : captureCounters(app);
  morphHtml(app, shell(page).s);
  if (!routeChanged) animateProgressRings(app, previousProgressRings);
  if (!routeChanged) slideTabContent(app);
  animateCounters(app, previousCounters, formatBRL, ui.route);
  initializeFaqDisclosure(app);
  fitListItemFields(app);
  markScrollEdges(app);
  syncTopColor();
  if (routeChanged && !viewTransition) {
    const main = app.querySelector('.main');
    if (main) {
      main.classList.remove('route-enter');
      void main.offsetWidth;
      main.classList.add('route-enter');
    }
  }
  setRenderedRoute(ui.route);
  updateDocumentTitle();
  for (const [id, v] of Object.entries(keep)) {
    const el = document.getElementById(id);
    if (el) {
      if (el.type === 'checkbox') el.checked = v;
      else el.value = v;
    }
  }
  if (af && keep[af] !== undefined) {
    const el = document.getElementById(af);
    if (el) {
      el.focus({ preventScroll: true });
      try {
        el.setSelectionRange(el.value.length, el.value.length);
      } catch (e) {
        /* tipo sem seleção */
      }
    }
  }
  const dc = $('.dchip.on');
  if (dc && dc.parentElement) {
    const sx = dc.parentElement;
    sx.scrollLeft = dc.offsetLeft - sx.clientWidth / 2 + dc.offsetWidth / 2;
  }
  $$('.habit-year-grid').forEach((grid) => {
    grid.scrollLeft = grid.scrollWidth;
  });
  renderDialog();
  syncCaptureFabToNav();
  $('#app').inert = Boolean(ui.dlg);
  renderToast();
  renderPwaUpdateNotice();
  if (ui.pwaUpdateAvailable && !pwaUpdateAutoBlocked && !hasUnsavedPwaChanges()) {
    void applyPwaUpdate({ automatic: true });
  }
  if (
    preservedScroll &&
    !ui.dlg &&
    !document.documentElement.hasAttribute('data-scroll-locked') &&
    (window.scrollX !== preservedScroll.x || window.scrollY !== preservedScroll.y)
  ) {
    window.scrollTo({ left: preservedScroll.x, top: preservedScroll.y, behavior: 'instant' });
  }
  tick();
}
// Ícone da tela de início escolhido em Ajustes. O iPhone lê o apple-touch-icon na hora de adicionar à tela de início.
function syncAppIcon(appIcon) {
  const key = appIconOk(appIcon) ? appIcon : 'creme';
  const href = key === 'creme' ? '/icons/apple-touch-icon.png' : `/icons/apple-touch-icon-${key}.png`;
  document.querySelectorAll('link[rel="apple-touch-icon"]').forEach((link) => {
    if (link.getAttribute('href') !== href) link.setAttribute('href', href);
  });
}
// O "+" fica no meio da barra de baixo. A altura dela muda com a área segura do iPhone e com o
// tamanho do texto, então a posição vem da barra de verdade, não de uma conta fixa no CSS.
export function syncCaptureFabToNav() {
  const navEl = document.querySelector('.app > .topbar > .nav');
  const root = document.documentElement;
  if (!navEl || window.innerWidth >= 900) {
    root.style.removeProperty('--fab-nav-bottom');
    return;
  }
  const rect = navEl.getBoundingClientRect();
  if (!rect.height) return;
  const style = getComputedStyle(navEl);
  const contentBottom = rect.bottom - parseFloat(style.paddingBottom || '0');
  const middle = (rect.top + parseFloat(style.paddingTop || '0') + contentBottom) / 2;
  root.style.setProperty('--fab-nav-bottom', `${Math.max(8, Math.round(window.innerHeight - middle - 24))}px`);
}

export function renderToast() {
  toastController.render();
}
export function resetSettingsTabBeforeLeaving() {
  const path = settingsRootPath(location);
  if (!path) return;
  history.replaceState(null, '', path);
  const url = new URL(path, location.href);
  activeRouteLocationKey = `config?${url.search.slice(1)}`;
}
let routeRenderFrame = null;
let activeRouteLocationKey = null;
function scheduleRouteRender() {
  if (routeRenderFrame !== null) return;
  routeRenderFrame = requestAnimationFrame(() => {
    routeRenderFrame = null;
    onRoute();
  });
}
function hasUnsavedSettingsChanges() {
  return Boolean(ui.profileDraft);
}
async function savePendingProfileDraft() {
  if (!hasUnsavedSettingsChanges()) return true;
  clearTimeout(profileAutosaveTimer);
  setProfileAutosaveTimer(null);
  return await saveProfileDraft();
}
// Uma janela aberta guarda uma entrada no histórico, para o Voltar do celular fechá-la. Se a janela já foi fechada
// para ir a outra tela (menu Mais, Perfil e ajustes, busca), a nova tela toma o lugar dessa entrada. Antes, a janela
// fechava com history.back() e logo depois a tela nova entrava; o Safari voltava por cima dela e Ajustes não abria.
function pushRouteEntry(destination) {
  if (!ui.dlg && history.state?.auroraDialog === true) history.replaceState(null, '', destination);
  else history.pushState(null, '', destination);
}
export function nav(route) {
  const requestedPath = route.startsWith('/') ? route : routePathFor(route);
  const requestedUrl = new URL(requestedPath, location.href);
  const nextRoute = routeFromLocation(requestedUrl, new Set(Object.keys(ROUTES))).route;
  if (ui.route === 'config' && nextRoute !== 'config') resetSettingsTabBeforeLeaving();
  const destinationUrl = new URL(requestedPath, location.href);
  const preservedParams = new URLSearchParams(location.search);
  ['section', 'weight', 'etapa', 'revisao', 'tela'].forEach((key) => preservedParams.delete(key));
  new URLSearchParams(destinationUrl.search).forEach((value, key) => preservedParams.set(key, value));
  // Quem navega para Planejar ou Cuidados sem dizer a página abre a que está no estado.
  const statePage = areaPageOf(nextRoute, ui);
  if (statePage && !['tela', 'revisao', 'aba'].some((key) => preservedParams.has(key)))
    preservedParams.set('tela', statePage.id);
  destinationUrl.search = preservedParams.toString();
  const destination = `${destinationUrl.pathname}${destinationUrl.search}${destinationUrl.hash}`;
  const currentPath = `${location.pathname}${location.search}`;
  const nextPath = `${destinationUrl.pathname}${destinationUrl.search}`;
  if (hasUnsavedSettingsChanges() && nextRoute !== ui.route) {
    void savePendingProfileDraft().then((saved) => {
      if (!saved) return;
      pushRouteEntry(destination);
      onRoute();
    });
    return;
  }
  if (currentPath !== nextPath) {
    pushRouteEntry(destination);
    onRoute();
    return;
  }
  scheduleRouteRender();
}
function focusRouteTarget(id) {
  const target = document.getElementById(id);
  if (!target) return;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'start' });
}
function loadFinanceModules() {
  if (financeDialogViews) return Promise.resolve();
  setFinanceModulesPromise(
    financeModulesPromise ||
      Promise.all([
        import('../features/finance/dialogs.js'),
        import('../features/finance/view.js'),
        import('./finance-view-accounts.js'),
        import('./finance-view-planning.js'),
        import('./finance-view-reports.js'),
      ])
        .then(([dialogs, view, accounts, planning, reports]) => {
          setFinanceDialogViews(
            dialogs.createFinanceDialogViews({
              ui,
              S,
              catNames,
              topCategoryNames,
              categoryMatch,
              CAT_ICONS,
              CATEGORY_ICON_LABELS,
              LIST_COLORS,
              accountOptionLabel,
              accById,
              isCredit,
              expenseTitle,
              categoryInfo: catInfo,
              recById: (...args) => recById(...args),
              today,
              dlgWrap,
              dlgField,
              closeBtn,
              anticipationCandidates,
              money,
              accName,
            }),
          );
          setFinancePrivacyNotice(view.financePrivacyNotice);
          setRenderFinanceView(view.renderFinanceView);
          setFinancePanelViews({
            contas: accounts.finContas,
            cartoes: accounts.finCartoes,
            cardsSummary: accounts.finCardsSummary,
            meiEntry: accounts.finMeiEntry,
            orcamento: planning.finOrcamento,
            limites: planning.finLimites,
            objetivos: planning.finObjetivos,
            fixos: planning.finFixos,
            relatorios: reports.finRel,
            das: reports.finMeiCard ? () => reports.finMeiCard(Number(today().slice(0, 4))) : null,
          });
        })
        .catch((error) => {
          setFinanceModulesPromise(null);
          throw error;
        }),
  );
  return financeModulesPromise;
}
function loadPlanningModules() {
  if (planningViewBundle) return Promise.resolve();
  setPlanningModulesPromise(
    planningModulesPromise ||
      import('../features/planning/view.js')
        .then((view) => {
          setPlanningViewBundle({
            renderAnnualPlanView: view.renderAnnualPlanView,
            renderGoogleCalendarPlanPanel: view.renderGoogleCalendarPlanPanel,
            renderPlanningView: view.renderPlanningView,
            renderTaskCalendar: view.renderTaskCalendar,
          });
        })
        .catch((error) => {
          setPlanningModulesPromise(null);
          throw error;
        }),
  );
  return planningModulesPromise;
}
function loadSettingsModules() {
  if (settingsViewBundle) return Promise.resolve();
  setSettingsModulesPromise(
    settingsModulesPromise ||
      Promise.all([
        import('../features/settings/view.js'),
        import('./settings-appearance.js'),
        import('./settings-home.js'),
      ])
        .then(([view, appearance, home]) => {
          setSettingsViewBundle({
            renderSettingsView: view.renderSettingsView,
            mentalHealthSection: view.mentalHealthSection,
            aparencia: appearance.aparencia,
            rotina: appearance.rotina,
            homeSettings: home.homeSettings,
            areasNavigationSettings: home.areasNavigationSettings,
          });
        })
        .catch((error) => {
          setSettingsModulesPromise(null);
          throw error;
        }),
  );
  return settingsModulesPromise;
}
function loadCycleModules() {
  if (cycleDialogViews) return Promise.resolve();
  setCycleModulesPromise(
    cycleModulesPromise ||
      Promise.all([
        import('../features/cycle/phases.js'),
        import('../features/cycle/dialogs.js'),
        import('../features/cycle/view.js'),
      ])
        .then(([phases, dialogs, view]) => {
          setEstimatedCyclePhase(phases.estimatedCyclePhase);
          setRenderCycleView(view.renderCycleView);
          setCycleDialogViews(
            dialogs.createCycleDialogViews({
              ui,
              CYC,
              CYC_ICON,
              CYC_OPTION_ICON,
              CYC_SHORT_LABEL,
              CYCLE_CONTRACEPTION_METHODS,
              CYCLE_TEST_RESULTS,
              cycLabel,
              dlgWrap,
              closeBtn,
              dlgField,
              today,
              MAX_CYCLE_PERIOD_DAYS,
            }),
          );
        })
        .catch((error) => {
          setCycleModulesPromise(null);
          throw error;
        }),
  );
  return cycleModulesPromise;
}
export function preloadInitialRouteModule() {
  const route = routeFromLocation(location, new Set(Object.keys(ROUTES))).route;
  if (route === 'planejar') {
    void loadPlanningModules().catch((error) => {
      console.warn('Aurora: não foi possível antecipar o carregamento de Planejar.', error);
    });
  } else if (route === 'config') {
    void loadSettingsModules().catch((error) => {
      console.warn('Aurora: não foi possível antecipar o carregamento de Ajustes.', error);
    });
  } else if (route === 'financas') {
    void loadFinanceModules().catch((error) => {
      console.warn('Aurora: não foi possível antecipar o carregamento de Finanças.', error);
    });
  } else if (route === 'ciclo') {
    void loadCycleModules().catch((error) => {
      console.warn('Aurora: não foi possível antecipar o carregamento de Ciclo.', error);
    });
  } else if (route === 'habitos') {
    requestHabitsTemplate();
  }
}
export function preloadEnabledRouteModules() {
  const preload = () => {
    if (!accountSession || navigator.onLine === false) return;
    void loadPlanningModules().catch((error) => {
      console.warn('Aurora: não foi possível preparar Planejar para a próxima navegação.', error);
    });
    void loadSettingsModules().catch((error) => {
      console.warn('Aurora: não foi possível preparar Ajustes para a próxima navegação.', error);
    });
    if (areaOn('finances')) {
      void loadFinanceModules().catch((error) => {
        console.warn('Aurora: não foi possível preparar Finanças para a próxima navegação.', error);
      });
    }
    if (areaOn('cycle')) {
      void loadCycleModules().catch((error) => {
        console.warn('Aurora: não foi possível preparar Ciclo para a próxima navegação.', error);
      });
    }
    if (areaOn('habits')) requestHabitsTemplate();
  };
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(preload, { timeout: 1500 });
  } else {
    window.setTimeout(preload, 300);
  }
}
export function openFinanceQuickAction(action) {
  ui.quickActionsOpen = false;
  if (financeDialogViews) {
    action();
    return;
  }
  const opener = ui.lastFocus;
  render();
  void loadFinanceModules().then(
    () => {
      ui.lastFocus = opener;
      action();
    },
    (error) => {
      console.error('Aurora: não foi possível carregar as ações de Finanças.', error);
      toast('Não foi possível carregar Finanças. Atualize a página e tente novamente.', 'error');
    },
  );
}
export function onRoute() {
  if (!accountDataReady()) return;
  const wasBooted = ui.booted;
  const previousRoute = ui.route;
  const previousScroll = window.scrollY;
  ui.quickActionsOpen = false;
  const fallbackRoute = document.querySelector('meta[name="aurora-route"]')?.content || 'inicio';
  const resolved = routeFromLocation(location, new Set(Object.keys(ROUTES)), fallbackRoute);
  if (resolved.route === 'ciclo' && !cycleDialogViews) {
    const stopSkeleton = scheduleRouteSkeleton();
    void loadCycleModules()
      .then(() => {
        stopSkeleton();
        if (routeFromLocation(location, new Set(Object.keys(ROUTES))).route === 'ciclo') onRoute();
      })
      .catch((error) => {
        if (stopSkeleton()) render();
        console.error('Aurora: não foi possível carregar a área de Ciclo.', error);
        history.replaceState(null, '', '/inicio');
        toast('Não foi possível carregar Ciclo. Atualize a página e tente novamente.', 'error');
      });
    return;
  }
  if (resolved.route === 'planejar' && !planningViewBundle) {
    const stopSkeleton = scheduleRouteSkeleton();
    void loadPlanningModules()
      .then(() => {
        stopSkeleton();
        if (routeFromLocation(location, new Set(Object.keys(ROUTES))).route === 'planejar') onRoute();
      })
      .catch((error) => {
        if (stopSkeleton()) render();
        console.error('Aurora: não foi possível carregar a área de Planejar.', error);
        history.replaceState(null, '', '/inicio');
        toast('Não foi possível carregar Planejar. Atualize a página e tente novamente.', 'error');
      });
    return;
  }
  if (resolved.route === 'config' && !settingsViewBundle) {
    const stopSkeleton = scheduleRouteSkeleton();
    void loadSettingsModules()
      .then(() => {
        stopSkeleton();
        if (routeFromLocation(location, new Set(Object.keys(ROUTES))).route === 'config') onRoute();
      })
      .catch((error) => {
        if (stopSkeleton()) render();
        console.error('Aurora: não foi possível carregar os Ajustes.', error);
        history.replaceState(null, '', '/inicio');
        toast('Não foi possível carregar Ajustes. Atualize a página e tente novamente.', 'error');
      });
    return;
  }
  if (resolved.route === 'financas' && !financeDialogViews) {
    const stopSkeleton = scheduleRouteSkeleton();
    void loadFinanceModules()
      .then(() => {
        stopSkeleton();
        if (routeFromLocation(location, new Set(Object.keys(ROUTES))).route === 'financas') onRoute();
      })
      .catch((error) => {
        if (stopSkeleton()) render();
        console.error('Aurora: não foi possível carregar a área de Finanças.', error);
        history.replaceState(null, '', '/inicio');
        toast('Não foi possível carregar Finanças. Atualize a página e tente novamente.', 'error');
      });
    return;
  }
  if (resolved.replacePath) history.replaceState(null, '', resolved.replacePath);
  if (wasBooted && previousRoute === 'config' && resolved.route !== 'config' && hasUnsavedSettingsChanges()) {
    const destination = `${location.pathname}${location.search}${location.hash}`;
    history.replaceState(history.state, '', routePathFor(`config?section=${encodeURIComponent(ui.settingsTab)}`));
    void savePendingProfileDraft().then((saved) => {
      if (!saved) return;
      history.replaceState(history.state, '', destination);
      onRoute();
    });
    return;
  }
  const routeLocationKey = `${resolved.route}?${resolved.query}`;
  if (wasBooted && routeLocationKey === activeRouteLocationKey) return;
  activeRouteLocationKey = routeLocationKey;
  ui.booted = true;
  const { query } = resolved;
  ui.route = resolved.route;
  if (ui.route === 'planejar' && new URLSearchParams(query).get('revisao') === 'semana') {
    ui.planView = 'historico';
  } else if (ui.route === 'planejar' && new URLSearchParams(query).get('aba') === 'dia') {
    ui.planView = 'hoje';
  }
  const routeChanged = wasBooted && previousRoute !== ui.route;
  // Finanças sempre abre no mês atual: a escolha das setas vale só dentro da visita; ao sair e
  // voltar, o Resumo recomeça no mês corrente (não fica preso num mês tocado antes por engano).
  if (routeChanged && ui.route === 'financas') ui.finMonth = '';
  // A página de Finanças vem do endereço: assim o Voltar do celular sai do Extrato para o Resumo.
  const previousPage = ui.finTab;
  if (ui.route === 'financas') ui.finTab = financePage(new URLSearchParams(query).get('tela'));
  const previousAreaPage = previousRoute === ui.route ? areaPageOf(ui.route, ui)?.id : '';
  const requestedPage = new URLSearchParams(query).get('tela');
  if (requestedPage) openAreaPage(ui.route, ui, requestedPage);
  else if (wasBooted && !routeChanged && !/(^|&)(revisao|aba)=/.test(query)) openAreaPage(ui.route, ui, '');
  const pageChanged =
    wasBooted &&
    !routeChanged &&
    (ui.route === 'financas' ? previousPage !== ui.finTab : previousAreaPage !== areaPageOf(ui.route, ui)?.id);
  if (routeChanged) routeScrollPositions.set(previousRoute, previousScroll);
  const targetFocus = new URLSearchParams(query).has('weight') ? 'pk' : null;
  const requestedSettingsTab = settingsTabId(new URLSearchParams(query).get('section'));
  ui.settingsMenuOpen = false;
  if (ui.route === 'config') {
    ui.settingsTab = SETTINGS_SECTIONS.some(([id]) => id === requestedSettingsTab) ? requestedSettingsTab : '';
  }
  readingRoute = true;
  try {
    render();
  } catch (error) {
    // A troca de rota já trocou a URL: sem isto a tela fica parada na anterior, sem erro visível.
    console.error('Aurora: a tela não montou; recarregando para tentar de novo.', error);
    let jáRecarregou = false;
    try {
      jáRecarregou = sessionStorage.getItem('aurora:route-fallback') === location.href;
      if (!jáRecarregou) sessionStorage.setItem('aurora:route-fallback', location.href);
    } catch {
      jáRecarregou = true;
    }
    if (!jáRecarregou) {
      location.assign(location.href);
      return;
    }
    throw error;
  } finally {
    readingRoute = false;
  }
  try {
    sessionStorage.removeItem('aurora:route-fallback');
  } catch {
    /* armazenamento indisponível */
  }
  if (resolved.scrollTarget) requestAnimationFrame(() => focusRouteTarget(resolved.scrollTarget));
  if (targetFocus) {
    requestAnimationFrame(() => {
      const el = document.getElementById(targetFocus);
      if (el) {
        el.focus();
        try {
          el.setSelectionRange(el.value.length, el.value.length);
        } catch (e) {
          /* tipo sem seleção */
        }
      }
    });
  }
  if (routeChanged || pageChanged) {
    requestAnimationFrame(() => {
      const heading = $('#app .main h1:not(.sr)');
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
      window.scrollTo(0, 0);
      syncHeaderScrollState();
    });
  }
}
export function setActiveRouteLocationKey(value) {
  activeRouteLocationKey = value;
  return value;
}

export function registerRender() {
  registerStateHooks({ render });
  window.addEventListener('scroll', syncHeaderScrollState, { passive: true });
  document.addEventListener('transitionend', (event) => {
    if (event.target instanceof Element && event.target.matches('.app > .topbar')) syncTopbarOffset();
  });
  syncHeaderScrollState();
  if (systemThemeQuery) {
    const updateSystemTheme = () => {
      // O botão de tema do topo mostra o tema que está na tela, então redesenha junto.
      if (settingsView().look.mode === 'auto') {
        applyTheme();
        render();
      }
    };
    if (typeof systemThemeQuery.addEventListener === 'function')
      systemThemeQuery.addEventListener('change', updateSystemTheme);
    else systemThemeQuery.addListener(updateSystemTheme);
  }
  document.addEventListener(
    'click',
    (event) => {
      if (
        ui.route !== 'config' ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element)
      )
        return;
      const link = event.target.closest('a[href^="/"]');
      if (!link || (link.target && link.target !== '_self')) return;
      const targetRoute = routeFromLocation(new URL(link.href), new Set(Object.keys(ROUTES))).route;
      if (targetRoute !== 'config') {
        resetSettingsTabBeforeLeaving();
      }
    },
    true,
  );
  document.addEventListener(
    'click',
    (event) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element)
      )
        return;
      const link = event.target.closest('a[href^="/"]');
      if (!link || link.dataset.action || link.download || (link.target && link.target !== '_self')) return;
      // Criar conta e sair da demonstração recarregam a página, fora do app em memória.
      if (link.dataset.demoExit !== undefined) return;
      const destinationUrl = new URL(link.href);
      if (destinationUrl.origin !== location.origin) return;
      event.preventDefault();
      nav(`${destinationUrl.pathname}${destinationUrl.search}${destinationUrl.hash}`);
    },
    true,
  );
}
