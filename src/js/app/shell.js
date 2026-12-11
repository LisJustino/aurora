import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { brandMarkSvg } from '../utils/brand-mark.js';
import { brl as formatBRL } from '../utils/currency.js';
import { MESES_L, addDays, fullDayLabel, today } from '../utils/dates.js';
import { reviewHighlights } from '../features/planning/review-highlights.js';
import { renderWeekSuns, weekRangeLabel, weekStripDays } from '../features/planning/week-strip.js';
import { emptyState } from '../utils/empty-state.js';
import { lockPageScroll } from '../utils/scroll-lock.js';
import { routePathFor } from '../core/router.js';
import { renderFeedbackPrompt } from '../features/feedback/prompt.js';
import { renderLegalDialog } from '../features/footer/view.js';
import { CONTACT_EMAIL } from '../features/footer/suggestions.js';
import { normalizeProfileAppearance, timeBasedGreeting } from '../features/profile/model.js';
import { hiddenMenuIdsFor, isAreaAvailable, isAreaOn } from '../features/cycle/access.js';
import { habitIsSkipped, isWaterHabit } from '../features/habits/model.js';
import { waterGoalForHabit, waterGoalReached, waterMlForDay } from '../features/habits/water-goal.js';
import { PALETTES } from '../features/appearance/palettes.js';
import { MENU_ITEMS, normalizeVisibleMenuItems, orderMenuItems } from '../features/navigation/menu.js';
import { weekDays, weeklyReview } from '../features/planning/week.js';
import { monthBudgetProgress, weekSpending } from '../features/planning/week-finance.js';
import { renderWeeklyReviewView } from '../features/planning/review-view.js';
import { triggerHapticFeedback } from '../services/native-experience.js';
import { formatClock, pomodoroLeft, pomodoroModes } from '../features/pomodoro/timer.js';

import { closeBtn, dlgClose, dlgOpen, releaseDialogScroll, setReleaseDialogScroll } from './dialogs.js';
import { upcomingDueItems } from './finance-view.js';
import { habitCompletedFor } from './home.js';
import { Persist } from './persistence.js';
import { headerThemeBtn, modeBtn, taskRow } from './render.js';
import { toast } from './samples-backup.js';
import { accountSession, plannedTasks, S, syncState, ui, updateSettingsDraft, weekStartDay } from './state.js';
import { finStartDay, thisFinMonth } from './finance-period.js';

/* Ícones: src/js/utils/icons.js */
export const brandIcon = (size = 40) => raw(brandMarkSvg({ size }));

// Casca, roteamento e componentes comuns
const ROUTE_TITLES = {
  inicio: 'Início',
  planejar: 'Planejar',
  financas: 'Finanças',
  ciclo: 'Ciclo',
  habitos: 'Hábitos',
  config: 'Ajustes',
};
export const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const brl = (cents) => (ui.route === 'financas' && ui.financeValuesHidden ? '••••' : formatBRL(cents));
export const money = (cents) =>
  ui.route === 'financas' && ui.financeValuesHidden
    ? h`<span class="money" aria-label="Valor oculto">••••</span>`
    : h`<span class="money">${formatBRL(cents)}</span>`;
export const expenseTitle = (name) =>
  String(name ?? '').replace(/^(\s*\p{L})/u, (first) => first.toLocaleUpperCase('pt-BR'));
export const tabLabel = (label) => h`<span class="tab-label-group"><span class="tab-label">${label}</span></span>`;
const brandLink = h`<a class="brand" href="/inicio" aria-label="aurora., início">${brandIcon(36)}<span
  class="wordmark">aurora<i>.</i></span></a>`;

export function updateDocumentTitle() {
  const title = ui.demo ? 'Demonstração' : ROUTE_TITLES[ui.route] || 'aurora.';
  document.title = `${title} | aurora.`;
}
export function acquireActiveScrollLocks() {
  if (ui.dlg && !releaseDialogScroll) setReleaseDialogScroll(lockPageScroll());
}
/* Erro junto ao campo: marca o campo, escreve a mensagem logo abaixo e leva o foco até ele.
   Só mexe no DOM do diálogo aberto; some quando a pessoa volta a digitar. Cai para o aviso se não achar o campo. */
