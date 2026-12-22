import { h, raw } from '../../utils/dom.js';
import { routePathFor } from '../../core/router.js';
import { icon } from '../../utils/icons.js';

export function renderSettingsSegment(look, key, label, options, action = 'look') {
  return h`<div class="seg" role="group" aria-label="${label}">${options.map(
    ([value, text, ic, sample]) => h`<button
    type="button" aria-pressed="${String(look[key]) === String(value)}" data-action="${action}" data-k="${key}"
    data-v="${value}">${ic ? icon(ic, 16) : ''}${
      sample
        ? h`<span
    class="appearance-font-sample appearance-font-sample-${value}" aria-hidden="true">Aa</span>`
        : ''
    }<span
    class="appearance-segment-label">${text}</span></button>`,
  )}</div>`;
}

export function mentalHealthSection() {
  return h`<section class="surface-open settings-section-card mental-health-support" aria-labelledby="mental-health-title">
      <div class="settings-section-heading">
        <div>
          <h2 id="mental-health-title">Apoio psicológico</h2>
          <p>Ninguém precisa passar por isso sem apoio. Pedir apoio também é um jeito de cuidar de si — quando estiver difícil, começar pode ser um passo pequeno.</p>
        </div>
      </div>
      <div class="mental-health-resource-grid">
        <article class="mental-health-resource mental-health-resource-primary">
          <span class="mental-health-resource-mark" aria-hidden="true">${icon('heart', 20)}</span>
          <div>
            <h3>Falar com alguém agora</h3>
            <p>O CVV oferece escuta gratuita e sigilosa por telefone ou online, todos os dias, a qualquer hora.</p>
          </div>
          <div class="mental-health-actions">
            <a class="btn primary sm" href="tel:188">${icon('phone', 16)} Ligar 188</a>
            <a class="btn ghost sm" href="https://cvv.org.br/" target="_blank"
              rel="noopener noreferrer">Conversar pelo site</a>
          </div>
        </article>
        <article class="mental-health-resource">
          <span class="mental-health-resource-mark" aria-hidden="true">${icon('activity', 20)}</span>
          <div>
            <h3>Buscar cuidado na saúde pública</h3>
            <p>Uma UBS pode acolher e orientar sobre atendimento pelo SUS. Os CAPS oferecem cuidado especializado em saúde mental.</p>
          </div>
          <a class="btn ghost sm" href="https://www.gov.br/saude/pt-br/composicao/saes/desmad/raps" target="_blank"
            rel="noopener noreferrer">Conhecer a rede do SUS</a>
        </article>
      </div>
      <article class="mental-health-emergency">
        <span class="mental-health-resource-mark" aria-hidden="true">${icon('alert', 20)}</span>
        <div>
          <h3>Se houver risco imediato</h3>
          <p>Procure uma emergência ou peça ajuda de alguém próximo. Se houver risco à vida, ligue para o SAMU pelo 192.</p>
        </div>
        <a class="btn sm" href="tel:192">${icon('phone', 16)} Ligar 192</a>
      </article>
      <p class="mental-health-disclaimer">O Aurora não oferece atendimento psicológico. Estas informações são um caminho de apoio e não substituem acompanhamento profissional.</p>
    </section>`;
}

function renderSettingsSectionContent(s, p, selectedTab, renderers) {
  switch (selectedTab) {
    case 'personalizacao':
      return renderers.appearance(s);
    case 'preferencias':
      return renderers.preferencias(s);
    case 'categorias':
      return renderers.categories();
    case 'dados':
      return renderers.data(p);
    case 'ajuda':
      return renderers.help(s);
    case 'mental-health':
      return mentalHealthSection();
    case 'profile':
      return renderers.profile(s);
    default:
      // Ids legados e aliases já normalizados em settingsTabId; mantém o fallback.
      return renderers[selectedTab] ? renderers[selectedTab](s, p) : renderers.profile(s);
  }
}

const GROUPS = [
  ['', ['profile']],
  ['App', ['personalizacao', 'preferencias', 'lembretes', 'categorias', 'calendars']],
  ['Dados e ajuda', ['dados', 'ajuda']],
];

// No celular aparece só o menu ou só a seção, com "Voltar". No computador ficam lado a lado, e sem escolha abre a primeira.
export function renderSettingsView({ S, ui, sections, settingsTabId, account, status, renderers }) {
  const s = S.settings;
  const requestedTab = settingsTabId(ui.settingsTab);
  const chosenSection = sections.find(([id]) => id === requestedTab);
  const wide = Boolean(globalThis.matchMedia?.('(width >= 900px)').matches);
  const isRoot = !chosenSection && !wide;
  const [selected, title] = chosenSection || sections[0];
  const menuLink = (key) => {
    const [, label, iconName, note] = sections.find(([id]) => id === key);
    const isProfile = key === 'profile';
    return h`<a class="settings-link${isProfile ? ' is-account' : ''}" href="${routePathFor(`config?section=${key}`)}"
      data-action="settings-section" data-settings-tab="${key}" aria-controls="settings-content"
      ${!isRoot && selected === key ? raw('aria-current="page"') : ''}>${
        isProfile ? account.avatar : h`<span class="settings-link-icon" aria-hidden="true">${icon(iconName, 20)}</span>`
      }<span class="settings-link-copy"><b>${isProfile ? account.name : label}</b><small>${
        isProfile ? account.email || note : note
      }</small></span>${status[key] ? h`<span class="settings-link-status">${status[key]}</span>` : ''}${icon(
        'chevRight',
        14,
        'settings-link-chevron',
      )}</a>`;
  };
  return h`<header class="screen-head aj-head">
      <h1>Ajustes</h1>
      <a class="pill-btn aj-head-back" href="${routePathFor('inicio')}">${icon('arrowLeft', 14)} Voltar</a>
    </header>
    <div class="settings-layout aj-layout${isRoot ? ' is-root' : ' has-section'}" data-aj-mode="${isRoot ? 'list' : 'detail'}">
      <div class="settings-nav-shell">
        <nav class="settings-menu" id="settings-menu" aria-label="Seções dos Ajustes">${GROUPS.map(
          ([name, keys]) => h`<div class="settings-group-menu">${name ? h`<h2>${name}</h2>` : ''}<div
          class="settings-group-links">${keys.map(menuLink)}</div></div>`,
        )}</nav>
        ${
          account.canSignOut
            ? h`<button type="button" class="settings-signout" data-account-signout>${icon('logout', 18)}Sair da conta</button>`
            : ''
        }
      </div>
      <div class="settings-content aj-content" id="settings-content" role="region"
        aria-label="Seção de ajustes: ${title}">${
          isRoot
            ? ''
            : h`<a class="settings-back aj-back-btn" href="${routePathFor('config')}"
        data-action="settings-back">${icon('arrowLeft', 14)} Voltar</a><h1 class="settings-screen-title">${title}</h1>${renderSettingsSectionContent(s, s.prefs, selected, renderers)}`
        }</div>
    </div>`;
}
