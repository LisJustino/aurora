import assert from "node:assert/strict";
import {
  focusedTodayLabel,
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
console.log("pomodoro: ok");
