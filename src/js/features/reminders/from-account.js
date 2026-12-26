// @ts-check
// Monta a agenda de lembretes a partir da conta aberta.
import { brl } from '../../utils/currency.js';
import { dk } from '../../utils/dates.js';
import { isAreaOn } from '../cycle/access.js';
import { cycleStats } from '../cycle/calculations.js';
import { isEventMirror, isListItem } from '../day/describe.js';
import { openBills } from '../day/items.js';
import { habitNotice } from '../habits/edit-habit.js';
import { habitDayOverview, habitIsComplete, habitIsSkipped } from '../habits/model.js';
import { buildReminderPlan, normalizeReminders } from './plan.js';

/**
 * @param {any} account
 * @param {{ now: Date, cycleConsent: boolean }} context sem autorização, o Ciclo não entra
 */
export function accountReminders(account, { now, cycleConsent }) {
  const { settings, tasks, habits } = account;
  const reminders = normalizeReminders(settings.prefs.reminders);
  if (!reminders.on) return [];
  const today = dk(now);
  const readsCycle = reminders.cycle && cycleConsent && isAreaOn(settings.areas, 'cycle', settings.profile);
  const bills = openBills(account, today);
  return buildReminderPlan({
    settings: reminders,
    now,
    bills: bills.map(({ day, title, cents = 0 }) => ({ date: day, label: title, cents })),
    billsDue: (day) => bills.filter((bill) => bill.day <= day).length,
    tasks: tasks.filter((task) => !isListItem(task) && !isEventMirror(task)),
    habitsMissing(day) {
      if (!settings.areas.habits) return 0;
      const { planned, completed } = habitDayOverview(habits, day);
      return Math.max(0, planned - completed);
    },
    habitNotices(day) {
      if (!settings.areas.habits) return [];
      return habitDayOverview(habits, day)
        .scheduled.map((habit) => ({ id: habit.id, name: habit.name, time: habitNotice(habit), habit }))
        .filter(({ time, habit }) => time && !habitIsComplete(habit, day) && !habitIsSkipped(habit, day));
    },
    nextPeriod: readsCycle ? cycleStats(account.cycleLog, account.cycle, today)?.next || null : null,
    cycleDiscreet: settings.prefs.cycleDiscreet === true,
    formatMoney: brl,
  });
}
