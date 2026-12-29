import { areaHelpButton } from '../area-help.js';
import { plannedItems } from '../../features/day/items.js';
import { firstMoves } from '../../features/day/first-moves.js';
import { nextStepDue } from '../../features/day/next-steps.js';
import { fullDay } from '../../features/day/labels.js';
import { dayPart, farewell, greeting } from '../../features/day/mood-of-day.js';
import { duo } from '../../ui/icons.js';
import { block, list, listRow } from '../../ui/lists.js';
import { isAreaOn } from '../../features/cycle/access.js';
import { diaryEntryFor } from '../../features/home/diary.js';
import { holidayText } from '../../features/planning/holidays.js';
import { moodPicker } from '../../ui/mood.js';
import { addDays } from '../../utils/dates.js';
import { h, raw } from '../../utils/dom.js';
import { captureSlot } from '../capture.js';
import { diaryPage, MOODS } from '../diary-page.js';
import { dayCapture } from '../day-entry.js';
import { hrefOf } from '../navigation.js';
import { comingRow, dayHead, dayList, nowCard } from '../path.js';
import { openCycleDaySheet } from '../sheets/cycle-day.js';
import { openDiarySheet } from '../sheets/diary.js';
import { openNewTaskSheet } from '../sheets/new-item.js';

const FIRST_MOVES = {
  write: {
    title: 'Escrever o que falta hoje',
    note: 'Como “dentista às 17h”',
    lead: duo('pencil'),
    data: { action: 'write' },
  },
  habit: { title: 'Escolher um hábito', note: 'Um só, para começar', lead: duo('heart'), href: hrefOf('habitos') },
  account: {
    title: 'Dizer onde fica o seu dinheiro',
    note: 'O nome da conta e quanto tem nela',
    lead: duo('bank2'),
    data: { action: 'new-account' },
  },
};

/** @param {import('../app.js').App} app */
export function todayScreen(app) {
  let doneOpen = false;
  /** Com "uma coisa de cada vez", o resto do dia só aparece se a pessoa pedir. */
  let showsAll = false;
  const page = diaryPage(app, () => app.today);

  /** O humor, o diário e os sintomas de hoje, de quem usa essas áreas. */
  function howItWas() {
    const { account, today, hasCycle } = app;
    const { areas, prefs, profile } = account.settings;
    const hasDiary = isAreaOn(areas, 'diary', profile);
    const logsCycle = hasCycle && prefs.cycleDiscreet !== true;
    if (!hasDiary && !logsCycle) return '';
    const entry = diaryEntryFor(account.diary, today);
    const isOver = !['manha', 'tarde'].includes(dayPart(app.context().now));
    return h`<section class="block"><h2>${isOver ? 'Como foi o seu dia?' : 'Como está o seu dia?'}</h2>${hasDiary && moodPicker(MOODS, entry?.mood ?? null)}<div class="actions">${
      hasDiary &&
      h`<button class="btn btn-light btn-sm" type="button" data-action="diary">${
        entry?.text.trim() ? 'Ler o que escrevi' : 'Escrever no diário'
      }</button>`
    }${
      logsCycle && h`<button class="btn btn-light btn-sm" type="button" data-action="symptoms">Anotar sintomas</button>`
    }</div></section>`;
  }

  return {
    draw({ fresh = false } = {}) {
      const { account, events, today, items } = app;
      const [next, ...others] = items.filter((item) => !item.done);
      const { now } = app.context();
      const { profile } = account.settings;
      const [name] = (profile.preferredName || profile.name || '').trim().split(/\s+/);
      const tomorrow = addDays(today, 1);
      const planned = plannedItems(account, tomorrow, { today, events, hasCycle: app.hasCycle });
      const moves = items.length + planned.length ? [] : firstMoves(account);
      const starts = moves.length > 0;
      const head = dayHead(items, {
        date: fullDay(today),
        holiday: holidayText(today),
        help: areaHelpButton('hoje'),
        fresh,
        // A paisagem e a frase são do dia sem nada por fazer. Com o que fazer, o sol basta.
        around: next
          ? undefined
          : {
              part: dayPart(now),
              hello: greeting(items, now, name, { isStarting: starts }),
              goodbye: farewell(now, name, planned),
            },
      });
      const current = next && nowCard(next, today);
      if (account.settings.prefs.oneAtATime && next && !showsAll)
        return h`<div class="today narrow">${head}${current}${
          others.length > 0 &&
          h`<div class="actions block-actions"><button class="btn btn-light" type="button" data-action="show-all">Ver o dia todo</button></div>`
        }${raw(captureSlot)}</div>`;
      const after =
        planned.length > 0 &&
        h`<section class="block"><h2>Amanhã</h2><ol class="path is-list">${planned.map((item) => comingRow(item, tomorrow, ''))}</ol></section>`;
      const nextStep =
        nextStepDue(account, items) &&
        block(
          'Para amanhã, se quiser',
          h`<p class="lead">Um hábito pequeno, só um para começar.</p><div class="actions"><a class="btn btn-primary" href="${hrefOf('habitos')}">Escolher um hábito</a><button class="btn btn-light" type="button" data-action="dismiss-next-step">Agora não</button></div>`,
        );
      return h`<div class="answer-columns has-rest today"><div>${head}${current}</div>
        <div>${raw(captureSlot)}${dayList({ items, today, doneOpen })}${
          starts && block('Por onde começar', list(moves.map((move) => listRow(FIRST_MOVES[move]))))
        }${after}</div><div>${nextStep}${!starts && howItWas()}</div></div>`;
    },
    capture: () => dayCapture(app, app.today),
    onShow() {
      showsAll = false;
    },
    actions: {
      ...page.actions,
      'dismiss-next-step'() {
        app.change((draft) => {
          draft.settings.prefs.nextStepDismissed = true;
        });
        app.draw();
      },
      diary: () => openDiarySheet(app, app.today),
      symptoms: () => openCycleDaySheet(app),
      // No celular Hoje não tem a caixa de escrever: abre o formulário de tarefa.
      write: () => (window.matchMedia('(min-width: 992px)').matches ? app.focusCapture() : openNewTaskSheet(app)),
      'new-account': () => app.money.account({}),
      'show-all'() {
        showsAll = true;
        app.drawSmoothly();
      },
      'done-group'() {
        doneOpen = !doneOpen;
        app.drawSmoothly();
      },
    },
  };
}