export function fieldError(message, selector) {
  // Primeiro no diálogo aberto; depois no formulário da própria tela (ex.: "Outro" da água).
  const field = selector
    ? document.querySelector(`#dlg ${selector}`) || document.querySelector(`.main form ${selector}`)
    : null;
  if (!field) return toast(message, 'info');
  const label = field.type === 'checkbox' ? field.closest('fieldset') : field.closest('label') || field.parentElement;
  label.querySelector('.field-err')?.remove();
  const note = document.createElement('span');
  note.className = 'err field-err';
  note.id = `err-${Math.random().toString(36).slice(2, 8)}`;
  note.setAttribute('role', 'alert');
  note.textContent = message;
  label.append(note);
  field.setAttribute('aria-invalid', 'true');
  field.setAttribute('aria-describedby', note.id);
  const inputTarget = field.type === 'checkbox' ? label : field;
  const clear = () => {
    note.remove();
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');
    inputTarget.removeEventListener('input', clear);
    inputTarget.removeEventListener('change', clear);
  };
  inputTarget.addEventListener('input', clear);
  inputTarget.addEventListener('change', clear);
  field.focus();
}
export function completionFeedback(selector) {
  requestAnimationFrame(() => {
    const target = document.querySelector(selector);
    if (!target) return;
    target.classList.remove('completion-feedback');
    void target.offsetWidth;
    target.classList.add('completion-feedback');
    setTimeout(() => target.classList.remove('completion-feedback'), 760);
  });
}
export function vibrateFeedback(kind = 'light') {
  if (S.settings.prefs.vibrationEnabled === false) return;
  triggerHapticFeedback(kind);
}
export function updateAccessibilityLook(updates, focusId) {
  updateSettingsDraft((settings) => {
    settings.look = { ...settings.look, ...updates };
  });
  if (focusId) document.getElementById(focusId)?.focus({ preventScroll: true });
}
export function shell(body) {
  const overdue = S.tasks.filter((t) => !t.done && t.dueDate && t.dueDate < today()).length;
  const menuAreas = { ...S.settings.areas, cycle: areaOn('cycle') };
  const menuItems = orderMenuItems(
    S.settings.prefs.menuOrder,
    menuAreas,
    false,
    S.settings.prefs.visibleMenuItems,
    hiddenMenuIds(),
  );
  const hasActiveArea = Object.values(menuAreas).some(Boolean);
  const isCurrent = (id) => id === ui.route;
  const feedbackPrompt = ui.feedbackPromptVisible ? renderFeedbackPrompt() : '';
  // No celular a barra comporta as 5 áreas visíveis (o "+" de criar e o perfil ficam no topo). O "Mais" só aparece se um dia houver mais de 5.
  const MOBILE_NAV_PRIMARY = 5;
  const overflowItems = menuItems.slice(MOBILE_NAV_PRIMARY);
  const navLink = ({ id, label, icon: iconName, area }, index) =>
    h`<a class="nav-item" href="/${id}" title="${label}"
      data-route="${id}" ${index >= MOBILE_NAV_PRIMARY ? raw('data-overflow="true"') : ''} ${isCurrent(id) ? raw('aria-current="page"') : ''}><span
      class="ni">${icon(iconName, area ? 20 : 22)}${
        id === 'planejar' && overdue
          ? h`<span class="dot"
      aria-label="${overdue} ${overdue === 1 ? 'tarefa atrasada' : 'tarefas atrasadas'}"></span>`
          : ''
      }</span>${tabLabel(label)}</a>`;
  // O "+" flutua acima da barra de abas (no computador, fica no topo do menu lateral) e abre só o campo de escrever.
  const captureButton = h`<button type="button" class="capture-fab" data-action="capture-open"
    aria-label="Adicionar tarefa, gasto ou água" title="Adicionar">${icon('plus', 26)}<span
    class="capture-fab-label">Adicionar</span></button>`;
  // A lupa fica no topo de todas as telas.
  const headerSearch = h`<button type="button" class="iconbtn header-search" data-action="search-open"
    aria-label="Buscar no Aurora" title="Buscar (Ctrl+K)">${icon('search', 20)}</button>`;
  // Pomodoro minimizado: um selo com o tempo no topo; tocar volta para a tela cheia.
  const pomodoroPill =
    ui.pomodoro && ui.dlg?.type !== 'pomodoro'
      ? h`<button type="button" id="pomodoro-pill" class="pomodoro-pill" data-action="pomodoro-expand"
        data-mode="${ui.pomodoro.mode}" aria-label="Voltar ao Pomodoro: ${pomodoroModes(ui.pomodoro.settings)[ui.pomodoro.mode].label}${
          ui.pomodoro.ended ? ', rodada acabou' : ui.pomodoro.running ? '' : ', pausado'
        }">${icon(ui.pomodoro.running ? 'clock' : ui.pomodoro.ended ? 'bell' : 'pause', 16)}<span
        id="pomodoro-pill-clock">${formatClock(pomodoroLeft(ui.pomodoro))}</span></button>`
      : '';
  const hasOverflow = overflowItems.length > 0;
  const overflowCurrent = overflowItems.some(({ id }) => isCurrent(id));
  const accountAppearance = normalizeProfileAppearance(S.settings.prefs.profileAppearance);
  const profileMenu = h`<details class="profile-menu-control">
    <summary class="profile-link iconbtn profile-menu-trigger${overflowCurrent ? ' is-current' : ''}"
      aria-label="${hasOverflow ? 'Mais áreas' : 'Menu da conta'}" title="${hasOverflow ? 'Mais' : 'Conta'}"
      aria-controls="profile-menu">${
        hasOverflow
          ? h`<span class="ni ni-account">${icon('user', 20)}</span><span
      class="ni ni-more">${icon('more', 20)}</span>`
          : profileAvatarMarkup(accountAppearance, 'profile-menu-avatar', 20)
      }<span
      class="mobile-nav-label">${tabLabel(hasOverflow ? 'Mais' : 'Conta')}</span></summary>
  </details>`;
  const headerProfileMenu = h`<details class="profile-menu-control">
    <summary class="profile-link iconbtn profile-menu-trigger" aria-label="Perfil e conta" title="Perfil e conta"
      aria-controls="profile-menu">${profileAvatarMarkup(accountAppearance, 'profile-menu-avatar', 20)}</summary>
  </details>`;
  const profileMenuPanel = h`<div class="profile-menu-panel" id="profile-menu" role="group"
    aria-label="Perfil e navegação">
    ${
      hasOverflow
        ? h`<div class="nav-overflow-group" role="group"
      aria-label="Mais áreas">${overflowItems.map(
        ({ id, label, icon: iconName }) => h`<a
      class="profile-menu-item nav-overflow-item" href="/${id}"
      data-route="${id}" ${isCurrent(id) ? raw('aria-current="page"') : ''}>${icon(iconName, 18)}<span>${label}</span></a>`,
      )}</div>`
        : ''
    }
    <button class="profile-menu-item" type="button" data-action="search-open">${icon('search', 18)}<span>Buscar no Aurora</span></button>
    <a class="profile-menu-item profile-menu-account-item"
      href="${routePathFor('config')}">${profileAvatarMarkup(accountAppearance, 'profile-menu-item-avatar', 18)}<span>Perfil e ajustes</span></a>
    ${
      accountSession?.user && !ui.preview
        ? h`<button
      class="profile-menu-item profile-menu-signout profile-menu-account-item" type="button"
      data-account-signout><span>Sair da conta</span></button>`
        : ''
    }
  </div>`;
  const headerAccountMenu = accountMenuControl();
  const navLinks = menuItems.map(navLink);
  // No computador o menu lateral pode ficar só com os ícones. A escolha vale até fechar a página (nada guardado).
  const navCollapseToggle = h`<button type="button" class="iconbtn nav-collapse-toggle" data-action="nav-collapse"
    aria-controls="primary-navigation" aria-expanded="${String(!ui.navCollapsed)}"
    aria-label="${ui.navCollapsed ? 'Abrir o menu' : 'Recolher o menu'}"
    title="${ui.navCollapsed ? 'Abrir o menu' : 'Recolher o menu'}">${icon(ui.navCollapsed ? 'chevRight' : 'chevLeft', 18)}</button>`;
  const navItems = h`${navLinks}${profileMenu}${
    !hasActiveArea
      ? h`<a class="nav-enable-areas"
    href="${routePathFor('config?section=areas-navigation')}" data-action="areas-nav-open"><span
    class="ni">${icon('plus', 22)}</span><span>Ativar áreas</span></a>`
      : ''
  }`;
  return h`<a class="skip" href="#main" data-action="skip">Pular para o conteúdo principal</a><div
    class="app${ui.preview ? ' preview-shell' : ''}${ui.navCollapsed ? ' is-nav-collapsed' : ''}">
    <div class="pull-refresh-indicator" role="status" aria-live="polite" aria-atomic="true" aria-hidden="true"><span
      class="pull-refresh-icon" aria-hidden="true">${icon('refresh', 20)}</span><span
      class="pull-refresh-label"></span></div>
    <header class="topbar">${brandLink}${navCollapseToggle}<nav class="nav" id="primary-navigation"
      aria-label="Principal">${navItems}</nav>${profileMenuPanel}<div
      class="header-actions">${pomodoroPill}${headerSearch}${modeBtn('iconbtn theme-trigger')}${headerProfileMenu}${headerAccountMenu}</div></header>
    ${captureButton}
    <main class="main" id="main" data-route="${ui.route}" tabindex="-1">
      ${
        ui.demo
          ? h`<div class="notice demo-strip" role="note"><span>Demonstração com dados de exemplo. Nada é salvo.</span><span
        class="demo-strip-actions"><a class="btn sm primary" href="/criar-conta" data-demo-exit>Criar conta grátis</a><a
        class="btn sm ghost" href="/" data-demo-exit>Sair</a></span></div>`
          : ''
      }
      ${feedbackPrompt}
      ${persistenceStatus()}
      ${
        ui.preview && navigator.onLine === false
          ? h`<div class="notice warn offline-banner"
        role="status">${icon('alert', 18)}<span>Sem conexão com a internet. Alterações feitas offline não serão salvas; conecte-se e tente novamente.</span></div>`
          : ''
      }
      ${body}
      ${raw(renderLegalDialog())}
    </main>
    <footer class="app-footer app-footer-compact" aria-label="Informações legais e contato">
      <nav class="app-footer-links" aria-label="Documentos e contato">
        <button type="button" class="app-footer-link" data-legal-document="terms">Termos de Uso</button>
        <span class="app-footer-sep" aria-hidden="true">·</span>
        <button type="button" class="app-footer-link" data-legal-document="privacy">Política de Privacidade</button>
        <span class="app-footer-sep" aria-hidden="true">·</span>
        <a class="app-footer-link" href="mailto:${CONTACT_EMAIL}">Contato</a>
      </nav>
    </footer>
  </div>`;
}
function persistenceStatus() {
  if (ui.preview || !Persist.store) return '';
  let status;
  let message;
  let action = '';
  if (syncState.conflicts.size) {
    status = 'error';
    message = 'Sua conta mudou em outro dispositivo; recarregue para continuar.';
    action = h`<button type="button" class="btn ghost sm" data-action="reload-app">Recarregar conta</button>`;
  } else if (ui.offlineConflict) {
    status = 'warning';
    message = 'O que você mudou sem internet bateu com uma mudança mais nova na sua conta. Ficou a versão mais nova.';
    action = h`<span class="row"><button type="button" class="btn ghost sm" data-action="offline-conflict-export">Baixar o que mudei</button><button type="button" class="btn ghost sm" data-action="offline-conflict-discard">Descartar</button></span>`;
  } else if (ui.persistBlocked.size || Object.keys(ui.integrityIssues).length) {
    status = 'warning';
    message = 'Alguns dados precisam de uma olhada antes de salvar.';
    action = h`<a class="btn ghost sm" href="${routePathFor('config?section=data')}">Revisar dados</a>`;
  } else if (navigator.onLine === false) {
    // Selo discreto: some sozinho quando a internet volta.
    status = 'offline';
    const queuedCount = Persist.offlineQueuedCount || (Persist.pendingSnapshot ? 1 : 0);
    message = Persist.pendingSnapshot
      ? `Sem internet. ${queuedCount === 1 ? '1 alteração espera' : `${queuedCount} alterações esperam`} a conexão. Deixe o Aurora aberto para não perder.`
      : 'Sem internet. O que você mudar fica guardado enquanto o Aurora estiver aberto.';
    action = '';
  } else if (syncState.pending.size) {
    status = 'pending';
    message =
      Persist.offlineQueuedCount > 0 ? 'Reconectado · sincronizando alterações offline…' : 'Salvando alterações…';
  } else if (syncState.failed.size || ui.persistFailed.size) {
    status = 'error';
    message = Persist.pendingSnapshot
      ? 'Não foi possível sincronizar. Alterações ainda estão nesta página.'
      : 'Não foi possível salvar. Confira os dados da conta.';
    action = Persist.pendingSnapshot
      ? h`<button type="button" class="btn ghost sm" data-action="persist-retry">Tentar novamente</button>`
      : h`<a class="btn ghost sm" href="${routePathFor('config?section=data')}">Ver dados</a>`;
  } else return '';
  return h`<div class="sync-status" data-status="${status}" role="status" aria-live="polite"
    aria-atomic="true"><span class="sync-status-copy">${message}</span>${action}</div>`;
}
export function weeklyReviewView() {
  const waterGoal = waterGoalForHabit(S.habits.find(isWaterHabit), S.settings.prefs.waterGoalMl);
  const review = weeklyReview(
    plannedTasks(),
    S.habits,
    today(),
    weekStartDay(),
    (habit, day) => habitCompletedFor(habit, day),
    (habit, day) => habitIsSkipped(habit, day, today()),
    (day) => waterGoalReached(waterMlForDay(S.water, day), waterGoal),
  );
  const week = weekDays(today(), weekStartDay());
  const weekMoney =
    areaOn('finances') && S.finance.accounts.length
      ? {
          hidden: S.settings.prefs.financeValuesHidden === true,
          spending: weekSpending(S.finance.tx, week[0], today()),
          budget: monthBudgetProgress(S.finance.tx, S.finance.budgets, thisFinMonth(), undefined, finStartDay()),
          dues: upcomingDueItems().filter(
            (item) => item.date >= review.nextWeek.start && item.date <= review.nextWeek.end,
          ),
        }
      : null;
  const savedReflection = S.settings.prefs.weeklyReflection;
  const currentReflection = savedReflection?.weekOf === week[0] ? savedReflection.text : '';
  const formatDay = (day) => {
    const [year, month, date] = day.split('-').map(Number);
    return `${date} de ${MESES_L[month - 1]} de ${year}`;
  };
  // Mesmo trecho da semana passada, para os destaques compararem.
  const previous = weeklyReview(
    plannedTasks(),
    S.habits,
    addDays(today(), -7),
    weekStartDay(),
    (habit, day) => habitCompletedFor(habit, day),
    (habit, day) => habitIsSkipped(habit, day, today()),
    (day) => waterGoalReached(waterMlForDay(S.water, day), waterGoal),
  );
  const highlights = reviewHighlights({ review, previous, money: weekMoney });
  const sunDays = weekStripDays({ tasks: plannedTasks(), today: today(), weekStart: weekStartDay() });
  const weekSuns = renderWeekSuns(sunDays);
  const range = `${weekRangeLabel(sunDays).replace(/^./, (c) => c.toUpperCase())}.`;
  return renderWeeklyReviewView(
    {
      review,
      week,
      weekMoney,
      currentReflection,
      reflectionEditing: ui.reflectionEditing,
      formatDay,
      highlights,
      weekSuns,
      range,
    },
    { taskRow },
  );
}

