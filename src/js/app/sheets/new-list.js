// Criar uma lista: o nome, ou uma pronta que já vem com itens.
import {
  addList,
  addListItems,
  LIST_ICONS,
  LIST_LIMITS,
  LIST_STARTERS,
  listNameProblem,
  setListIcon,
  STARTER_ICONS,
} from '../../features/planning/lists.js';
import { chip, iconPicker } from '../../ui/controls.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';
import { wide } from '../wide.js';
import { sheetFoot, sheetLabel, textField } from './form.js';

/** O quadro de uma lista, na tela larga. @param {string} listId */
export const cardId = (listId) => `lista-${listId}`;

/** @param {import('../app.js').App} app @param {string} name @param {boolean} withItems */
export function createList(app, name, withItems, icon = STARTER_ICONS[name] || '') {
  let id = '';
  app.change((draft) => {
    id = addList(draft, name).id;
    setListIcon(draft, id, icon);
    if (withItems) addListItems(draft, id, (LIST_STARTERS[name] || []).join('\n'), app.context().now);
  });
  // Na tela larga, ela aparece com as outras, já no campo de escrever.
  if (wide.matches) {
    app.openScreen('listas');
    return document.getElementById(cardId(id))?.querySelector('input')?.focus();
  }
  app.openScreen('listas', id);
  app.focusCapture();
}

/** @param {import('../app.js').App} app */
export function openNewListSheet(app) {
  let name = '';
  let starter = '';
  let problem = '';
  let icon = '';
  let isIconChosen = false;
  const starters = Object.keys(LIST_STARTERS).filter((title) => !listNameProblem(app.account, title));

  const sheet = app.openSheet({
    draw: () => h`${sheetHead('Listas', 'muted')}<h2 id="sheet-title">Nova lista</h2>
      ${textField('name', 'Nome da lista', name, { maxlength: LIST_LIMITS.name, placeholder: 'Ex.: Farmácia', enterkeyhint: 'done' })}
      ${
        starters.length > 0 &&
        h`${sheetLabel('Ou comece por uma pronta')}<div class="chips">${starters.map((title) =>
          chip({ title, selected: title === starter, data: { action: 'starter', name: title } }),
        )}</div>`
      }${sheetLabel('Ícone, se quiser')}${iconPicker({ label: 'Ícone da lista', icons: LIST_ICONS, selected: icon })}
      ${sheetFoot(problem, 'Criar lista')}`,
    inputs: {
      name({ value }) {
        name = value;
      },
    },
    changes: {
      // Enter no nome cria. Só sair do campo, não.
      name: (input) => input.matches(':focus') && save(),
    },
    actions: {
      starter({ name: title }) {
        starter = starter === title ? '' : title;
        name = starter;
        if (!isIconChosen) icon = STARTER_ICONS[starter] || '';
        problem = '';
        sheet.redraw();
      },
      icon({ icon: picked }) {
        icon = icon === picked ? '' : picked;
        isIconChosen = true;
        sheet.redraw();
      },
      save,
    },
  });

  async function save() {
    problem = listNameProblem(app.account, name);
    if (problem) {
      sheet.redraw();
      return sheet.focus('[name=name]');
    }
    await sheet.close();
    createList(app, name.trim(), name.trim() === starter, icon);
  }
}
