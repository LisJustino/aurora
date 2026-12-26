import { pastItems, undatedTasks } from '../../features/day/items.js';
import { capitalize, relativeDay, weekdayName } from '../../features/day/labels.js';
import { calendarLimits, dayNote, dayState, markedItems, monthDays } from '../../features/planning/calendar.js';
import { setDay } from '../../features/planning/edit-task.js';
import { monthGrid } from '../../ui/calendar.js';
import { periodNav } from '../../ui/controls.js';
import { duo, itemIcon } from '../../ui/icons.js';
import { block, list, listRow } from '../../ui/lists.js';
import { sun } from '../../ui/sun.js';
import { dayDiff, MESES_L, shiftMonth } from '../../utils/dates.js';
import { $, h } from '../../utils/dom.js';
import { dayCapture } from '../day-entry.js';
import { comingRow, dayPath, pastRow } from '../path.js';
import { planHeader } from './plan-header.js';

const EMPTY_TIME = { bill: 'vence', invoice: 'vence', income: 'entra' };
const monthOf = (day) => day.slice(0, 7);

const quiet = (title, note = '') => list([listRow({ lead: duo('sun'), title, note })]);

function monthTitle(month, today) {
  const name = capitalize(MESES_L[Number(month.slice(5)) - 1]);
  return month.slice(0, 4) === today.slice(0, 4) ? name : `${name} de ${month.slice(0, 4)}`;
}

function dayTitle(day, today) {
  const isNear = Math.abs(dayDiff(day, today)) < 2;
  return capitalize(isNear ? relativeDay(day, today) : `${weekdayName(day)}, ${Number(day.slice(8))}`);
}

/** @param {import('../app.js').App} app */
export function calendarScreen(app) {
  let { today } = app;
  let day = today;
  let month = monthOf(today);
  let doneOpen = false;

  const loadMonth = () => app.agenda.load(`${month}-01`, `${shiftMonth(month, 1)}-01`);

  function showMonth(next) {
    month = next;
    loadMonth();
    app.draw();
  }

  /** O app ficou aberto e o dia virou: quem olhava hoje continua em hoje. */
  function followToday() {
    if (today === app.today) return;
    if (day === today) {
      day = app.today;
      month = monthOf(day);
    }
    today = app.today;
  }

  function pastDay(account, share) {
    const items = pastItems(account, day, app.events);
    if (share === null && !items.length) return quiet('Nada registrado neste dia');
    return h`${
      share !== null &&
      h`<div class="day-sun">${sun(4, Math.round(share * 4))}<p>${capitalize(dayState(share))}.</p></div>`
    }<ol class="path">${items.map((item) => pastRow(item, day))}</ol>`;
  }

  function dayContent(account, share) {
    if (day < today) return pastDay(account, share);
    if (day === today) {
      const { items } = app;
      if (!items.length) return quiet('Dia livre', 'Escreva aqui embaixo o que precisa fazer.');
      return h`${dayPath({ items, today, doneOpen, compact: true })}${
        items.every(({ done }) => done) && quiet('Dia resolvido', 'Nada mais precisa de você hoje.')
      }`;
    }
    const items = markedItems(account, day, { today, events: app.events, hasCycle: app.hasCycle });
    return items.length
      ? h`<ol class="path">${items.map((item) => comingRow(item, day, EMPTY_TIME[item.kind]))}</ol>`
      : quiet('Nada marcado', 'Escreva aqui embaixo o que entra neste dia.');
  }

  const undatedRow = (item) =>
    listRow({
      lead: itemIcon(item),
      title: h`<button class="row-title" type="button" data-action="open" data-key="${item.key}">${item.title}</button>`,
      trail: h`<button class="btn btn-light btn-sm" type="button" data-action="today" data-key="${item.key}"
        aria-label="Hoje, ${item.title}">Hoje</button>`,
    });

  return {
    onShow: loadMonth,
    draw() {
      followToday();
      const { account, events } = app;
      const limits = calendarLimits(account, today);
      const days = monthDays(account, month, { today, events, hasCycle: app.hasCycle });
      const { share, holiday } = (
        monthOf(day) === month ? days : monthDays(account, monthOf(day), { today, events, hasCycle: app.hasCycle })
      ).get(day);
      const undated = undatedTasks(account, today);
      const nav = periodNav({
        title: '',
        previous: month > limits.first && { action: 'month', month: shiftMonth(month, -1) },
        next: month < limits.last && { action: 'month', month: shiftMonth(month, 1) },
        back: {
          title: 'Hoje',
          data: { action: 'back-to-today' },
          isHere: day === today && month === monthOf(today),
        },
      });
      const grid = monthGrid({
        month,
        today,
        selected: day,
        firstDay: account.settings.look?.weekStart === 0 ? 0 : 1,
        dayOf: (date) => ({ ...days.get(date), note: dayNote({ day: date, today, ...days.get(date) }) }),
      });
      return h`${planHeader('calendario', undefined, app.account.settings.prefs)}
        <div class="two-columns"><section class="block">
          <div class="block-head"><h2>${monthTitle(month, today)}</h2>${nav}</div>${grid}
          <p class="form-text">Quanto mais escuro o dia, mais você resolveu.</p></section>
        <div>${block(
          dayTitle(day, today),
          h`${holiday && h`<p class="holiday">${holiday}, feriado nacional</p>`}${dayContent(account, share)}`,
        )}
        ${undated.length > 0 && block('Sem data', list(undated.map(undatedRow)))}</div></div>`;
    },
    capture: () => dayCapture(app, day > today ? day : today),
    actions: {
      month: ({ month: next }) => showMonth(next),
      'back-to-today'() {
        day = today;
        showMonth(monthOf(today));
        $('.calendar [aria-current=date]').focus({ preventScroll: true });
      },
      day({ day: next }) {
        day = next;
        app.draw();
      },
      today({ key }) {
        const id = key.slice('task:'.length);
        const undo = app.change((draft) => {
          const task = draft.tasks.find((other) => other.id === id);
          if (task) setDay(draft, task, app.today, app.context());
        });
        app.drawSmoothly();
        app.say('Entrou em hoje', undo);
      },
      'done-group'() {
        doneOpen = !doneOpen;
        app.drawSmoothly();
      },
    },
  };
}
