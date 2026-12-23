// @ts-check
// O que o Ciclo põe no dia: a pílula e a consulta. Só entra com a área ligada e a autorização dada.
import { editDay } from './day-log.js';
import { goalOf, pillToday } from './overview.js';

const toHour = (time) => {
  const [hour, minute] = String(time || '')
    .split(':')
    .map(Number);
  return Number.isInteger(hour) && Number.isInteger(minute) ? hour + minute / 60 : null;
};

const item = (kind, id, title, day, extra) => ({
  key: `${kind}:${id}`,
  kind,
  id,
  title,
  day,
  hour: null,
  moment: '',
  done: false,
  late: false,
  priority: 0,
  ...extra,
});

function pillItems(account, day, goal, isDiscreet) {
  if (!goal.pill?.onToday) return [];
  const pack = pillToday(goal, day);
  if (!pack?.pill) return [];
  return [
    item('pill', 'hoje', isDiscreet ? 'Tomar o remédio' : 'Tomar a pílula', day, {
      hour: toHour(goal.pill.time),
      done: account.cycleLog[day]?.medicationTaken === true,
      note: isDiscreet ? '' : `Comprimido ${pack.pill} de ${pack.active}`,
    }),
  ];
}

const hides = ({ settings }) => settings.prefs.cycleDiscreet === true;

/** @param {any} account @returns {import('../day/describe.js').DayItem[]} */
export const appointmentItems = (account) =>
  (goalOf(account).appointments || []).map(({ id, date, title, time, done }) =>
    item('appointment', id, hides(account) ? 'Consulta' : title, date, { hour: toHour(time), done: done === true }),
  );

/** @param {any} account @param {string} day @returns {import('../day/describe.js').DayItem[]} */
export const cycleItems = (account, day) => [
  ...pillItems(account, day, goalOf(account), hides(account)),
  ...appointmentItems(account).filter((appointment) => appointment.day === day),
];

/** @param {any} account @param {{ kind: string, id: string, done: boolean, day: string }} target */
export function toggleCycleItem(account, { kind, id, done, day }) {
  if (kind === 'pill')
    return editDay(account, day, (log) => {
      if (done) delete log.medicationTaken;
      else log.medicationTaken = true;
    });
  const goal = goalOf(account);
  account.settings.prefs.cycleGoal = {
    ...goal,
    appointments: (goal.appointments || []).map((other) => (other.id === id ? { ...other, done: !done } : other)),
  };
}
