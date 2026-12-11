import assert from "node:assert/strict";
import {
  applyPomodoroSettings,
  focusedTodayLabel,
  markFocusCounted,
  normalizePomodoroSettings,
  pomodoroEndedText,
  pomodoroRounds,
  uncountedFocusMs,
  formatClock,
  nextPomodoroStep,
  pausePomodoro,
  pomodoroLeft,
  resumePomodoro,
  startPomodoro,
} from "../src/js/features/pomodoro/timer.js";

const t0 = 1_000_000;
let state = startPomodoro({ taskId: "a", taskTitle: "Relatório", now: t0 });
assert.equal(state.mode, "focus");
assert.equal(pomodoroLeft(state, t0 + 60_000), 24 * 60_000);
assert.equal(formatClock(pomodoroLeft(state, t0 + 60_000)), "24:00");

// Pausar congela o tempo; continuar retoma de onde parou.
state = pausePomodoro(state, t0 + 5 * 60_000);
assert.equal(pomodoroLeft(state, t0 + 50 * 60_000), 20 * 60_000);
state = resumePomodoro(state, t0 + 50 * 60_000);
assert.equal(pomodoroLeft(state, t0 + 51 * 60_000), 19 * 60_000);

// Foco → pausa curta → foco (rodada 2) ... na 4ª rodada vem a pausa longa e depois recomeça.
let s = startPomodoro({ now: 0 });
const modes = [];
for (let i = 0; i < 9; i++) {
  modes.push(`${s.mode}${s.round}`);
  s = nextPomodoroStep(s, 0);
}
assert.deepEqual(modes, [
  "focus1",
  "short1",
  "focus2",
  "short2",
  "focus3",
  "short3",
  "focus4",
  "long4",
  "focus1",
]);
assert.equal(nextPomodoroStep(startPomodoro({ now: 0 }), 0).left, 5 * 60_000);

assert.equal(formatClock(0), "00:00");
assert.equal(formatClock(59_001), "01:00");
assert.equal(focusedTodayLabel(0), "Nenhum minuto focado hoje ainda.");
assert.equal(focusedTodayLabel(25), "25 min de foco hoje.");
assert.equal(focusedTodayLabel(75), "1h 15min de foco hoje.");
assert.equal(focusedTodayLabel(120), "2h de foco hoje.");

// Tempos do seu jeito: valores fora da lista voltam ao padrão.
assert.deepEqual(normalizePomodoroSettings({ focus: 50, short: 10, long: 999, rounds: 3, sound: false }), {
  focus: 50,
  short: 10,
  long: 15,
  rounds: 3,
  sound: false,
});
const mine = startPomodoro({ now: 0, settings: { focus: 50, short: 10, rounds: 2 } });
assert.equal(pomodoroLeft(mine, 0), 50 * 60_000);
assert.equal(pomodoroRounds(mine), 2);

// No fim natural a próxima rodada espera a pessoa tocar em começar.
const ended = nextPomodoroStep(mine, 50 * 60_000, { autoStart: false });
assert.equal(ended.mode, "short");
assert.equal(ended.running, false);
assert.equal(ended.ended, "focus");
assert.equal(pomodoroLeft(ended, 99 * 60_000), 10 * 60_000);
assert.equal(pomodoroEndedText(ended), "Acabou o foco. Hora da pausa de 10 min.");
assert.equal(resumePomodoro(ended, 0).ended, "");

// Foco parcial conta uma vez só, mesmo encerrando no meio.
let partial = startPomodoro({ now: 0 });
assert.equal(uncountedFocusMs(partial, 10 * 60_000), 10 * 60_000);
partial = markFocusCounted(partial, 10 * 60_000);
assert.equal(uncountedFocusMs(partial, 10 * 60_000), 0);
assert.equal(uncountedFocusMs(partial, 12 * 60_000), 2 * 60_000);

// Trocar os tempos no meio não mexe na rodada que está correndo.
const changed = applyPomodoroSettings(startPomodoro({ now: 0 }), { focus: 45 });
assert.equal(pomodoroLeft(changed, 0), 25 * 60_000);
assert.equal(nextPomodoroStep(nextPomodoroStep(changed, 0), 0).left, 45 * 60_000);
console.log("pomodoro: ok");