// No celular, o menu do avatar e o "Mais" da barra de abas abrem como as outras janelas: uma folha que sobe de
// baixo, com alça, título e X. Antes eles abriam como uma caixinha presa ao topo (avatar) ou ao canto (Mais).
const isSheetViewport = () => Boolean(window.matchMedia?.('(width < 900px)').matches);
export function dlgAppMenu() {
  const more = ui.dlg?.d?.kind === 'more';
  const title = more ? 'Mais' : 'Perfil e conta';
  const menuAreas = { ...S.settings.areas, cycle: areaOn('cycle') };
  const overflow = more
    ? orderMenuItems(
        S.settings.prefs.menuOrder,
        menuAreas,
        false,
        S.settings.prefs.visibleMenuItems,
        hiddenMenuIds(),
      ).slice(5)
    : [];
  const appearance = normalizeProfileAppearance(S.settings.prefs.profileAppearance);
  const goItem = (route, iconHtml, label) => h`<a class="profile-menu-item" href="${routePathFor(route)}"
    data-action="app-menu-go" data-route="${route}" ${route === ui.route ? raw('aria-current="page"') : ''}>${iconHtml}<span>${label}</span></a>`;
  return h`<div class="dlg-body app-menu-sheet"><div class="head head-nowrap"><h2 id="dt">${title}</h2>${closeBtn}</div>
    <div class="app-menu-list" role="group" aria-label="${title}">${overflow.map(({ id, label, icon: iconName }) =>
      goItem(id, icon(iconName, 18), label),
    )}<button class="profile-menu-item" type="button" data-action="search-open">${icon('search', 18)}<span>Buscar no
      Aurora</span></button>${
        more
          ? ''
          : h`${goItem('config', profileAvatarMarkup(appearance, 'profile-menu-item-avatar', 18), 'Perfil e ajustes')}${
              accountSession?.user && !ui.preview
                ? h`<button class="profile-menu-item profile-menu-signout" type="button"
        data-account-signout><span>Sair da conta</span></button>`
                : ''
            }`
      }</div></div>`;
}
export function registerAppMenuSheet() {
  document.addEventListener(
    'click',
    (event) => {
      if (!(event.target instanceof Element) || !isSheetViewport()) return;
      // Sair da conta pela folha: a folha fecha antes, para a confirmação (se houver) aparecer no lugar dela.
      if (event.target.closest('#dlg [data-account-signout]')) {
        if (ui.dlg?.type === 'app-menu') dlgClose();
        return;
      }
      const trigger = event.target.closest('.header-account-trigger, .nav .profile-menu-trigger');
      if (!trigger) return;
      event.preventDefault();
      trigger.closest('details')?.removeAttribute('open');
      dlgOpen('app-menu', { kind: trigger.closest('.nav') ? 'more' : 'account' });
    },
    true,
  );
}

