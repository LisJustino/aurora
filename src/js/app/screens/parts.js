import { areasOf, setArea } from '../../features/account/areas.js';
import { meiAccounts } from '../../features/finance/mei.js';
import { duo, icon } from '../../ui/icons.js';
import { block } from '../../ui/lists.js';
import { $, h } from '../../utils/dom.js';
import { GROUP_ICONS, menuGroups, setMenuOrder } from '../navigation.js';
import { reorder } from '../reorder.js';
import { hueColor, settingsPage, toggleRow } from './settings-page.js';

// As mesmas cores de cada grupo no resto do app.
const GROUP_HUES = { Planejar: 'orange', Finanças: 'purple', Cuidados: 'teal' };

const orderRow = (key, title, drawing, group) =>
  h`<li class="list-row is-compact is-order" data-item="${key}" style="--duo:${hueColor(GROUP_HUES[group])}">${duo(drawing)}<span><b>${title}</b></span>
    <button class="icon-button is-quiet grip" type="button" data-grip aria-label="Mover ${title}. Use as setas para cima e para baixo">${icon('grip-vertical')}</button></li>`;

const orderList = (label, rows) => h`<ul class="list" aria-label="${label}">${rows}</ul>`;

/** @param {import('../app.js').App} app */
export function partsScreen(app) {
  const groups = () => {
    const { settings, finance } = app.account;
    return menuGroups(settings, { isMei: meiAccounts(finance).length > 0 });
  };

  function move(key, to) {
    const all = groups();
    const names = all.map(([name]) => name);
    const keys = names.includes(key)
      ? names
      : all.map(([, screens]) => screens.map(({ id }) => id)).find((ids) => ids.includes(key));
    if (!keys) return;
    keys.splice(to, 0, ...keys.splice(keys.indexOf(key), 1));
    app.change((draft) => setMenuOrder(draft, keys));
    app.draw();
  }

  reorder($('#page'), { onMove: move, scrollsPage: true });

  return {
    draw: () =>
      settingsPage(
        'O que aparece',
        h`<p class="muted">Desligar só esconde. O que você já registrou continua guardado.</p>${areasOf(
          app.account.settings,
        ).map(({ id, isOn, ...area }) => toggleRow({ ...area, checked: isOn, action: 'area', key: id }))}${toggleRow({
          title: 'Fases da lua',
          note: 'No Calendário',
          icon: 'moon-stars',
          hue: 'blue',
          checked: Boolean(app.account.settings.prefs.moonPhases),
          key: 'moonPhases',
          action: 'moon',
        })}${block(
          'Ordem do menu',
          h`<p class="muted">Arraste pela alça.</p>${orderList(
            'Grupos',
            groups().map(([name]) => orderRow(name, name, GROUP_ICONS[name], name)),
          )}${groups().map(
            ([name, screens]) =>
              h`<h3 class="sheet-label">${name}</h3>${orderList(
                name,
                screens.map(({ id, title, icon: drawing }) => orderRow(id, title, drawing, name)),
              )}`,
          )}`,
        )}`,
      ),
    actions: {
      moon(_, input) {
        const isOn = /** @type {HTMLInputElement} */ (input).checked;
        app.change(({ settings }) => {
          settings.prefs.moonPhases = isOn;
        });
        app.draw();
      },
      area({ value }, input) {
        const isOn = /** @type {HTMLInputElement} */ (input).checked;
        app.change((draft) => setArea(draft, value, isOn));
        app.draw();
      },
    },
  };
}
