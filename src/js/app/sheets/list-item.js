// Um item de uma lista sua: nome, ícone, dia e apagar. O que muda aqui já vale.
import { capitalize, relativeDay } from '../../features/day/labels.js';
import { dayOptions } from '../../features/planning/edit-task.js';
import {
  itemCount,
  LIST_ICONS,
  LIST_LIMITS,
  listsOf,
  removeListItem,
  MOST_ITEMS,
  renameListItem,
  sendListItem,
  setItemCount,
  setListItemDate,
  setListItemIcon,
} from '../../features/planning/lists.js';
import { iconButton, iconPicker, option, selectRow } from '../../ui/controls.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';
import { daySelect, OTHER_DAY, sheetLabel } from './form.js';

/** @param {import('../app.js').App} app @param {string} id */
export function openListItemSheet(app, id) {
  const find = () =>
    listsOf(app.account)
      .flatMap((list) => list.items)
      .find((item) => item.id === id);

  let isOtherDay = false;

  function edit(mutate) {
    const undo = app.change(mutate);
    app.draw();
    return undo;
  }

  const countRow = (count) =>
    h`<h3 class="sheet-label">Quantidade</h3><div class="stepper">${iconButton({
      title: 'Menos um',
      icon: 'dash-lg',
      disabled: count <= 1,
      data: { action: 'count', value: count - 1 },
    })}<b aria-live="polite">${count}</b>${iconButton({
      title: 'Mais um',
      icon: 'plus-lg',
      disabled: count >= MOST_ITEMS,
      data: { action: 'count', value: count + 1 },
    })}</div>`;

  function listRow() {
    const lists = listsOf(app.account);
    return (
      lists.length > 1 &&
      selectRow({
        label: 'Lista',
        selected: lists.find(({ items }) => items.some((item) => item.id === id))?.id,
        options: lists.map((list) => [list.id, list.name]),
        pick: 'send',
      })
    );
  }

  const dayRow = (date = '') =>
    daySelect({
      days: dayOptions(app.today),
      date,
      isOther: isOtherDay,
      action: 'day',
      fallback: app.today,
    });

  const sheet = app.openSheet({
    draw() {
      const item = find();
      if (!item) return '';
      const when = item.date ? capitalize(relativeDay(item.date, app.today)) : 'Sem data';
      return h`${sheetHead(when, 'muted')}<textarea class="title-field" id="sheet-title" name="title" rows="1"
          maxlength="${LIST_LIMITS.item}" enterkeyhint="done" aria-label="Nome">${item.title}</textarea>
        ${countRow(itemCount(item.title))}${listRow()}${dayRow(item.date)}
        ${sheetLabel('Ícone, se quiser')}${iconPicker({ label: 'Ícone do item', icons: LIST_ICONS, selected: item.icon })}
        <div>${option({ title: 'Apagar', icon: 'trash3', danger: true, data: { action: 'remove' } })}</div>`;
    },
    actions: {
      count({ value }) {
        edit((draft) => setItemCount(draft, id, Number(value)));
        sheet.redraw();
      },
      send({ value }) {
        edit((draft) => sendListItem(draft, id, value));
        sheet.redraw();
      },
      day({ day }) {
        isOtherDay = day === OTHER_DAY;
        if (!isOtherDay) edit((draft) => setListItemDate(draft, id, day));
        sheet.redraw();
      },
      icon({ icon }) {
        edit((draft) => setListItemIcon(draft, id, find().icon === icon ? '' : icon));
        sheet.redraw();
      },
      async remove() {
        await sheet.close();
        const undo = edit((draft) => removeListItem(draft, id, app.context().now));
        app.say('Foi para a lixeira', undo);
      },
    },
    changes: {
      title: ({ value }) => edit((draft) => renameListItem(draft, id, value)),
      day({ value }) {
        edit((draft) => setListItemDate(draft, id, value));
        sheet.redraw();
      },
    },
  });
}
