// Rotinas prontas: uma lista de passos que se repete em dias da semana e é marcada de uma vez.
// Guardadas nas preferências da conta: routines = [{ id, name, steps: [{ id, title }], days: [0..6], time? }]
// e routineLog = { 'AAAA-MM-DD': { rotinaId: [passoId, ...] } }, só os últimos 120 dias.
const ROUTINE_LIMITS = { routines: 20, steps: 30, name: 40, step: 80 };
const KEEP_DAYS = 120;
const isPlain = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export function normalizeRoutines(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (routine) => isPlain(routine) && typeof routine.id === 'string' && routine.id && typeof routine.name === 'string',
    )
    .slice(0, ROUTINE_LIMITS.routines)
    .map((routine) => {
      const days = [
        ...new Set(
          (Array.isArray(routine.days) ? routine.days : []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
        ),
      ].sort((a, b) => a - b);
      return {
        id: routine.id,
        name: routine.name.trim().slice(0, ROUTINE_LIMITS.name) || 'Rotina',
        steps: (Array.isArray(routine.steps) ? routine.steps : [])
          .filter(
            (step) =>
              isPlain(step) && typeof step.id === 'string' && typeof step.title === 'string' && step.title.trim(),
          )
          .slice(0, ROUTINE_LIMITS.steps)
          .map((step) => ({ id: step.id, title: step.title.trim().slice(0, ROUTINE_LIMITS.step) })),
        days: days.length ? days : [0, 1, 2, 3, 4, 5, 6],
        ...(/^\d{2}:\d{2}$/.test(routine.time || '') ? { time: routine.time } : {}),
      };
    });
}

export function normalizeRoutineLog(value) {
  if (!isPlain(value)) return {};
  return Object.fromEntries(
    Object.entries(value)
      .filter(([day, entry]) => /^\d{4}-\d{2}-\d{2}$/.test(day) && isPlain(entry))
      .map(([day, entry]) => [
        day,
        Object.fromEntries(
          Object.entries(entry)
            .filter(([, ids]) => Array.isArray(ids))
            .map(([id, ids]) => [id, [...new Set(ids.filter((step) => typeof step === 'string'))]])
            .filter(([, ids]) => ids.length),
        ),
      ])
      .filter(([, entry]) => Object.keys(entry).length)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-KEEP_DAYS),
  );
}

export function routineProgress(routine, log, day) {
  const done = new Set(log?.[day]?.[routine.id] || []);
  const count = routine.steps.filter((step) => done.has(step.id)).length;
  return {
    done,
    count,
    total: routine.steps.length,
    complete: routine.steps.length > 0 && count === routine.steps.length,
  };
}

// Marca ou desmarca um passo; stepId null marca todos (ou desmarca todos, se já estavam todos marcados).
export function toggleRoutineStep(log, routine, day, stepId = null) {
  const next = normalizeRoutineLog(log);
  const entry = { ...(next[day] || {}) };
  const done = new Set(entry[routine.id] || []);
  if (stepId === null) {
    const all = routine.steps.every((step) => done.has(step.id));
    entry[routine.id] = all ? [] : routine.steps.map((step) => step.id);
  } else {
    if (done.has(stepId)) done.delete(stepId);
    else done.add(stepId);
    entry[routine.id] = [...done];
  }
  next[day] = entry;
  return normalizeRoutineLog(next);
}

// Quantos dias a rotina foi feita inteira entre from e to (inclusive), entre os dias em que estava programada.
export function routineStreak(routine, log, days) {
  const scheduled = days.filter((day) => routine.days.includes(new Date(`${day}T12:00:00`).getDay()));
  const complete = scheduled.filter((day) => routineProgress(routine, log, day).complete).length;
  return { scheduled: scheduled.length, complete };
}
