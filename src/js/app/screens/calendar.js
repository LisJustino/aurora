import { pastItems, undatedTasks } from '../../features/day/items.js';
import { capitalize, relativeDay, weekdayName, whenLabel } from '../../features/day/labels.js';
import {
  calendarLimits,
  canMoveFrom,
  dayNote,
  dayState,
  markedItems,
  monthDays,
} from '../../features/planning/calendar.js';
import { setDay } from '../../features/planning/edit-task.js';
import { holidayText } from '../../features/planning/holidays.js';
import { moonPhases } from '../../features/planning/moon.js';
import { monthGrid } from '../../ui/calendar.js';
import { periodNav } from '../../ui/controls.js';
import { duo, itemIcon } from '../../ui/icons.js';
import { block, list, listRow } from '../../ui/lists.js';
import { moonStrip } from '../../ui/moon.js';
import { sun } from '../../ui/sun.js';
import { dayDiff, MESES_L, shiftMonth } from '../../utils/dates.js';
import { $, h } from '../../utils/dom.js';
import { dayCapture } from '../day-entry.js';
import { dragToDay } from '../drag-to-day.js';
import { comingRow, dayPath, pastRow } from '../path.js';
import { openDaySheet } from '../sheets/day.js';
import { wide } from '../wide.js';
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

  function moveTask(key, to) {
    const id = key.slice('task:'.length);
    const undo = app.change((draft) => {
      const task = draft.tasks.find((other) => other.id === id);
      if (task) setDay(draft, task, to, app.context());
    });
    app.drawSmoothly();
    app.say(to === app.today ? 'Entrou em hoje' : `Ficou para ${relativeDay(to, app.today)}`, undo);
  }

  dragToDay($('#page'), {
    canMove: (key, from) => canMoveFrom(app.account, key, { day: from || day, today }),
    canDrop: (to, from) => to >= today && to !== from,
    onDrop: moveTask,
    signal: app.signal,
  });

  const nameOf = (account, item, date) => ({
    key: item.key,
    title: item.title,
    time: item.hour === null ? '' : whenLabel({ ...item, late: false }, date),
    done: item.done,
    late: item.late || (date < today && !item.done && item.kind === 'task'),
    opens: !item.isFixed,
    moves: canMoveFrom(account, item.key, { day: date, today }),
  });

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
    }<ol class="path is-list">${items.map((item) => pastRow(item, day))}</ol>`;
  }

  function dayContent(account, share) {
    if (day < today) return pastDay(account, share);
    if (day === today) {
      const { items } = app;
      if (!items.length) return quiet('Dia livre', 'Adicione o que precisa fazer.');
      return h`${dayPath({ items, today, doneOpen })}${
        items.every(({ done }) => done) && quiet('Dia resolvido', 'Nada mais precisa de você hoje.')
      }`;
    }
    const items = markedItems(account, day, { today, events: app.events, hasCycle: app.hasCycle });
    return items.length
      ? h`<ol class="path is-list">${items.map((item) => comingRow(item, day, EMPTY_TIME[item.kind]))}</ol>`
      : quiet('Nada marcado', 'Adicione o que entra neste dia.');
  }

  function dayView(account) {
    const { share } = monthDays(account, monthOf(day), { today, events: app.events, hasCycle: app.hasCycle }).get(day);
    return h`${holidayText(day) && h`<p class="holiday">${holidayText(day)}</p>`}${dayContent(account, share)}`;
  }

  const undatedRow = (item) =>
    listRow({
      lead: itemIcon(item),
      title: h`<button class="row-title" type="button" data-action="open" data-key="${item.key}">${item.title}</button>`,
      trail: h`<button class="btn btn-light btn-sm" type="button" data-action="today" data-key="${item.key}"
        aria-label="Hoje, ${item.title}">Hoje</button>`,
    });

  const ownActions = {
    'done-group'() {
      doneOpen = !doneOpen;
      app.drawSmoothly();
    },
  };

  return {
    onShow: loadMonth,
    draw() {
      followToday();
      const { account, events } = app;
      const limits = calendarLimits(account, today);
      const days = monthDays(account, month, { today, events, hasCycle: app.hasCycle });
      const undated = undatedTasks(account, today);
      const nav = periodNav({
        title: monthTitle(month, today),
        previous: month > limits.first && { action: 'month', month: shiftMonth(month, -1) },
        next: month < limits.last && { action: 'month', month: shiftMonth(month, 1) },
        back: {
          title: 'Hoje',
          data: { action: 'back-to-today' },
          isHere: day === today && month === monthOf(today),
        },
      });
      const phases = account.settings.prefs.moonPhases ? moonPhases(month) : [];
      const grid = monthGrid({
        month,
        today,
        selected: day,
        firstDay: account.settings.look?.weekStart === 0 ? 0 : 1,
        dayOf(date) {
          const { items, ...state } = days.get(date);
          return {
            ...state,
            moonPhase: phases.find((phase) => phase.day === date)?.phase,
            note: dayNote({ day: date, today, ...state }),
            names: items.map((item) => nameOf(account, item, date)),
          };
        },
      });
      return h`${planHeader('calendario', nav, app.account.settings.prefs)}
        <div class="month-columns"><section class="block">
          ${grid}
          <p class="form-text">Quanto mais forte a cor do dia, mais você resolveu.</p>${phases.length > 0 && moonStrip(phases)}</section>
        <div>${!wide.matches && block(dayTitle(day, today), dayView(account))}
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
        // Com o mês na tela toda, o dia abre por cima.
        if (wide.matches)
          openDaySheet(app, {
            title: () => dayTitle(day, today),
            draw: () => dayView(app.account),
            actions: ownActions,
          });
      },
      today: ({ key }) => moveTask(key, app.today),
      ...ownActions,
    },
  };
}
