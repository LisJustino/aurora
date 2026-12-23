// A página de um dia que passou.
import { capitalize, dateLabel, relativeDay } from '../../features/day/labels.js';
import { diaryEntryFor, upsertDiaryEntry } from '../../features/home/diary.js';
import { option } from '../../ui/controls.js';
import { dayDiff } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { diaryPage } from '../diary-page.js';
import { sheetHead } from '../sheet.js';

const RECENT = 7;

/** @param {import('../app.js').App} app @param {string} day */
export function openDiarySheet(app, day) {
  const page = diaryPage(app, () => day);
  const isRecent = dayDiff(app.today, day) < RECENT;
  const year = day.slice(0, 4) === app.today.slice(0, 4) ? '' : ` de ${day.slice(0, 4)}`;

  const sheet = app.openSheet({
    draw: () => h`${sheetHead(isRecent ? `${dateLabel(day)}${year}` : 'Diário', 'muted')}
      <h2 id="sheet-title">${isRecent ? capitalize(relativeDay(day, app.today)) : `${dateLabel(day)}${year}`}</h2>
      ${page.draw('O que ficou desse dia…')}<div>${
        diaryEntryFor(app.account.diary, day) &&
        option({ title: 'Apagar a página', icon: 'trash3', danger: true, data: { action: 'remove' } })
      }</div>`,
    actions: {
      ...page.actions,
      async remove() {
        page.keep();
        await sheet.close();
        const undo = app.change((draft) => {
          draft.diary = upsertDiaryEntry(draft.diary, day, { text: '', mood: null, photo: undefined });
        });
        app.drawSmoothly();
        app.say('Página apagada', undo);
      },
    },
    inputs: page.inputs,
    changes: page.changes,
    onClose() {
      page.keep();
      app.draw();
    },
  });
}
