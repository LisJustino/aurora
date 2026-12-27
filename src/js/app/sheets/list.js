// Editar uma lista sua: nome, itens, ordem e apagar. O que muda aqui já vale.
import {
  duplicateList,
  LIST_ICONS,
  LIST_LIMITS,
  listNameProblem,
  listsOf,
  moveListItem,
  removeList,
  removeListItem,
  renameList,
  renameListItem,
  setListIcon,
} from '../../features/planning/lists.js';
import { iconButton, iconPicker, option } from '../../ui/controls.js';
import { icon } from '../../ui/icons.js';
import { h } from '../../utils/dom.js';
import { reorder } from '../reorder.js';
import { sheetHead } from '../sheet.js';

const itemField = ({ id, title }, index, { length }) => h`<li class="edit-row" data-item="${id}">
  <button class="icon-button is-quiet grip" type="button" data-grip
    aria-label="Mover ${title}, ${index + 1} de ${length}. Use as setas para cima e para baixo">${icon('grip-vertical')}</button>
  <input class="form-control" name="item" data-id="${id}" value="${title}" maxlength="${LIST_LIMITS.item}"
    autocomplete="off" enterkeyhint="done" aria-label="Item ${index + 1}">
  ${iconButton({ title: `Tirar ${title}`, icon: 'x-lg', data: { action: 'remove-item', id } })}</li>`;

/** @param {import('../app.js').App} app @param {string} id */
export function openListSheet(app, id) {
  let problem = '';
  const find = () => listsOf(app.account).find((list) => list.id === id);

  function edit(mutate) {
    const undo = app.change(mutate);
    app.draw();
    return undo;
  }

  const sheet = app.openSheet({
    draw() {
      const list = find();
      if (!list) return '';
      return h`${sheetHead('Lista', 'muted')}<textarea class="title-field" id="sheet-title" name="title" rows="1"
          maxlength="${LIST_LIMITS.name}" enterkeyhint="done" aria-label="Nome">${list.name}</textarea>
        <p class="field-error" role="alert">${problem}</p>
        ${iconPicker({ label: 'Ícone da lista', icons: LIST_ICONS, selected: list.icon })}
        <ul class="edit-rows">${list.items.map(itemField)}</ul>
        <div>${option({ title: 'Duplicar', icon: 'copy', data: { action: 'duplicate' } })}${option({ title: 'Apagar a lista', icon: 'trash3', danger: true, data: { action: 'remove' } })}</div>`;
    },
    onOpen: (area, signal) =>
      reorder(area, { signal, onMove: (itemId, to) => edit((draft) => moveListItem(draft, id, itemId, to)) }),
    actions: {
      icon({ icon: picked }) {
        edit((draft) => setListIcon(draft, id, find().icon === picked ? '' : picked));
        sheet.redraw();
      },
      'remove-item': ({ id: itemId }) => edit((draft) => removeListItem(draft, itemId, app.context().now)),
      async duplicate() {
        let copyId = '';
        await sheet.close();
        const undo = app.change((draft) => {
          copyId = duplicateList(draft, id, app.context().now);
        });
        if (!copyId) return app.say(`São até ${LIST_LIMITS.lists} listas`);
        app.openScreen('listas', copyId);
        app.say('Lista duplicada', undo);
      },
      async remove() {
        await sheet.close();
        const undo = app.change((draft) => removeList(draft, id, app.context().now));
        app.openScreen('listas');
        app.say('Lista apagada', undo);
      },
    },
    changes: {
      title({ value }) {
        problem = value.trim() ? listNameProblem(app.account, value, id) : '';
        edit((draft) => !problem && value.trim() && renameList(draft, id, value));
      },
      item: ({ value, dataset }) => edit((draft) => renameListItem(draft, dataset.id, value)),
    },
  });
}