// Menu do avatar (buscar, perfil e ajustes, sair). No celular ele fica no cabeçalho de cada aba;
// no computador, no menu lateral.
export function accountMenuControl(className = '') {
  const accountAppearance = normalizeProfileAppearance(S.settings.prefs.profileAppearance);
  // No topo das telas do celular, o botão de claro e escuro fica ao lado do avatar.
  if (className === 'home-account-menu')
    return h`<div class="home-account-menu">${headerThemeBtn()}${accountMenuControl('head-account-control')}</div>`;
  return h`<details class="header-account-control${className ? ` ${className}` : ''}">
    <summary class="iconbtn header-account-trigger" aria-label="Perfil e conta"
      title="Perfil e conta">${profileAvatarMarkup(accountAppearance, 'profile-menu-avatar', 20)}</summary>
    <div class="header-account-panel" role="group" aria-label="Perfil e conta">
      <button class="profile-menu-item" type="button" data-action="search-open">${icon('search', 18)}<span>Buscar no Aurora</span></button>
      <a class="profile-menu-item"
        href="${routePathFor('config')}">${profileAvatarMarkup(accountAppearance, 'profile-menu-item-avatar', 18)}<span>Perfil e ajustes</span></a>
      ${
        accountSession?.user && !ui.preview
          ? h`<button class="profile-menu-item profile-menu-signout" type="button"
        data-account-signout><span>Sair da conta</span></button>`
          : ''
      }
    </div>
  </details>`;
}

