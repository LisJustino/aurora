// Pomodoro: foco, pausa e pausa longa com os tempos que a pessoa escolhe (25, 5 e 15 se nunca mudou),
// minutos parciais contados e uma parada no fim de cada rodada até a pessoa seguir.
// Funções puras; o relógio que anda fica em app/pomodoro.js.

export const POMODORO_DEFAULTS = Object.freeze({ focus: 25, short: 5, long: 15, rounds: 4, sound: true });
export const POMODORO_CHOICES = Object.freeze({
  focus: Object.freeze([15, 20, 25, 30, 45, 50, 60]),
  short: Object.freeze([3, 5, 10, 15]),
  long: Object.freeze([10, 15, 20, 30]),
  rounds: Object.freeze([2, 3, 4, 5, 6]),
});
const LABELS = Object.freeze({ focus: 'Foco', short: 'Pausa', long: 'Pausa longa' });

// Os tempos que valem: só os da lista de escolhas; o resto volta para o padrão.
export function normalizePomodoroSettings(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const pick = (key) => (POMODORO_CHOICES[key].includes(source[key]) ? source[key] : POMODORO_DEFAULTS[key]);
  return {
    focus: pick('focus'),
    short: pick('short'),
    long: pick('long'),
    rounds: pick('rounds'),
    sound: source.sound !== false,
  };
}

export function pomodoroModes(settings = POMODORO_DEFAULTS) {
  const clean = normalizePomodoroSettings(settings);
  return {
    focus: { label: LABELS.focus, minutes: clean.focus },
    short: { label: LABELS.short, minutes: clean.short },
    long: { label: LABELS.long, minutes: clean.long },
  };
}

// Mantidos para quem ainda lê os tempos padrão.
export const POMODORO_MODES = Object.freeze(pomodoroModes());
export const POMODORO_ROUNDS = POMODORO_DEFAULTS.rounds;

const modeMs = (state, mode = state.mode) => pomodoroModes(state.settings)[mode].minutes * 60000;
export const pomodoroTotal = (state) => (state ? modeMs(state) : 0);
export const pomodoroRounds = (state) => normalizePomodoroSettings(state?.settings).rounds;

export function startPomodoro({ taskId = '', taskTitle = '', now = Date.now(), settings } = {}) {
  const clean = normalizePomodoroSettings(settings);
  const left = clean.focus * 60000;
  return {
    mode: 'focus',
    round: 1,
    taskId,
    taskTitle,
    settings: clean,
    running: true,
    endsAt: now + left,
    left,
    credited: 0,
    ended: '',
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
  return { ...state, running: true, endsAt: now + state.left, ended: '' };
}

// Quanto do foco atual já passou e ainda não foi contado (em ms). Pausas não contam.
export function uncountedFocusMs(state, now = Date.now()) {
  if (!state || state.mode !== 'focus') return 0;
  const passed = Math.max(0, modeMs(state) - pomodoroLeft(state, now));
  return Math.max(0, passed - (state.credited || 0));
}

// Marca como contado tudo o que passou do foco atual.
export function markFocusCounted(state, now = Date.now()) {
  if (!state || state.mode !== 'focus') return state;
  return { ...state, credited: (state.credited || 0) + uncountedFocusMs(state, now) };
}

// Depois do foco vem a pausa (longa na última rodada); depois da pausa, a próxima rodada de foco.
// autoStart false: a rodada nova fica parada, com "ended" dizendo o que acabou (foco ou pausa).
export function nextPomodoroStep(state, now = Date.now(), { autoStart = true } = {}) {
  if (!state) return state;
  const rounds = pomodoroRounds(state);
  const finished = state.mode === 'focus' ? 'focus' : 'break';
  let mode;
  let round = state.round;
  if (state.mode === 'focus') mode = state.round % rounds === 0 ? 'long' : 'short';
  else {
    mode = 'focus';
    round = state.mode === 'long' ? 1 : state.round + 1;
  }
  const left = modeMs(state, mode);
  return {
    ...state,
    mode,
    round,
    running: autoStart,
    endsAt: now + left,
    left,
    credited: 0,
    ended: autoStart ? '' : finished,
  };
}

// Troca de modo na hora (os chips Foco, Pausa, Pausa longa).
export function switchPomodoroMode(state, mode, now = Date.now()) {
  if (!state || !LABELS[mode]) return state;
  const left = modeMs(state, mode);
  return { ...state, mode, running: true, endsAt: now + left, left, credited: 0, ended: '' };
}

// Tempos novos no meio do caminho: valem a partir da próxima rodada. Se a rodada atual nem começou, já muda.
export function applyPomodoroSettings(state, settings) {
  if (!state) return state;
  const clean = normalizePomodoroSettings(settings);
  const untouched = !state.running && state.left === modeMs(state);
  const next = { ...state, settings: clean };
  if (untouched) next.left = modeMs(next);
  return next;
}

export function formatClock(ms) {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

// "1h 15min de foco hoje", "25 min de foco hoje". Minutos quebrados contam pelo inteiro mais baixo.
export function focusedTodayLabel(minutes) {
  const value = Math.max(0, Math.floor(minutes || 0));
  if (!value) return 'Nenhum minuto focado hoje ainda.';
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  const time = hours ? `${hours}h${rest ? ` ${rest}min` : ''}` : `${rest} min`;
  return `${time} de foco hoje.`;
}

// O que aparece quando a rodada acaba.
export function pomodoroEndedText(state) {
  if (!state?.ended) return '';
  if (state.ended === 'focus') {
    const minutes = pomodoroModes(state.settings)[state.mode].minutes;
    return state.mode === 'long'
      ? `Acabou o foco. Hora da pausa longa de ${minutes} min.`
      : `Acabou o foco. Hora da pausa de ${minutes} min.`;
  }
  return `Acabou a pausa. Rodada ${state.round} de ${pomodoroRounds(state)} quando você quiser.`;
}
