// "Meu dia" no Planejar: o modelo do dia (compromissos, tarefas com hora e horários
// livres), usado pela Home, pelo encaixe e pela captura do Planejar. Os cartões antigos
// (as 3 do dia, dia em blocos, rotinas) saíram na Parte 2: o Hoje novo tem foco único,
// captura e listas; as rotinas voltam na Parte 5.
import { today } from '../utils/dates.js';
import { busyBlocks, DAY_END, DAY_START, freeSlots, toMinutes } from '../features/planning/day-blocks.js';
import { calendarEventsOn } from './google-agenda.js';
import { plannedTasks } from './state.js';

const isAgendaCopy = (task) => String(task.groupId || '').startsWith('google-calendar:');
const nowMinutes = () => {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
};

// Tarefas de hoje (e atrasadas) que ainda não têm hora: são as que dá para encaixar nos horários livres.
export function dayModel(day = today()) {
  const tasks = plannedTasks().filter((task) => !isAgendaCopy(task));
  const timed = tasks.filter((task) => task.dueDate === day && toMinutes(task.time) !== null);
  const events = calendarEventsOn(day, { respectFilters: false });
  const blocks = busyBlocks({
    events: events.map((event) => ({ ...event, time: event.allDay ? '' : event.time })),
    tasks: timed,
  });
  const from = day === today() ? Math.ceil(nowMinutes() / 15) * 15 : 0;
  const slots = freeSlots(blocks, { start: DAY_START, end: DAY_END, from });
  const unplaced = tasks
    .filter((task) => !task.done && task.dueDate && task.dueDate <= day && toMinutes(task.time) === null)
    .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || '') || (a.order || 0) - (b.order || 0));
  return { day, tasks, events, blocks, slots, unplaced, allDay: events.filter((event) => event.allDay) };
}
