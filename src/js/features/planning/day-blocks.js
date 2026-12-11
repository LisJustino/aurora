// Planejar o dia em blocos: compromissos da agenda e tarefas com hora viram blocos numa linha do tempo,
// e o que sobra entre eles são os horários livres onde dá para encaixar as tarefas do dia.
export const DURATIONS = [15, 30, 45, 60, 90, 120, 180];
export const DEFAULT_DURATION = 30;
export const DAY_START = 7 * 60;
export const DAY_END = 22 * 60;

export const toMinutes = (time) => {
  if (!/^\d{2}:\d{2}$/.test(time || '')) return null;
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
};
export const toTime = (minutes) => {
  const value = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutes)));
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
};

export function normalizeDuration(value) {
  const minutes = Number(value);
  return Number.isInteger(minutes) && minutes >= 5 && minutes <= 12 * 60 ? minutes : null;
}

export function durationLabel(minutes) {
  if (!minutes) return '';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

// Monta os blocos ocupados do dia (ordenados) a partir de eventos { title, time, end?, allDay } e tarefas
// com hora { id, title, time, duration }.
export function busyBlocks({ events = [], tasks = [] }) {
  const blocks = [];
  for (const event of events) {
    if (event.allDay) continue;
    const start = toMinutes(event.time);
    if (start === null) continue;
    const endTime = toMinutes(event.end);
    const end = endTime !== null && endTime > start ? endTime : start + 60;
    blocks.push({ kind: 'event', title: event.title, start, end, source: event });
  }
  for (const task of tasks) {
    const start = toMinutes(task.time);
    if (start === null) continue;
    blocks.push({
      kind: 'task',
      id: task.id,
      title: task.title,
      start,
      end: start + (normalizeDuration(task.duration) || DEFAULT_DURATION),
      done: task.done === true,
      source: task,
    });
  }
  return blocks.sort((a, b) => a.start - b.start || a.end - b.end);
}

// Horários livres entre os blocos, dentro da janela do dia. from (minutos) corta o que já passou hoje.
export function freeSlots(blocks, { start = DAY_START, end = DAY_END, from = 0, minLength = 15 } = {}) {
  const slots = [];
  let cursor = Math.max(start, from);
  for (const block of blocks) {
    if (block.kind === 'task' && block.done) continue;
    if (block.start > cursor && block.start - cursor >= minLength)
      slots.push({ start: cursor, end: Math.min(block.start, end) });
    cursor = Math.max(cursor, block.end);
    if (cursor >= end) break;
  }
  if (end - cursor >= minLength) slots.push({ start: cursor, end });
  return slots.filter((slot) => slot.end - slot.start >= minLength);
}

// Primeiro horário livre que cabe a tarefa, a partir de um minuto do dia. Arredonda para 5 minutos.
export function fitSlot(slots, duration, after = 0) {
  const need = normalizeDuration(duration) || DEFAULT_DURATION;
  for (const slot of slots) {
    const begin = Math.ceil(Math.max(slot.start, after) / 5) * 5;
    if (slot.end - begin >= need) return begin;
  }
  return null;
}

// Se colocar a tarefa às `start` bate em algum compromisso ou tarefa com hora.
export function clashesAt(blocks, start, duration, ignoreId = '') {
  const end = start + (normalizeDuration(duration) || DEFAULT_DURATION);
  return blocks.filter(
    (block) =>
      block.id !== ignoreId && !(block.kind === 'task' && block.done) && block.start < end && block.end > start,
  );
}
