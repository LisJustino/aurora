// Relógio do Pomodoro: tela cheia por cima do app, some ao terminar ou fechar.
// O tempo focado do dia fica só neste aparelho (localStorage), como antes da remoção do Pomodoro do banco.
import { today } from '../utils/dates.js';
import {
  formatClock,
  nextPomodoroStep,
  POMODORO_MODES,
  pomodoroLeft,
  startPomodoro,
} from '../features/pomodoro/timer.js';
import { S, ui } from './state.js';

const FOCUS_KEY = 'aurora:foco-do-dia';
let ticker = 0;

export function focusedMinutesToday() {
  try {
    const saved = JSON.parse(localStorage.getItem(FOCUS_KEY) || '{}');
    return saved.day === today() ? Number(saved.minutes) || 0 : 0;
  } catch {
    return 0;
  }
}

function addFocusedMinutes(minutes) {
  try {
    localStorage.setItem(FOCUS_KEY, JSON.stringify({ day: today(), minutes: focusedMinutesToday() + minutes }));
  } catch {
    /* sem armazenamento: o relógio segue funcionando */
  }
}

export function openPomodoro(render, taskId = '') {
  const task = taskId ? S.tasks.find((item) => item.id === taskId) : null;
  ui.pomodoro = startPomodoro({ taskId: task?.id || '', taskTitle: task?.title || '' });
  ui.dlg = { type: 'pomodoro', d: {}, dirty: false, initial: '{}' };
  render();
  startTicker(render);
}

export function stopTicker() {
  clearInterval(ticker);
  ticker = 0;
}

export function startTicker(render) {
  stopTicker();
  ticker = setInterval(() => {
    const state = ui.pomodoro;
    if (!state || ui.dlg?.type !== 'pomodoro') {
      stopTicker();
      return;
    }
    if (!state.running) return;
    const left = pomodoroLeft(state);
    const clock = document.getElementById('pomodoro-clock');
    if (clock) clock.textContent = formatClock(left);
    if (left > 0) return;
    if (state.mode === 'focus') addFocusedMinutes(POMODORO_MODES.focus.minutes);
    try {
      navigator.vibrate?.([120, 80, 120]);
    } catch {
      /* ok */
    }
    ui.pomodoro = nextPomodoroStep(state);
    render();
  }, 500);
}
