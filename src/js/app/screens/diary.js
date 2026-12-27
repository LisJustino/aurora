import { capitalize, dateLabel, relativeDay } from '../../features/day/labels.js';
import {
  diaryEntryFor,
  diaryHistory,
  diaryMemory,
  diaryMonth,
  diaryMood,
  diaryPreview,
  diaryPromptFor,
  hideMemory,
} from '../../features/home/diary.js';
import { periodNav, pickerChip } from '../../ui/controls.js';
import { DRAWINGS } from '../../ui/drawings.js';
import { emptyState, list, listRow } from '../../ui/lists.js';
import { journalPage, memoryPage, moodMonth, moodSun } from '../../ui/mood.js';
import { isDay, MESES_L, pk, shiftMonth } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { diaryPage } from '../diary-page.js';
import { openDiarySheet } from '../sheets/diary.js';
import { careHeader } from './care-header.js';

const MEMORY_LENGTH = 280;
const LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const QUIET = 'Escreva aqui, do seu jeito e sem pressa.';

/** @param {import('../app.js').App} app */
export function diaryScreen(app) {
  /** O mês à vista, `AAAA-MM`. Vazio é o de agora. */
  let chosenMonth = '';
  /** Quantas perguntas a pessoa já pediu hoje. */
  let asked = 0;
  /** O dia que aparece pronto para ler. Vazio enquanto a pessoa escreve. */
  let readDay = '';
  const page = diaryPage(app, () => app.today);

  const dayRow = ({ date, preview, mood }) =>
    listRow({
      title: preview || mood[2],
      note: capitalize(relativeDay(date, app.today)),
      lead: h`<span class="mood-mark">${moodSun(mood?.[0] ?? null)}</span>`,
      data: { action: 'page', day: date },
    });

  const thisMonth = () => app.today.slice(0, 7);
  const monthName = (month) =>
    `${capitalize(MESES_L[Number(month.slice(5)) - 1])}${month.slice(0, 4) === app.today.slice(0, 4) ? '' : ` de ${month.slice(0, 4)}`}`;

  function monthBlock(past) {
    const month = chosenMonth || thisMonth();
    const oldest = past.length ? past[past.length - 1].date.slice(0, 7) : month;
    const firstDay = app.account.settings.look?.weekStart === 0 ? 0 : 1;
    const days = diaryMonth(app.account.diary, month).map(({ day, hasPage, mood }) => ({
      day,
      hasPage,
      mood,
      number: Number(day.slice(8)),
      label: [dateLabel(day), hasPage ? diaryMood(mood)?.[2] || 'com página' : 'sem página'].join(', '),
      isToday: day === app.today,
      opens: day < app.today,
    }));
    const pages = past.filter(({ date }) => date.startsWith(month));
    const nav = periodNav({
      title: '',
      previous: oldest < month && { action: 'month', value: shiftMonth(month, -1) },
      next: month < thisMonth() && { action: 'month', value: shiftMonth(month, 1) },
    });
    return h`<section class="block"><h2>${monthName(month)}<span>${nav}</span></h2>${moodMonth({
      label: monthName(month),
      letters: LETTERS.map((_, index) => LETTERS[(index + firstDay) % 7]),
      blanks: (pk(`${month}-01`).getDay() + 7 - firstDay) % 7,
      days,
    })}${pages.length > 0 && list(pages.map(dayRow))}</section>`;
  }

  function memory() {
    const { diary, settings } = app.account;
    const found = diaryMemory(diary, app.today, settings.prefs.hiddenMemories);
    if (!found) return '';
    const { date, text, mood } = found.entry;
    const year = date.slice(0, 4) === app.today.slice(0, 4) ? '' : ` de ${date.slice(0, 4)}`;
    return memoryPage({
      title: found.title,
      text: diaryPreview(text, MEMORY_LENGTH),
      note: `${dateLabel(date)}${year}, ${diaryMood(mood)[2].toLowerCase()}`,
      day: date,
    });
  }

  /** Abre a página de um dia, e o mês dele fica à vista. */
  function openPage(day) {
    chosenMonth = day.slice(0, 7);
    openDiarySheet(app, day);
  }

  const writing = () => h`<h2 class="diary-title">Como foi o seu dia?</h2>
        ${page.draw(asked ? diaryPromptFor(app.today, asked - 1) : QUIET)}
        <button class="btn btn-primary journal-save" type="button" data-action="save">Salvar no diário</button>`;

  function reading({ text, mood }) {
    const [value, , title] = diaryMood(mood) || [];
    return h`<h2 class="diary-title" tabindex="-1">O seu dia</h2>${journalPage({ mood: value ? { value, title } : null, text: text.trim() })}
        <button class="btn btn-light journal-save" type="button" data-action="write">${text.trim() ? 'Continuar escrevendo' : 'Escrever sobre o dia'}</button>`;
  }

  return {
    onShow() {
      chosenMonth = '';
      page.keep();
      readDay = diaryEntryFor(app.account.diary, app.today)?.text.trim() ? app.today : '';
    },
    draw() {
      const { diary, settings } = app.account;
      const past = diaryHistory(diary, app.today);
      // A página some se foi apagada em outro aparelho, e o dia vira à meia-noite: nos dois casos volta o campo.
      const kept = readDay === app.today && diaryEntryFor(diary, app.today);
      return h`${careHeader('diario', settings)}<div class="two-columns"><div>${kept ? reading(kept) : writing()}
        <div class="journal-more">${!kept && h`<button class="btn chip" type="button" data-action="ask">${asked ? 'Outra pergunta' : 'Me faça uma pergunta'}</button>`}${pickerChip(
          { type: 'date', name: 'other-day', title: 'Escrever em outro dia' },
        )}</div>${memory()}</div><div>${
          past.length
            ? monthBlock(past)
            : emptyState({
                drawing: DRAWINGS.diary,
                title: 'Uma frase já basta',
                text: 'O que você escrever em cada dia fica guardado aqui.',
              })
        }</div></div>`;
    },
    actions: {
      ...page.actions,
      save() {
        page.keep();
        if (!diaryEntryFor(app.account.diary, app.today)) {
          app.say('Escreva algo ou escolha como foi o dia');
          document.querySelector('.journal-field')?.focus();
          return;
        }
        readDay = app.today;
        app.draw();
        app.say('Guardado no seu diário');
        /** @type {HTMLElement | null} */ (document.querySelector('.diary-title'))?.focus();
      },
      write() {
        readDay = '';
        app.draw();
        const field = /** @type {HTMLTextAreaElement | null} */ (document.querySelector('.journal-field'));
        field?.focus();
        field?.setSelectionRange(field.value.length, field.value.length);
      },
      page: ({ day }) => openPage(day),
      month({ value }) {
        chosenMonth = value;
        app.draw();
      },
      'hide-memory'({ day }) {
        const undo = app.change(({ settings: { prefs } }) => {
          prefs.hiddenMemories = hideMemory(prefs.hiddenMemories, day);
        });
        app.draw();
        app.say('Lembrança escondida', undo);
      },
      ask() {
        asked += 1;
        app.draw();
        document.querySelector('.journal-field')?.focus();
      },
    },
    inputs: page.inputs,
    changes: {
      ...page.changes,
      'other-day'(input) {
        const { value } = input;
        input.value = '';
        if (!isDay(value)) return;
        if (value > app.today) return app.say('Esse dia ainda não chegou');
        if (value < app.today) openPage(value);
      },
    },
  };
}
