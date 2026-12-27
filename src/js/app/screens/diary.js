import { capitalize, relativeDay } from '../../features/day/labels.js';
import { diaryEntryFor, diaryHistory, diaryMood, diaryPromptFor } from '../../features/home/diary.js';
import { pickerChip } from '../../ui/controls.js';
import { DRAWINGS } from '../../ui/drawings.js';
import { block, emptyState, list, listRow } from '../../ui/lists.js';
import { journalPage, moodSun } from '../../ui/mood.js';
import { isDay } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { diaryPage } from '../diary-page.js';
import { openDiarySheet } from '../sheets/diary.js';
import { careHeader } from './care-header.js';

const PAGE = 30;
const QUIET = 'Escreva aqui, do seu jeito e sem pressa.';

/** @param {import('../app.js').App} app */
export function diaryScreen(app) {
  let shown = PAGE;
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
        )}</div></div><div>${
          past.length
            ? block(
                'Antes',
                h`${list(past.slice(0, shown).map(dayRow))}${
                  past.length > shown &&
                  h`<div class="actions block-actions"><button class="btn btn-light" type="button" data-action="more">Mostrar mais</button></div>`
                }`,
              )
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
      page: ({ day }) => openDiarySheet(app, day),
      ask() {
        asked += 1;
        app.draw();
        document.querySelector('.journal-field')?.focus();
      },
      more() {
        shown += PAGE;
        app.draw();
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
        if (value < app.today) openDiarySheet(app, value);
      },
    },
  };
}
