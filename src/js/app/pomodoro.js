// Relógio do Pomodoro: tela cheia por cima do app, ou minimizado num selo no topo enquanto a pessoa usa o resto.
// O tempo focado do dia fica só neste aparelho (localStorage), como explica a Política (seção 4).
// Quando o relógio foi aberto por uma tarefa, o foco também soma no tempo de foco dela, na conta.
// No fim de cada rodada toca um som curto, avisa e espera a pessoa seguir.
// Se os avisos estão ligados neste aparelho, a conta guarda só a hora do fim da rodada, para o aviso
// chegar mesmo com a tela bloqueada (Política, seção 2).
import { today } from '../utils/dates.js';
import {
  formatClock,
  markFocusCounted,
  nextPomodoroStep,
  normalizePomodoroSettings,
  pomodoroEndedText,
  pomodoroLeft,
  pomodoroTotal,
  startPomodoro,
  uncountedFocusMs,
} from '../features/pomodoro/timer.js';
import { cancelPomodoroAlert, currentPushSubscription, schedulePomodoroAlert } from '../services/task-reminders.js';
import { commit } from './persistence.js';
import { S, accountSession, showToast as toast, ui } from './state.js';

const FOCUS_KEY = 'aurora:foco-do-dia';
let ticker = 0;
let audio = null;

export const pomodoroSettings = () => normalizePomodoroSettings(S.settings?.prefs?.pomodoro);

export function focusedMinutesToday() {
  try {
    const saved = JSON.parse(localStorage.getItem(FOCUS_KEY) || '{}');
    return saved.day === today() ? Number(saved.minutes) || 0 : 0;
  } catch {
    return 0;
  }
}

function addFocusedMinutes(minutes) {
  if (!(minutes > 0)) return;
  try {
    localStorage.setItem(
      FOCUS_KEY,
      JSON.stringify({ day: today(), minutes: Math.round((focusedMinutesToday() + minutes) * 100) / 100 }),
    );
  } catch {
    /* sem armazenamento: o relógio segue funcionando */
  }
}

// Soma segundos de foco na tarefa que abriu o relógio. Fica na conta e entra na revisão do mês e do ano.
function addTaskFocus(taskId, seconds) {
  if (!taskId || !(seconds > 0)) return;
  const task = S.tasks.find((item) => item.id === taskId);
  if (!task) return;
  const before = Number.isSafeInteger(task.focusSeconds) && task.focusSeconds >= 0 ? task.focusSeconds : 0;
  task.focusSeconds = before + seconds;
  commit('tasks');
}

export function taskFocusMinutes(taskId) {
  const task = taskId ? S.tasks.find((item) => item.id === taskId) : null;
  return task && Number.isSafeInteger(task.focusSeconds) ? Math.floor(task.focusSeconds / 60) : 0;
}

// Conta o foco que já passou e ainda não foi contado (parcial também). Devolve os minutos contados agora.
export function countFocusSoFar(now = Date.now()) {
  const state = ui.pomodoro;
  if (!state) return 0;
  const minutes = uncountedFocusMs(state, now) / 60000;
  addFocusedMinutes(minutes);
  addTaskFocus(state.taskId, Math.round(minutes * 60));
  ui.pomodoro = markFocusCounted(state, now);
  return minutes;
}

// O iPhone só deixa tocar som depois de um toque da pessoa: o som é preparado ao começar ou continuar.
export function primePomodoroSound() {
  try {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    if (!audio) audio = new Context();
    if (audio.state === 'suspended') void audio.resume();
  } catch {
    audio = null;
  }
}

function playChime() {
  if (!audio || !ui.pomodoro?.settings?.sound) return;
  try {
    const start = audio.currentTime + 0.02;
    [0, 0.28].forEach((offset, index) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'sine';
      osc.frequency.value = index ? 880 : 660;
      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(0.25, start + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.45);
      osc.connect(gain).connect(audio.destination);
      osc.start(start + offset);
      osc.stop(start + offset + 0.5);
    });
  } catch {
    /* sem som: o aviso na tela continua */
  }
}

