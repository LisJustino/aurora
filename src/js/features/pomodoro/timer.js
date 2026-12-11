// Pomodoro completo (rodada 15): Foco 25, Pausa 5 e Pausa 15 a cada 4 rodadas, com o tempo focado no dia.
// Funções puras; o relógio que anda fica em app/pomodoro.js.

export const POMODORO_MODES = Object.freeze({
  focus: { label: 'Foco', minutes: 25 },
  short: { label: 'Pausa', minutes: 5 },
  long: { label: 'Pausa longa', minutes: 15 },
});
export const POMODORO_ROUNDS = 4;

export function startPomodoro({ taskId = '', taskTitle = '', now = Date.now() } = {}) {
  return {
    mode: 'focus',
    round: 1,
    taskId,
    taskTitle,
    running: true,
    endsAt: now + POMODORO_MODES.focus.minutes * 60000,
    left: POMODORO_MODES.focus.minutes * 60000,
  };
}

export function pomodoroLeft(state, now = Date.now()) {
  if (!state) return 0;
  return Math.max(0, state.running ? state.endsAt - now : state.left);
}

export function pausePomodoro(state, now = Date.now()) {
  if (!state?.running) return state;
  return { ...state, running: false, left: pomodoroLeft(state, now) };
}

export function resumePomodoro(state, now = Date.now()) {
  if (!state || state.running) return state;
  return { ...state, running: true, endsAt: now + state.left };
}

// Depois do foco vem a pausa (longa na 4ª rodada); depois da pausa, a próxima rodada de foco.
export function nextPomodoroStep(state, now = Date.now()) {
  if (!state) return state;
  if (state.mode === 'focus') {
    const mode = state.round % POMODORO_ROUNDS === 0 ? 'long' : 'short';
    const left = POMODORO_MODES[mode].minutes * 60000;
    return { ...state, mode, running: true, endsAt: now + left, left };
  }
  const left = POMODORO_MODES.focus.minutes * 60000;
  return {
    ...state,
    mode: 'focus',
    round: state.mode === 'long' ? 1 : state.round + 1,
    running: true,
    endsAt: now + left,
    left,
  };
}

export function formatClock(ms) {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

// "1h 15min focado hoje", "25 min focados hoje".
export function focusedTodayLabel(minutes) {
  const value = Math.max(0, Math.round(minutes || 0));
  if (!value) return 'Nenhum minuto focado hoje ainda.';
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  const time = hours ? `${hours}h${rest ? ` ${rest}min` : ''}` : `${rest} min`;
  return `${time} de foco hoje.`;
}
