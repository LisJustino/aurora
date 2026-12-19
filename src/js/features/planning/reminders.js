// Lembrete no horário da tarefa. Os valores são os que a coluna remind_minutes aceita no banco.
const REMINDERS = [
  [null, 'Sem lembrete'],
  [0, 'Na hora'],
  [10, '10 minutos antes'],
  [30, '30 minutos antes'],
  [60, '1 hora antes'],
  [1440, '1 dia antes'],
];
const VALID = new Set(REMINDERS.map(([value]) => value).filter((value) => value !== null));

export function normalizeRemind(value) {
  if (value === '' || value === null || value === undefined) return null;
  const minutes = Number(value);
  return VALID.has(minutes) ? minutes : null;
}
