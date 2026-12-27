import { areaHelpButton } from '../area-help.js';
import { dayShare, pastDayShare, plannedItems, upcomingBills } from '../../features/day/items.js';
import { fullDay } from '../../features/day/labels.js';
import { dayPart, farewell, greeting } from '../../features/day/mood-of-day.js';
import { list, listRow } from '../../ui/lists.js';
import { sun } from '../../ui/sun.js';
import { brl } from '../../utils/currency.js';
import { addDays, pk, shortDate, weekStart } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { dayCapture } from '../day-entry.js';
import { comingRow, dayHead, dayPath } from '../path.js';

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

/** @param {import('../app.js').App} app */
export function todayScreen(app) {
  let doneOpen = false;
  /** Com "uma coisa de cada vez", o resto do dia só aparece se a pessoa pedir. */
  let showsAll = false;

  return {
    draw({ fresh = false } = {}) {
      const { account, events, today, items } = app;
      const [next, ...others] = items.filter((item) => !item.done);
      const { now } = app.context();
      const { profile } = account.settings;
      const [name] = (profile.preferredName || profile.name || '').trim().split(/\s+/);
      const tomorrow = addDays(today, 1);
      const planned = plannedItems(account, tomorrow, { today, events, hasCycle: app.hasCycle });
      const head = dayHead(items, {
        date: fullDay(today),
        help: areaHelpButton('hoje'),
        fresh,
        around: { part: dayPart(now), hello: greeting(items, now, name), goodbye: farewell(now, name, planned) },
      });
      if (account.settings.prefs.oneAtATime && next && !showsAll)
        return h`${head}<div class="narrow">${dayPath({ items: [next], today, doneOpen: false })}${
          others.length > 0 &&
          h`<div class="actions block-actions"><button class="btn btn-light" type="button" data-action="show-all">Ver o dia todo</button></div>`
        }</div>`;
      const after =
        planned.length > 0 &&
        h`<li class="path-item path-label" data-item="amanha"><h2>Amanhã</h2></li>${planned.map((item) => comingRow(item, tomorrow))}`;
      return h`${head}
        <div class="with-aside"><div>${items.length + planned.length > 0 && dayPath({ items, today, doneOpen, after })}</div>
        <aside>${week(account, items, today)}${nextBills(account, today)}</aside></div>`;
    },
    capture: () => dayCapture(app, app.today),
    onShow() {
      showsAll = false;
    },
    actions: {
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
