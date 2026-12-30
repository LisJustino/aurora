import { capitalize, dateLabel, relativeDay } from '../../features/day/labels.js';
import {
  diaryDays,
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
import { emptyState } from '../../ui/lists.js';
import { dayCard, memoryPage, moodMonth, moodPicker } from '../../ui/mood.js';
import { addDays, isDay, MESES_L, pk, shiftMonth } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { diaryPage, MOODS } from '../diary-page.js';
import { openDiarySheet } from '../sheets/diary.js';
import { careHeader } from './care-header.js';

const MEMORY_LENGTH = 280;
const WEEK = 7;
const LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const QUESTION = 'Como foi o seu dia?';
const QUIET = 'Escreva aqui, do seu jeito e sem pressa.';

/** @param {import('../app.js').App} app */
export function diaryScreen(app) {
  /** A semana fica à vista. O mês, só quando a pessoa pede. */
  let isMonth = false;
  /** O mês à vista, `AAAA-MM`. Vazio é o de agora. */
  let chosenMonth = '';
  /** Quantas perguntas a pessoa já pediu hoje. */
  let asked = 0;
  /** O dia tocado no mês. Vazio é o mais recente com página. */
  let chosenDay = '';
  /** O campo de hoje só abre quando a pessoa pede. */
  let isWriting = false;
  const page = diaryPage(app, () => app.today);

  const thisMonth = () => app.today.slice(0, 7);
  const monthName = (month) =>
    `${capitalize(MESES_L[Number(month.slice(5)) - 1])}${month.slice(0, 4) === app.today.slice(0, 4) ? '' : ` de ${month.slice(0, 4)}`}`;

  /** As páginas do mês, ou todas se ele vier vazio, da mais nova para a mais antiga. A de hoje entra na frente. */
  function pagesOf(month) {
    const { diary } = app.account;
    const today = diaryEntryFor(diary, app.today);
    const past = diaryHistory(diary, app.today).map(({ date }) => diaryEntryFor(diary, date));
    return [...(today ? [today] : []), ...past]
      .filter(({ date }) => date.startsWith(month))
      .map(({ date, text, mood }) => ({ date, text: String(text || '').trim(), mood: diaryMood(mood) }));
  }

  /** O que cada dia mostra e se dá para tocar nele. */
  const dayView = ({ day, hasPage, mood }) => ({
    day,
    hasPage,
    mood,
    number: Number(day.slice(8)),
    label: [dateLabel(day), hasPage ? diaryMood(mood)?.[2] || 'com página' : 'sem página'].join(', '),
    isToday: day === app.today,
    opens: day <= app.today,
  });

  /** Os últimos sete dias, com hoje na ponta. */
  function week(selected) {
    const days = diaryDays(app.account.diary, addDays(app.today, 1 - WEEK), app.today).map(dayView);
    return h`<section class="block"><h2>Últimos 7 dias<button class="btn btn-light btn-sm" type="button" data-action="span" data-value="month">Ver o mês</button></h2>${moodMonth(
      {
        label: 'Últimos 7 dias',
        letters: days.map(({ day }) => (day === app.today ? 'hoje' : LETTERS[pk(day).getDay()])),
        blanks: 0,
        days,
        selected,
        isWeek: true,
      },
    )}</section>`;
  }

  function wholeMonth(month, selected) {
    const { diary, settings } = app.account;
    const history = diaryHistory(diary, app.today);
    const oldest = history.length ? history[history.length - 1].date.slice(0, 7) : month;
    const firstDay = settings.look?.weekStart === 0 ? 0 : 1;
    const nav = periodNav({
      title: '',
      previous: oldest < month && { action: 'month', value: shiftMonth(month, -1) },
      next: month < thisMonth() && { action: 'month', value: shiftMonth(month, 1) },
      back: { title: 'Semana', data: { action: 'span', value: 'week' } },
    });
    return h`<section class="block"><h2>${monthName(month)}<span>${nav}</span></h2>${moodMonth({
      label: monthName(month),
      letters: LETTERS.map((_, index) => LETTERS[(index + firstDay) % 7]),
      blanks: (pk(`${month}-01`).getDay() + 7 - firstDay) % 7,
      days: diaryMonth(diary, month).map(dayView),
      selected,
    })}</section>`;
  }

  /** Os dias e, embaixo, o que foi escrito no dia tocado ou na última página com texto. */
  function past() {
    const month = chosenMonth || thisMonth();
    const pages = pagesOf(isMonth ? month : '');
    const shown = pages.find(({ date }) => date === chosenDay) || pages.find(({ text }) => text);
    const card =
      shown &&
      dayCard({
        title: [
          shown.date === app.today ? 'Hoje' : capitalize(relativeDay(shown.date, app.today)),
          shown.mood?.[2].toLowerCase(),
        ]
          .filter(Boolean)
          .join(' · '),
        mood: shown.mood?.[0] ?? null,
        text: shown.date === app.today ? shown.text : diaryPreview(shown.text, MEMORY_LENGTH),
        data: shown.date === app.today ? { action: 'write' } : { action: 'page', day: shown.date },
      });
    return h`${isMonth ? wholeMonth(month, shown?.date) : week(shown?.date)}${card}`;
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

  /** Abre a página de um dia. Fora da semana, o mês dele fica à vista. */
  function openPage(day) {
    if (day <= addDays(app.today, -WEEK)) isMonth = true;
    chosenMonth = day.slice(0, 7);
    chosenDay = day;
    openDiarySheet(app, day);
  }

  /** Hoje: o humor com um toque e o botão que abre o campo. Com texto, o cartão embaixo já mostra tudo. */
  function invite(written) {
    const hasText = Boolean(written?.text?.trim());
    return h`<h2 class="diary-title">${hasText ? 'Sua página de hoje' : QUESTION}</h2>${
      !hasText && moodPicker(MOODS, written?.mood ?? null)
    }<button class="btn btn-primary journal-save" type="button" data-action="write">${hasText ? 'Continuar escrevendo' : 'Escrever sobre hoje'}</button>`;
  }

  const writing = () => h`<h2 class="diary-title">${QUESTION}</h2>
        ${page.draw(asked ? diaryPromptFor(app.today, asked - 1) : QUIET)}
        <button class="btn btn-primary journal-save" type="button" data-action="save">Salvar no diário</button>
        <button class="btn chip journal-ask" type="button" data-action="ask">${asked ? 'Outra pergunta' : 'Me faça uma pergunta'}</button>`;

  function write() {
    isWriting = true;
    app.draw();
    const field = /** @type {HTMLTextAreaElement | null} */ (document.querySelector('.journal-field'));
    field?.focus();
    field?.setSelectionRange(field.value.length, field.value.length);
  }

  return {
    onShow() {
      isMonth = false;
      chosenMonth = '';
      chosenDay = '';
      isWriting = false;
      page.keep();
    },
    draw() {
      const { diary, settings } = app.account;
      const hasPages = diaryHistory(diary, app.today).length > 0 || Boolean(diaryEntryFor(diary, app.today));
      const written = diaryEntryFor(diary, app.today);
      const start =
        !hasPages &&
        emptyState({
          drawing: DRAWINGS.diary,
          title: 'Uma frase já basta',
          text: 'O que você escrever em cada dia fica guardado aqui.',
        });
      return h`${careHeader('diario', settings)}<div class="answer-columns diary"><div>${start}${isWriting ? writing() : invite(written)}</div><div>${hasPages && past()}<div class="journal-more">${pickerChip({ type: 'date', name: 'other-day', title: 'Escrever em outro dia' })}</div>${memory()}</div></div>`;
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
        isWriting = false;
        chosenMonth = '';
        chosenDay = app.today;
        app.draw();
        app.say('Guardado no seu diário');
        /** @type {HTMLElement | null} */ (document.querySelector('.day-card button'))?.focus();
      },
      write,
      page: ({ day }) => openPage(day),
      // No mês, o primeiro toque mostra o dia. Sem página, ou já mostrado, abre.
      pick({ day }) {
        const shown = /** @type {HTMLElement | null} */ (document.querySelector('.mood-month [aria-pressed="true"]'));
        if (diaryEntryFor(app.account.diary, day) && day !== shown?.dataset.day) {
          chosenDay = day;
          return app.draw();
        }
        if (day === app.today) return write();
        openPage(day);
      },
      span({ value }) {
        isMonth = value === 'month';
        chosenMonth = '';
        chosenDay = '';
        app.draw();
        /** @type {HTMLElement | null} */ (document.querySelector('.diary [data-action="span"]'))?.focus();
      },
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
