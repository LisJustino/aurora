// Tudo o que dá para anotar num dia do Ciclo, com busca.
import { NOTE_LENGTH, setNote, setWeight, toggleOption, TOPICS } from '../../features/cycle/day-log.js';
import { capitalize, dateLabel, relativeDay } from '../../features/day/labels.js';
import { periodNav, pickerChip } from '../../ui/controls.js';
import { field, textInput } from '../../ui/fields.js';
import { addDays, dayDiff, isDay } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { foundOptions, topicRow } from '../cycle-log.js';
import { sheetHead } from '../sheet.js';

const WEEK = 7;

/** @param {import('../app.js').App} app @param {string} [firstDay] */
export function openCycleDaySheet(app, firstDay = app.today) {
  let day = firstDay;
  let query = '';
  let open = '';
  let note = null;

  const log = () => app.account.cycleLog[day] || {};
  const title = () => (dayDiff(app.today, day) < WEEK ? capitalize(relativeDay(day, app.today)) : dateLabel(day));

  function keepNote() {
    if (note === null) return;
    const text = note;
    note = null;
    app.change((draft) => setNote(draft, day, text));
  }

  function goTo(next) {
    if (!isDay(next) || next > app.today) return;
    // O campo ainda em foco não troca de texto sozinho, e a anotação de um dia apareceria no outro.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    keepNote();
    day = next;
    app.draw();
  }

  function found() {
    const topics = foundOptions(log(), day, query);
    return topics.length
      ? topics.map(
          ({ title: name, color, chips }) =>
            h`<h3 class="sheet-label">${name}</h3><div class="chips" style="--duo:${color}">${chips}</div>`,
        )
      : h`<p class="muted">Nada com esse nome. Escreva na anotação.</p>`;
  }

  const weight = () => String(log().weightKg || '').replace('.', ',');

  const sheet = app.openSheet({
    draw: () => h`${sheetHead('Anotar', 'muted')}<div class="block-head"><h2 id="sheet-title">${title()}</h2>${periodNav(
      {
        title: '',
        previous: { action: 'go', day: addDays(day, -1) },
        next: day < app.today && { action: 'go', day: addDays(day, 1) },
      },
    )}</div>
      ${textInput('cycle-search', {
        name: 'search',
        type: 'search',
        autocomplete: 'off',
        'aria-label': 'Buscar o que anotar',
        placeholder: 'Buscar: cólica, sono, enjoo',
        value: query,
      })}<div class="cycle-topics">${
        query.trim() ? found() : TOPICS.map((topic) => topicRow(topic, { log: log(), day, open }))
      }</div>${
        !query.trim() &&
        h`${field('cycle-weight', 'Peso, em quilos', textInput('cycle-weight', { name: 'weight', inputmode: 'decimal', autocomplete: 'off', maxlength: 5, value: weight() }))}
        <div class="field"><label class="form-label" for="cycle-note">Anotação</label>
          <textarea class="form-control" id="cycle-note" name="note" rows="3" maxlength="${NOTE_LENGTH}">${log().note || ''}</textarea></div>
        <div class="chips">${pickerChip({ type: 'date', name: 'day', title: 'Ir para outro dia', value: day })}</div>`
      }`,
    actions: {
      go: ({ day: next }) => goTo(next),
      topic({ id }) {
        open = open === id ? '' : id;
        sheet.redraw();
      },
      log({ key, value }) {
        app.change((draft) => toggleOption(draft, day, key, value));
        app.draw();
      },
    },
    inputs: {
      search({ value }) {
        query = value;
        sheet.redraw();
      },
      note({ value }) {
        note = value;
      },
    },
    changes: {
      day: ({ value }) => goTo(value),
      note: keepNote,
      weight({ value }) {
        let isValid = true;
        app.change((draft) => {
          isValid = setWeight(draft, day, value);
        });
        if (!isValid) app.say('Confira o peso, em quilos');
        app.draw();
      },
    },
    onClose() {
      keepNote();
      app.draw();
    },
  });
}
