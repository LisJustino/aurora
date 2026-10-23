export const POMODOROS_PER_LONG_BREAK = 4;
export const LONG_BREAK_SECONDS = 15 * 60;
export const POMODORO_PRESETS = Object.freeze({
  classic: Object.freeze({ focusMin: 25, breakMin: 5 }),
});

const localDay = (timestamp) => {
  const date = new Date(timestamp);
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export function effectivePomodoroSettings(settings) {
  return settings.preset === 'classic'
    ? { ...settings, ...POMODORO_PRESETS.classic }
    : settings;
}

export function phaseDurationSeconds(pomodoro, phase) {
  if (phase === 'short-break') return Math.max(60, (Number(pomodoro.breakMin) || 1) * 60);
  if (phase === 'long-break') return LONG_BREAK_SECONDS;
  return Math.max(60, (Number(pomodoro.focusMin) || 1) * 60);
}

export function phaseElapsedSeconds(timer, now = Date.now()) {
  const runningSeconds = timer.startedAt === null
    ? 0
    : Math.max(0, Math.floor((now - timer.startedAt) / 1000));
  return timer.phaseElapsedSeconds + runningSeconds;
}

export function studyElapsedSeconds(timer, now = Date.now()) {
  const currentFocus = timer.phase === 'focus' ? phaseElapsedSeconds(timer, now) : 0;
  return timer.elapsedSeconds + currentFocus;
}

export function advancePomodoro(timer, pomodoro, now = Date.now()) {
  if (timer.startedAt === null) return { timer, transitions: [] };

  let phase = timer.phase;
  let elapsed = timer.elapsedSeconds;
  let completedPomodoros = timer.completedPomodoros;
  let inPhase = phaseElapsedSeconds(timer, now);
  let phaseEndsAt = timer.startedAt
    + Math.max(0, phaseDurationSeconds(pomodoro, phase) - timer.phaseElapsedSeconds) * 1000;
  let dailyCompletedPomodoros = Number.isSafeInteger(timer.dailyCompletedPomodoros)
    ? timer.dailyCompletedPomodoros
    : 0;
  let dailyCompletedOn = typeof timer.dailyCompletedOn === 'string' ? timer.dailyCompletedOn : '';
  const transitions = [];

  while (inPhase >= phaseDurationSeconds(pomodoro, phase)) {
    const completedPhase = phase;
    const phaseDuration = phaseDurationSeconds(pomodoro, phase);
    inPhase -= phaseDuration;
    if (phase === 'focus') {
      elapsed += phaseDurationSeconds(pomodoro, phase);
      completedPomodoros += 1;
      const completionDay = localDay(phaseEndsAt);
      dailyCompletedPomodoros = dailyCompletedOn === completionDay
        ? dailyCompletedPomodoros + 1
        : 1;
      dailyCompletedOn = completionDay;
      phase = completedPomodoros % POMODOROS_PER_LONG_BREAK === 0
        ? 'long-break'
        : 'short-break';
    } else {
      phase = 'focus';
    }
    transitions.push(phase);
    phaseEndsAt += phaseDurationSeconds(pomodoro, phase) * 1000;
  }

  if (!transitions.length) return { timer, transitions };
  return {
    timer: {
      ...timer,
      elapsedSeconds: elapsed,
      phase,
      phaseElapsedSeconds: 0,
      completedPomodoros,
      dailyCompletedPomodoros,
      dailyCompletedOn,
      startedAt: now - inPhase * 1000,
    },
    transitions,
  };
}
