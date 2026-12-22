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

// Ajustes: menu de seis seções; cada item abre a própria tela.
// No celular, sem item escolhido aparece só o menu; com um item, só a tela dele, com "Ajustes" para voltar.
// No computador, o menu fica ao lado e, sem item escolhido, abre a primeira seção.

export function renderSettingsView({ S, ui, sections, settingsTabId, tabLabel, renderers }) {
  const s = S.settings;
  const p = s.prefs;
  const requestedTab = settingsTabId(ui.settingsTab);
  const chosenSection = sections.find(([id]) => id === requestedTab);
  // No computador o menu fica ao lado: sem escolha, já mostra a primeira seção em vez de um cartão vazio.
  const wide = Boolean(globalThis.matchMedia?.('(width >= 900px)').matches);
  const isRoot = !chosenSection && !wide;
  const selectedSection = chosenSection || sections[0];
  const selected = selectedSection[0];
  const content = renderSettingsSectionContent(s, p, selected, renderers);
  // Tela dentro de outra seção: volta para ela e a deixa marcada no menu.
  const parent = sections.find(([id]) => id === selectedSection[5]);
  const menuItems = sections
    .filter((section) => !section[5])
    .map(([key, label, ic]) => {
      const current = !isRoot && (parent ? parent[0] : selected) === key;
      return h`<a class="settings-link" href="${routePathFor(`config?section=${encodeURIComponent(key)}`)}"
      data-action="settings-section" data-settings-tab="${key}"
      aria-controls="settings-content" ${current ? raw('aria-current="page"') : ''}><span
      class="settings-link-icon">${icon(ic, 18)}</span><span
      class="settings-link-copy"><b>${tabLabel(label)}</b></span>${icon('chevRight', 14, 'settings-link-chevron')}</a>`;
    });
  const placeholder = h`<section class="card aj-placeholder-card" aria-labelledby="aj-placeholder-title">
      <span class="aj-placeholder-icon" aria-hidden="true">${icon('sliders', 34)}</span>
      <h2 id="aj-placeholder-title">Escolha uma seção</h2>
      <p>Perfil e Conta, Personalização, Preferências, Categorias, Dados ou Ajuda. Escolha uma opção no menu.</p>
    </section>`;
  return h`<header class="screen-head aj-head">
      <div>
        <p class="aj-kicker">Sua conta</p>
        <h1>Ajustes</h1>
      </div>
      <a class="pill-btn aj-head-back" href="${routePathFor('inicio')}">${icon('arrowLeft', 14)} Voltar</a>
    </header>
    <div class="settings-layout aj-layout${isRoot ? ' is-root' : ' has-section'}" data-aj-mode="${isRoot ? 'list' : 'detail'}">
      <div class="settings-nav-shell">
        <nav class="settings-menu aj-menu" id="settings-menu" aria-label="Seções dos Ajustes">${menuItems}</nav>
      </div>
      <div class="settings-content aj-content" id="settings-content" role="region"
        aria-label="Seção de ajustes: ${selectedSection[1]}"><a class="settings-back aj-back-btn${parent ? ' is-parent' : ''}"
        href="${routePathFor(parent ? `config?section=${parent[0]}` : 'config')}" data-action="${
          parent ? 'settings-section' : 'settings-back'
        }" ${parent ? raw(`data-settings-tab="${parent[0]}"`) : ''}>${icon('arrowLeft', 14)} ${parent ? parent[1] : 'Voltar'}</a>${
          isRoot ? placeholder : h`<h1 class="settings-screen-title">${selectedSection[1]}</h1>${content}`
        }</div>
    </div>`;
}
