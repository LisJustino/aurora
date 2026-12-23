import { addDays } from '../../utils/dates.js';

export function weekDays(day, weekStart = 1) {
  const current = new Date(`${day}T12:00:00`);
  const offset = (current.getDay() - (weekStart === 0 ? 0 : 1) + 7) % 7;
  const first = addDays(day, -offset);
  return Array.from({ length: 7 }, (_, index) => addDays(first, index));
}
