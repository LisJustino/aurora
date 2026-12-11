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

function renderSettingsSectionContent(s, p, selectedTab, renderers) {
  switch (selectedTab) {
    case 'personalization':
      return renderers.appearance(s);
    case 'routine':
      return renderers.routine(s);
    case 'notifications':
      return renderers.notifications(s);
    case 'home':
      return renderers.home(s);
    case 'help':
      return renderers.help(s);
    case 'support':
      return renderers.support();
    case 'data':
      return renderers.data(p);
    case 'calendars':
      return renderers.calendars();
    case 'mental-health':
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
    case 'profile':
      return renderers.profile(s);
    default:
      return renderers[selectedTab] ? renderers[selectedTab](s, p) : renderers.profile(s);
  }
}

// Ajustes: lista curta com busca; cada item abre a própria tela.
// No celular, sem item escolhido aparece só a lista; com um item, só a tela dele, com "Ajustes" para voltar.
// No computador, a lista fica sempre ao lado e, sem item escolhido, abre o primeiro.
export function settingsSectionMatches(section, query) {
  const needle = normalizeSearch(query);
  if (!needle) return true;
  const [, label, , description, keywords = ''] = section;
  const haystack = normalizeSearch(`${label} ${description} ${keywords}`);
  return needle.split(/\s+/).every((word) => haystack.includes(word));
}
// Uma opção aparece na busca só quando há texto e ele bate com o nome ou as palavras dela.
export function settingsOptionMatches(option, query) {
  const needle = normalizeSearch(query);
  if (!needle) return false;
  const [, label, keywords = ''] = option;
  const haystack = normalizeSearch(`${label} ${keywords}`);
  return needle.split(/\s+/).every((word) => haystack.includes(word));
}
function normalizeSearch(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function renderSettingsView({ S, ui, sections, options = [], settingsTabId, tabLabel, pageTitle, renderers }) {
  const s = S.settings;
  const p = s.prefs;
  const requestedTab = settingsTabId(ui.settingsTab);
  const chosenSection = sections.find(([id]) => id === requestedTab);
  const isRoot = !chosenSection;
  const selectedSection = chosenSection || sections[0];
  const selected = selectedSection[0];
  const query = ui.settingsQuery || '';
  const content = renderSettingsSectionContent(s, p, selected, renderers);
  const visible = sections.filter((section) => settingsSectionMatches(section, query));
  const sectionNames = Object.fromEntries(sections.map(([id, label]) => [id, label]));
  const optionLinks = options
    .filter(([sectionId]) => sectionNames[sectionId])
    .map((option) => {
      const [sectionId, label, , target] = option;
      return h`<a class="settings-option-link" href="${routePathFor(`config?section=${encodeURIComponent(sectionId)}`)}"
        data-action="settings-option" data-settings-tab="${sectionId}" data-target="${target}"
        data-option-label="${label}" ${settingsOptionMatches(option, query) ? '' : raw('hidden')}><b>${label}</b><small>${tabLabel(
          sectionNames[sectionId],
        )}</small></a>`;
    });
  const anyOption = options.some((option) => sectionNames[option[0]] && settingsOptionMatches(option, query));
  const menuItems = visible.map(([key, label, ic, description]) => {
    const current = !isRoot && selected === key;
    return h`<a class="settings-link" href="${routePathFor(`config?section=${encodeURIComponent(key)}`)}"
      data-action="settings-section" data-settings-tab="${key}"
      aria-controls="settings-content" ${current ? raw('aria-current="page"') : ''}><span
      class="settings-link-icon">${icon(ic, 18)}</span><span
      class="settings-link-copy"><b>${tabLabel(label)}</b><small>${description}</small></span>${icon('chevRight', 16, 'settings-link-chevron')}</a>`;
  });
  return h`${pageTitle('Ajustes')}
    <div class="settings-layout${isRoot ? ' is-root' : ' has-section'}">
      <div class="settings-nav-shell">
        <label class="settings-search"><span class="sr">Buscar nos Ajustes</span>${icon('search', 16)}<input
          id="settings-search" type="search" data-input="settings-search" value="${query}"
          placeholder="Buscar nos Ajustes" autocomplete="off"></label>
        <div class="settings-option-results" id="settings-option-results" ${anyOption ? '' : raw('hidden')}><p
          class="settings-option-heading">Opções</p>${optionLinks}</div>
        <nav class="settings-menu" id="settings-menu" aria-label="Opções de Ajustes">${
          menuItems.length || anyOption
            ? menuItems
            : h`<p class="settings-search-empty">Nada com “${query}”. Tente outra palavra, como tema, lixeira ou agenda.</p>`
        }</nav>
      </div>
      <div class="settings-content" id="settings-content" role="region"
        aria-label="Seção de ajustes: ${selectedSection[1]}"><a class="settings-back"
        href="${routePathFor('config')}" data-action="settings-back">${icon('chevLeft', 18)}Ajustes</a><h1
        class="settings-screen-title">${selectedSection[1]}</h1>${content}</div>
    </div>`;
}
