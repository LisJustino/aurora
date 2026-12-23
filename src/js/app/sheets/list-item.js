// Um item de uma lista sua: nome, ícone, dia e apagar. O que muda aqui já vale.
import { capitalize, relativeDay } from '../../features/day/labels.js';
import { dayOptions } from '../../features/planning/edit-task.js';
import {
  LIST_ICONS,
  LIST_LIMITS,
  listsOf,
  removeListItem,
  renameListItem,
  setListItemDate,
  setListItemIcon,
} from '../../features/planning/lists.js';
import { iconPicker, option } from '../../ui/controls.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';
import { daySelect, OTHER_DAY } from './form.js';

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
        ${dayRow(item.date)}
        ${iconPicker({ label: 'Ícone do item', icons: LIST_ICONS, selected: item.icon })}
        <div>${option({ title: 'Apagar', icon: 'trash3', danger: true, data: { action: 'remove' } })}</div>`;
    },
    actions: {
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
