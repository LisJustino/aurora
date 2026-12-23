// Ideias de hábitos, por assunto. Tocar numa acrescenta e ela sai da lista.
import { addSuggestion } from '../../features/habits/edit-habit.js';
import { remainingHabitSuggestions, SUGGESTED_HABIT_CATEGORIES } from '../../features/habits/model.js';
import { chip } from '../../ui/controls.js';
import { icon, itemIcon } from '../../ui/icons.js';
import { list, listRow } from '../../ui/lists.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';

/** @param {import('../app.js').App} app */
export function openHabitIdeas(app) {
  let category = SUGGESTED_HABIT_CATEGORIES[0].id;

  const ideaRow = ({ id, name, icon: drawing }) =>
    listRow({
      title: name,
      lead: itemIcon({ kind: 'habit', icon: drawing }),
      trail: icon('plus-lg'),
      data: { action: 'add', id },
    });

  const sheet = app.openSheet({
    draw() {
      const ideas = remainingHabitSuggestions(app.account.habits).filter((idea) => idea.category === category);
      return h`${sheetHead('Hábitos', 'muted')}<h2 id="sheet-title">Ideias</h2>
        <div class="chips" role="group" aria-label="Assunto">${SUGGESTED_HABIT_CATEGORIES.map(({ id, title }) =>
          chip({ title, selected: id === category, data: { action: 'category', id } }),
        )}</div>${ideas.length ? list(ideas.map(ideaRow)) : h`<p class="muted">Você já tem todos daqui.</p>`}`;
    },
    actions: {
      category({ id }) {
        category = id;
        sheet.redraw();
      },
      add({ id }) {
        const undo = app.change((draft) => addSuggestion(draft, id));
        app.draw();
        app.say('Hábito criado', undo);
      },
    },
  });
}