export function openPomodoro(render, taskId = '') {
  if (ui.pomodoro) {
    expandPomodoro(render);
    return;
  }
  const task = taskId ? S.tasks.find((item) => item.id === taskId) : null;
  primePomodoroSound();
  ui.pomodoro = startPomodoro({ taskId: task?.id || '', taskTitle: task?.title || '', settings: pomodoroSettings() });
  ui.dlg = { type: 'pomodoro', d: {}, dirty: false, initial: '{}' };
  render();
  startTicker(render);
}

// Volta para a tela cheia a partir do selo.
export function expandPomodoro(render) {
  if (!ui.pomodoro) return;
  ui.quickActionsOpen = false;
  ui.dlg = { type: 'pomodoro', d: {}, dirty: false, initial: '{}' };
  render();
  startTicker(render);
}

// Encerrar: conta o foco que já passou e fecha de vez.
export function endPomodoro(render) {
  if (!ui.pomodoro) return;
  const minutes = countFocusSoFar();
  ui.pomodoro = null;
  if (ui.dlg?.type === 'pomodoro') ui.dlg = null;
  stopTicker();
  syncPomodoroAlert();
  render();
  const whole = Math.floor(minutes);
  toast(whole >= 1 ? `Pomodoro encerrado. ${whole} min de foco contados hoje.` : 'Pomodoro encerrado.', 'success');
}

// Aviso no fim da rodada: só manda quando muda (nova rodada, pausa, encerrar) e só se este aparelho
// tem os avisos ligados. Sem internet ou sem conta, o relógio segue igual, só sem o aviso.
let alertKey = '';
let pushOnDevice = null;
async function devicePushOn() {
  if (pushOnDevice !== null) return pushOnDevice;
  try {
    pushOnDevice = Boolean(await currentPushSubscription());
  } catch {
    pushOnDevice = false;
  }
  return pushOnDevice;
}
export function syncPomodoroAlert(now = Date.now()) {
  const client = accountSession?.client;
  if (!client) return;
  const state = ui.pomodoro;
  const left = state?.running ? pomodoroLeft(state, now) : 0;
  const wanted =
    left > 1000
      ? { kind: state.mode === 'focus' ? 'focus' : 'break', fireAt: new Date(now + left).toISOString() }
      : null;
  const key = wanted ? `${wanted.kind}|${Math.round(Date.parse(wanted.fireAt) / 5000)}` : '';
  if (key === alertKey) return;
  const hadAlert = Boolean(alertKey);
  alertKey = key;
  void devicePushOn()
    .then((on) => {
      if (!on) return null;
      if (wanted) return schedulePomodoroAlert(client, wanted);
      return hadAlert ? cancelPomodoroAlert(client) : null;
    })
    .catch((error) => {
      alertKey = '';
      console.error('Aurora: não foi possível marcar o aviso do Pomodoro.', error);
    });
}

export function stopTicker() {
  clearInterval(ticker);
  ticker = 0;
}

function paintClock(state) {
  const left = pomodoroLeft(state);
  const text = formatClock(left);
  const clock = document.getElementById('pomodoro-clock');
  if (clock) clock.textContent = text;
  const pill = document.getElementById('pomodoro-pill-clock');
  if (pill) pill.textContent = text;
  const arc = document.getElementById('pomodoro-arc');
  const total = pomodoroTotal(state) || 1;
  if (arc) arc.setAttribute('stroke-dashoffset', (100 - Math.min(1, Math.max(0, 1 - left / total)) * 100).toFixed(2));
  return left;
}

// O relógio anda enquanto houver um Pomodoro, aberto ou minimizado.
export function startTicker(render) {
  stopTicker();
  syncPomodoroAlert();
  if (!ui.pomodoro) return;
  ticker = setInterval(() => {
    const state = ui.pomodoro;
    if (!state) {
      stopTicker();
      return;
    }
    if (!state.running) return;
    if (paintClock(state) > 0) return;
    if (state.mode === 'focus') countFocusSoFar(state.endsAt);
    playChime();
    try {
      navigator.vibrate?.([120, 80, 120]);
    } catch {
      /* ok */
    }
    ui.pomodoro = nextPomodoroStep(ui.pomodoro, Date.now(), { autoStart: false });
    alertKey = '';
    render();
    // Minimizado: o aviso aparece por cima da tela que estiver aberta.
    if (ui.dlg?.type !== 'pomodoro') toast(pomodoroEndedText(ui.pomodoro), 'info');
  }, 500);
}
