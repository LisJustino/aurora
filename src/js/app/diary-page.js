// A página de um dia: o humor e o texto. Vale na tela do Diário e na folha de um dia que passou.
import { DIARY_MOODS, DIARY_TEXT_MAX, diaryEntryFor, upsertDiaryEntry } from '../features/home/diary.js';
import { moodPicker } from '../ui/mood.js';
import { h } from '../utils/dom.js';

const PAUSE = 800;
export const MOODS = DIARY_MOODS.map(([value, , title]) => ({ value, title }));

/**
 * O texto é guardado quando a pessoa para de escrever, sai do campo ou sai do app.
 * @param {import('./app.js').App} app
 * @param {() => string} dayOf
 */
export function diaryPage(app, dayOf) {
  let timer = 0;
  /** @type {{ day: string, text: string } | null} */
  let pending = null;

  const change = (day, patch) =>
    app.change((draft) => {
      draft.diary = upsertDiaryEntry(draft.diary, day, patch);
    });

  function keep() {
    window.clearTimeout(timer);
    if (!pending) return;
    const { day, text } = pending;
    pending = null;
    change(day, { text });
  }
  document.addEventListener('visibilitychange', () => document.hidden && keep(), { signal: app.signal });

  return {
    keep,
    draw(placeholder) {
      const { text = '', mood = null } = diaryEntryFor(app.account.diary, dayOf()) || {};
      return h`${moodPicker(MOODS, mood)}<label class="journal-label" for="journal-${dayOf()}">O que aconteceu e como você se sentiu?</label><textarea id="journal-${dayOf()}" class="journal-field" name="diary" maxlength="${DIARY_TEXT_MAX}"
        aria-label="Escreva sobre o dia" placeholder="${placeholder}">${text}</textarea>`;
    },
    actions: {
      mood({ value }) {
        keep();
        const day = dayOf();
        const mood = Number(value);
        const isSame = diaryEntryFor(app.account.diary, day)?.mood === mood;
        change(day, { mood: isSame ? null : mood });
        app.draw();
      },
    },
    inputs: {
      diary({ value }) {
        pending = { day: dayOf(), text: value };
        window.clearTimeout(timer);
        timer = window.setTimeout(keep, PAUSE);
      },
    },
    // Sem redesenhar: a folha mudaria de altura e o toque no botão de fechar cairia fora dele.
    changes: { diary: keep },
  };
}
