import { areaHelpButton } from '../area-help.js';
import { dayShare, pastDayShare, plannedItems, upcomingBills } from '../../features/day/items.js';
import { firstMoves } from '../../features/day/first-moves.js';
import { nextStepDue } from '../../features/day/next-steps.js';
import { fullDay } from '../../features/day/labels.js';
import { dayPart, farewell, greeting } from '../../features/day/mood-of-day.js';
import { duo } from '../../ui/icons.js';
import { block, list, listRow } from '../../ui/lists.js';
import { sun } from '../../ui/sun.js';
import { isAreaOn } from '../../features/cycle/access.js';
import { diaryEntryFor } from '../../features/home/diary.js';
import { holidayText } from '../../features/planning/holidays.js';
import { moodPicker } from '../../ui/mood.js';
import { brl } from '../../utils/currency.js';
import { addDays, pk, shortDate, weekStart } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { diaryPage, MOODS } from '../diary-page.js';
import { dayCapture } from '../day-entry.js';
import { hrefOf } from '../navigation.js';
import { comingRow, dayHead, dayPath } from '../path.js';
import { openCycleDaySheet } from '../sheets/cycle-day.js';
import { openDiarySheet } from '../sheets/diary.js';
import { openNewTaskSheet } from '../sheets/new-item.js';

const WEEK_LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

const week = (account, items, today) => {
  const first = weekStart(today, account.settings.look?.weekStart === 0 ? 0 : 1);
  return h`<section><h2>Sua semana</h2><ol class="week-suns">${WEEK_LETTERS.map((_, index) => {
    const day = addDays(first, index);
    const share = day === today ? dayShare(items) : day < today ? pastDayShare(account, day) || 0 : 0;
    return h`<li class="${day === today && 'is-today'}">${sun(4, Math.round(share * 4))}
      <small><span aria-hidden="true">${WEEK_LETTERS[pk(day).getDay()]}</span><span class="visually-hidden">${fullDay(day)}${day <= today && `, ${Math.round(share * 100)}% resolvido`}</span></small></li>`;
  })}</ol></section>`;
};

const nextBills = (account, today) => {
  const bills = upcomingBills(account, today);
  return (
    bills.length > 0 &&
    h`<section><h2>Próximas contas</h2>${list(
      bills.map((bill) =>
        listRow({
          date: shortDate(bill.day),
          title: bill.title,
          trail: h`<span class="num">${brl(bill.cents)}</span>`,
        }),
      ),
    )}</section>`
  );
};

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
      const head = dayHead(items, {
        date: fullDay(today),
        holiday: holidayText(today),
        help: areaHelpButton('hoje'),
        fresh,
        around: {
          part: dayPart(now),
          hello: greeting(items, now, name, { isStarting: moves.length > 0 }),
          goodbye: farewell(now, name, planned),
        },
      });
      if (account.settings.prefs.oneAtATime && next && !showsAll)
        return h`${head}<div class="narrow">${dayPath({ items: [next], today, doneOpen: false })}${
          others.length > 0 &&
          h`<div class="actions block-actions"><button class="btn btn-light" type="button" data-action="show-all">Ver o dia todo</button></div>`
        }</div>`;
      const after =
        planned.length > 0 &&
        h`<ol class="path path-tomorrow"><li class="path-item path-label" data-item="amanha"><h2>Amanhã</h2></li>${planned.map((item) => comingRow(item, tomorrow))}</ol>`;
      const nextStep =
        nextStepDue(account, items) &&
        block(
          'Para amanhã, se quiser',
          h`<p class="lead">Um hábito pequeno, só um para começar.</p><div class="actions"><a class="btn btn-primary" href="${hrefOf('habitos')}">Escolher um hábito</a><button class="btn btn-light" type="button" data-action="dismiss-next-step">Agora não</button></div>`,
        );
      return h`${head}
        <div class="day-columns"><div>${items.length > 0 && dayPath({ items, today, doneOpen })}${moves.length > 0 && block('Por onde começar', list(moves.map((move) => listRow(FIRST_MOVES[move]))))}${nextStep}</div>${!moves.length && h`<div>${after}${howItWas()}</div>`}
        <aside>${week(account, items, today)}${nextBills(account, today)}</aside></div>`;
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
