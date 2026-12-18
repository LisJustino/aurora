// "As 3 do dia": de manhã a pessoa escolhe as principais; à noite o app mostra o que ficou.
// Guardado nas preferências da conta: { 'AAAA-MM-DD': { ids: [...], closed?: true } }, só os últimos 60 dias.
export const DAY_FOCUS_LIMIT = 3;
const KEEP_DAYS = 60;
export const EVENING_HOUR = 18;

export function normalizeDayFocus(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const entries = Object.entries(value)
    .filter(([day, entry]) => /^\d{4}-\d{2}-\d{2}$/.test(day) && entry && typeof entry === 'object')
    .map(([day, entry]) => [
      day,
      {
        ids: [
          ...new Set((Array.isArray(entry.ids) ? entry.ids : []).filter((id) => typeof id === 'string' && id)),
        ].slice(0, DAY_FOCUS_LIMIT),
        ...(entry.closed === true ? { closed: true } : {}),
      },
    ])
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-KEEP_DAYS);
  return Object.fromEntries(entries);
}

export function focusIds(dayFocus, day) {
  return normalizeDayFocus(dayFocus)[day]?.ids || [];
}

// Foco único do dia (protótipo "Dia em foco"): o primeiro id guardado é o foco. Os demais
// ids antigos continuam guardados, sem uso na tela — nada é apagado.
export function singleFocusId(dayFocus, day) {
  return focusIds(dayFocus, day)[0] || '';
}

export function setSingleFocus(dayFocus, day, id) {
  const all = normalizeDayFocus(dayFocus);
  if (!id) delete all[day];
  else all[day] = { ...(all[day] || {}), ids: [id] };
  return { focus: normalizeDayFocus(all) };
}

export function focusTask(tasks, dayFocus, day) {
  const id = singleFocusId(dayFocus, day);
  if (!id) return null;
  return (tasks || []).find((task) => task.id === id) || null;
}

// Liga ou desliga uma tarefa entre as 3 do dia. Devolve { focus, full } (full quando já há 3).
export function toggleFocus(dayFocus, day, id) {
  const all = normalizeDayFocus(dayFocus);
  const entry = all[day] || { ids: [] };
  if (entry.ids.includes(id)) entry.ids = entry.ids.filter((item) => item !== id);
  else if (entry.ids.length >= DAY_FOCUS_LIMIT) return { focus: all, full: true };
  else entry.ids = [...entry.ids, id];
  all[day] = entry;
  return { focus: normalizeDayFocus(all), full: false };
}

// Tarefas do dia que podem entrar nas 3: abertas, com prazo até o dia (atrasadas contam) ou sem nada marcado.
export function focusCandidates(tasks, day) {
  return tasks.filter(
    (task) =>
      !task.done && task.dueDate && task.dueDate <= day && !String(task.groupId || '').startsWith('google-calendar:'),
  );
}

// Fase do dia para o cartão: manhã (escolher), dia (acompanhar) ou noite (fechar o dia).
export function focusPhase(hour, entry) {
  if (entry?.closed) return 'closed';
  return hour >= EVENING_HOUR ? 'evening' : entry?.ids?.length ? 'day' : 'morning';
}

// À noite: o que ficou aberto entre as 3 e entre as outras tarefas de hoje.
export function eveningLeftovers(tasks, day, ids) {
  const open = tasks.filter(
    (task) => !task.done && task.dueDate === day && !String(task.groupId || '').startsWith('google-calendar:'),
  );
  return [...open.filter((task) => ids.includes(task.id)), ...open.filter((task) => !ids.includes(task.id))];
}