export function profileGreeting() {
  return timeBasedGreeting();
}
export function profileAvatarMarkup(appearance, className = 'profile-greeting-avatar', iconSize = 22) {
  const profileAppearance = normalizeProfileAppearance(appearance);
  const color = PALETTES[profileAppearance.avatarColor]?.[1] || PALETTES.rose[1];
  const content = profileAppearance.avatarImage
    ? h`<img class="profile-avatar-image" src="${profileAppearance.avatarImage}" alt="">`
    : icon(profileAppearance.avatar, iconSize);
  return h`<span class="${className}" style="--profile-avatar-color:${color}" aria-hidden="true">${content}</span>`;
}
// Cabeçalho das telas como nas telas de exemplo: uma linha pequena em cima (o dia ou o mês),
// o título grande e, à direita, só um botão-pílula.
const PAGE_KICKER = {
  Planejar: 'day',
  Hábitos: 'day',
  Finanças: 'day',
  Ciclo: 'day',
};
function pageKicker(title) {
  const kind = PAGE_KICKER[title];
  if (kind === 'day') return fullDayLabel(today());
  if (kind === 'month') {
    const month = MESES_L[Number(today().slice(5, 7)) - 1] || '';
    return month.charAt(0).toUpperCase() + month.slice(1);
  }
  return '';
}
export const pageTitle = (title, action = '') => {
  const kicker = pageKicker(title);
  return h`<header class="page-title screen-head"><div class="page-title-copy">${
    kicker ? h`<p class="screen-kicker">${kicker}</p>` : ''
  }<h1 class="screen-title">${title}</h1></div>${action}</header>`;
};
export const empty = (title, text, action = '', iconName = 'inbox') =>
  h`<section class="empty" role="status" aria-live="polite" aria-label="${title}"><span class="eic"
    aria-hidden="true">${icon(iconName, 28)}</span><div
    class="empty-copy"><b>${title}</b><span>${text}</span></div>${
      action
        ? h`<div
    class="empty-action">${action}</div>`
        : ''
    }</section>`;
