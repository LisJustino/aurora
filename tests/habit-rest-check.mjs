import assert from "node:assert/strict";
import {
  habitMilestone,
  habitPauseEnded,
  habitRestNote,
  habitStats,
} from "../src/js/features/habits/model.js";
import { carriedForwardSummary } from "../src/js/features/habits/insights.js";

const everyDay = [0, 1, 2, 3, 4, 5, 6];
const range = (from, to, skip = []) => {
  const out = [];
  for (
    let d = new Date(`${from}T12:00:00`);
    d <= new Date(`${to}T12:00:00`);
    d.setDate(d.getDate() + 1)
  ) {
    const key = d.toISOString().slice(0, 10);
    if (!skip.includes(key)) out.push(key);
  }
  return out;
};
const habit = (completions) => ({
  id: "h",
  name: "Ler",
  days: everyDay,
  completions,
  createdAt: new Date("2026-11-01T12:00:00").getTime(),
});
const today = "2026-12-11"; // sexta

// Um dia perdido na semana vira folga e não quebra a sequência.
let stats = habitStats(
  habit(range("2026-12-01", today, ["2026-12-10"])),
  today,
  1,
);
assert.equal(stats.streak, 10);
assert.deepEqual(stats.restDays, ["2026-12-10"]);
assert.equal(
  habitRestNote(stats.restDays, today, 1),
  "Ontem virou folga. A próxima folga fica disponível na segunda.",
);

// Dois perdidos seguidos recomeçam.
stats = habitStats(
  habit(range("2026-12-01", today, ["2026-12-09", "2026-12-10"])),
  today,
  1,
);
assert.equal(stats.streak, 1);
assert.deepEqual(stats.restDays, []);

// Segundo perdido na mesma semana também recomeça.
stats = habitStats(
  habit(range("2026-12-01", today, ["2026-12-08", "2026-12-10"])),
  today,
  1,
);
assert.equal(stats.streak, 2);

// Uma folga por semana, em semanas diferentes, mantém a sequência.
stats = habitStats(
  habit(range("2026-11-20", today, ["2026-12-03", "2026-12-10"])),
  today,
  1,
);
assert.equal(stats.streak, 20);
assert.equal(habitRestNote([], today, 1), "");

assert.equal(habitMilestone(7), "7 dias seguidos. Uma semana inteira.");
assert.equal(habitMilestone(30), "30 dias seguidos. Um mês inteiro.");
assert.equal(habitMilestone(8), "");

// Levados adiante: período, dias feitos, maior sequência e % dos dias.
const summary = carriedForwardSummary(
  habit(range("2026-11-01", "2026-11-10", ["2026-11-05"])),
);
assert.deepEqual(summary, {
  from: "2026-11-01",
  to: "2026-11-10",
  done: 9,
  best: 5,
  percent: 90,
});
assert.equal(carriedForwardSummary(habit([])).done, 0);

// Pausa com data de volta: volta no dia seguinte ao combinado.
assert.equal(habitPauseEnded({ until: "2026-12-20" }, "2026-12-20"), false);
assert.equal(habitPauseEnded({ until: "2026-12-20" }, "2026-12-21"), true);
assert.equal(habitPauseEnded(null, "2026-12-21"), false);
console.log("habit-rest: ok");
