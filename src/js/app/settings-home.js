import { homeArrangeList } from '../features/home/arrange.js';
import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { defaultHomeModes, HOME_MESSAGE_MAX_LENGTH, HOME_MODES } from '../features/home/personalization.js';
import {
  canMoveMenuItem,
  FIXED_MENU_IDS,
  HIDDEN_MENU_IDS,
  isDefaultMenuPreferences,
  MENU_ITEMS,
  normalizeMenuOrder,
} from '../features/navigation/menu.js';
import { AREAS } from './core.js';
import { hiddenMenuIds } from './shell.js';
import { sameJsonValue, settingsView, ui } from './state.js';
import { HOME_MESSAGE_PRESETS } from './settings-appearance.js';

// Ajustes: Início e navegação das áreas
function homeLayoutSettings(s) {
  const activeMode = s.prefs.homeMode;
  const modeDefaults = defaultHomeModes()[activeMode];
  const layout = s.prefs.homeLayout;
  const isDefault = sameJsonValue(layout, modeDefaults.layout);
  const currentMessage = s.prefs.homeMessage || '';
  return h`<section class="home-layout-settings" aria-labelledby="home-layout-title">
    <div class="settings-section-heading"><div><h2 id="home-layout-title">Tela inicial</h2></div></div>
    <section class="settings-group" aria-labelledby="home-mode-group-title">
      <div class="settings-group-copy">
        <h3 id="home-mode-group-title">Modo da tela inicial</h3>
        <p>Defina o nível de foco ou visão geral ao abrir o Aurora.</p>
      </div>
      <div class="home-mode-grid" role="group"
        aria-label="Modos da tela inicial">${Object.entries(HOME_MODES).map(
          ([id, mode]) => h`<button type="button"
        class="home-mode-option" data-action="home-mode" data-home-mode="${id}"
        aria-pressed="${String(activeMode === id)}"><b>${mode.label}</b><small>${mode.description}</small></button>`,
        )}</div>
    </section>
    <section class="settings-group" aria-labelledby="home-message-group-title">
      <div class="settings-group-copy">
        <h3 id="home-message-group-title">Mensagem pessoal</h3>
        <p>Uma frase curta exibida no topo do Início para acompanhar seu dia.</p>
      </div>
      <div class="home-message-wrap">
        <label class="home-message-field"><span>Frase exibida <small>Opcional · até ${HOME_MESSAGE_MAX_LENGTH} caracteres</small></span><textarea
          data-keep data-change="home-message" maxlength="${HOME_MESSAGE_MAX_LENGTH}" rows="2"
          placeholder="Ex.: Um passo de cada vez."
          aria-describedby="home-message-count">${currentMessage}</textarea><small id="home-message-count"
          class="home-message-count"
          aria-live="polite">${currentMessage.length}/${HOME_MESSAGE_MAX_LENGTH}</small></label>
        <div class="home-message-presets" role="group" aria-label="Sugestões de mensagem pessoal">
          ${HOME_MESSAGE_PRESETS.map(
            (preset) => h`<button type="button" class="chip home-message-preset" data-action="home-message-preset"
              data-v="${preset}" aria-pressed="${String(currentMessage.trim() === preset)}">${preset}</button>`,
          )}
          ${
            currentMessage.trim()
              ? h`<button type="button" class="btn ghost sm home-message-clear" data-action="home-message-preset"
                  data-v="">Limpar</button>`
              : ''
          }
        </div>
      </div>
    </section>
    <section class="settings-group" aria-labelledby="home-blocks-group-title">
      <div class="settings-group-copy">
        <h3 id="home-blocks-group-title">Blocos exibidos</h3>
        <p>Ative ou oculte os cartões da tela inicial.</p>
      </div>
      <button type="button" class="btn sm home-reorder" data-action="home-reorder"
        aria-pressed="${String(ui.homeReorder === true)}">${ui.homeReorder ? 'Concluir ordem' : 'Reordenar'}</button>
      <div class="home-blocks${ui.homeReorder ? ' is-reordering' : ''}">${homeArrangeList(layout)}</div>
    </section>
    <button type="button" class="btn sm home-reset" data-action="home-layout-reset" ${isDefault ? raw('disabled') : ''}>Restaurar modo</button>
  </section>`;
}
export function areasNavigationSettings(s) {
  s = settingsView();
  const hiddenIds = hiddenMenuIds();
  const items = normalizeMenuOrder(s.prefs.menuOrder)
    .map((id) => MENU_ITEMS.find((item) => item.id === id))
    .filter((item) => item && !hiddenIds.includes(item.id));
  const orderedItems = items;
  const isDefaultMenuSettings = isDefaultMenuPreferences(s.prefs);
  return h`<form class="card settings-section-card areas-navigation-settings" data-form="settings-save" aria-labelledby="areas-navigation-title">
    <div class="settings-section-heading has-action">
      <div>
        <h2 id="areas-navigation-title">Áreas e menu</h2>
        <p>Escolha quais áreas ficam ativas e organize a ordem do menu. Desativar ou ocultar uma área nunca apaga seus dados.</p>
      </div>
      <button type="button" class="btn sm" data-action="menu-reset" ${isDefaultMenuSettings ? raw('disabled') : ''}>Restaurar padrão</button>
    </div>
    <section class="settings-group" aria-labelledby="areas-navigation-list-title">
      <div class="settings-group-copy">
        <h3 id="areas-navigation-list-title">Ordem e visibilidade</h3>
        <p>Início fica sempre primeiro. Restaurar o padrão ajusta só a ordem e visibilidade do menu.</p>
      </div>
      <ol class="areas-navigation-list" aria-label="Áreas e menus principais">${items.map((item) => {
        const AREA_SHOWN = { finances: 'Dinheiro', cycle: 'Cuidados · Ciclo', habits: 'Cuidados · Hábitos' };
        const areaName = item.area ? AREA_SHOWN[item.area] || AREAS[item.area]?.[0] || item.label : item.label;
        const areaDescription = item.area
          ? AREAS[item.area]?.[1] || ''
          : item.id === 'inicio'
            ? 'Página inicial do Aurora'
            : 'Tarefas, listas, plano anual e calendário';
        const orderIndex = orderedItems.findIndex(({ id }) => id === item.id);
        const orderLabel =
          item.id === 'inicio' ? 'Sempre primeiro' : FIXED_MENU_IDS.includes(item.id) ? 'Sempre visível' : '';
        const areaEnabled = item.area ? s.areas[item.area] === true : true;
        const inMenu = s.prefs.visibleMenuItems.includes(item.id);
        return h`<li class="areas-navigation-item${item.area && !areaEnabled ? ' is-inactive' : ''}">
          <span class="areas-navigation-icon" data-area="${item.area || item.id}" aria-hidden="true">${icon(item.icon, 20)}</span>
          <div class="areas-navigation-main">
            <div class="areas-navigation-name"><b>${areaName}</b><small
              class="area-status${areaEnabled ? ' is-active' : ''}">${
                item.area ? (areaEnabled ? 'Ativa' : 'Desativada') : 'Principal'
              }</small></div>
            <span class="areas-navigation-desc">${areaDescription}</span>
          </div>
          <div class="areas-navigation-controls">
            ${
              item.area
                ? h`<label class="areas-navigation-toggle"><input type="checkbox" class="settings-switch" data-change="area"
                    data-area="${item.area}"
                    aria-label="${areaEnabled ? 'Desativar' : 'Ativar'} área ${areaName}" ${areaEnabled ? raw('checked') : ''}><span
                    class="areas-toggle-label">Ativa</span></label>`
                : ''
            }
            ${
              item.area && !HIDDEN_MENU_IDS.includes(item.id)
                ? h`<label class="menu-visibility${inMenu ? ' is-on' : ''}"><input type="checkbox" id="menu-visible-${item.id}" data-keep
                  data-change="menu-visible" data-menu-id="${item.id}"
                  aria-label="${inMenu ? 'Ocultar' : 'Mostrar'} ${item.label} no menu" ${inMenu ? raw('checked') : ''}><span>${icon(inMenu ? 'eye' : 'eyeOff', 14)}<span>No menu</span></span></label>`
                : h`<span class="menu-always-visible">${orderLabel}</span>`
            }
            ${
              HIDDEN_MENU_IDS.includes(item.id)
                ? ''
                : h`<span class="areas-navigation-order"><span
                  class="areas-navigation-position">${item.id === 'inicio' ? '1º' : FIXED_MENU_IDS.includes(item.id) ? 'Fixo' : `${orderIndex + 1}º`}</span>
                ${
                  canMoveMenuItem(s.prefs.menuOrder, item.id, -1, hiddenIds)
                    ? h`<button type="button" class="ibtn"
                  id="menu-move-up-${item.id}" data-action="menu-move" data-menu-id="${item.id}" data-direction="-1"
                  aria-label="Mover ${item.label} para cima">${icon('arrowUp', 16)}</button>`
                    : ''
                }
                ${
                  canMoveMenuItem(s.prefs.menuOrder, item.id, 1, hiddenIds)
                    ? h`<button type="button" class="ibtn"
                  id="menu-move-down-${item.id}" data-action="menu-move" data-menu-id="${item.id}" data-direction="1"
                  aria-label="Mover ${item.label} para baixo">${icon('arrowDown', 16)}</button>`
                    : ''
                }
              </span>`
            }
          </div>
        </li>`;
      })}</ol>
    </section>
  </form>`;
}
export function homeSettings(s) {
  s = settingsView();
  return h`<form class="card settings-section-card home-settings" data-form="settings-save">
    ${homeLayoutSettings(s)}
  </form>`;
}