export const areaEmpty = (title, description, action, iconName = 'inbox', headingLevel = 'h3', className = '') =>
  emptyState({
    title,
    description,
    action,
    iconName,
    headingLevel,
    className,
  });
// Uma área pode não existir para a pessoa: o Ciclo some para quem marcou "Homem" no perfil salvo.
export const areaAvailable = (area) => isAreaAvailable(area, S.settings.profile);
export const areaOn = (a) => isAreaOn(S.settings.areas, a, S.settings.profile);
export const hiddenMenuIds = () => hiddenMenuIdsFor(S.settings.profile);
export function setAreaEnabled(settings, area, enabled) {
  if (!Object.hasOwn(settings.areas, area)) return false;
  if (enabled && !areaAvailable(area)) return false;
  settings.areas[area] = enabled;
  if (enabled) {
    const menuItem = MENU_ITEMS.find((item) => item.area === area);
    if (menuItem) {
      settings.prefs.visibleMenuItems = normalizeVisibleMenuItems([...settings.prefs.visibleMenuItems, menuItem.id]);
    }
  }
  return true;
}
export function gate(area, name) {
  if (areaOn(area)) return null;
  if (!areaAvailable(area)) {
    return h`<div
    class="card">${empty(
      name + ' não aparece no seu perfil',
      'Esta área fica escondida com a identidade de gênero escolhida no perfil. Nada do que você registrou foi apagado.',
      h`<a class="btn primary" href="${routePathFor('inicio')}">Ir para o Início</a>`,
    )}</div>`;
  }
  return h`<div
    class="card">${empty(
      name + ' está desligado',
      'Esta área é opcional. Ative quando quiser; você pode desligar depois sem perder o que registrou.',
      h`<button
    class="btn primary" data-action="enable-area" data-area="${area}">Ativar ${name}</button>`,
    )}</div>`;
}
// O botão "Como usar?" saiu: cada área se explica pela tela vazia e por Ajustes > Ajuda.
// Cada aba tem o avatar no canto direito do título, como o Início (no computador ele fica no menu lateral).
export function areaPageTitle(route, title, action = '') {
  return pageTitle(
    title,
    h`${action ? h`<div class="area-page-extra">${action}</div>` : ''}${accountMenuControl('home-account-menu')}`,
  );
}
