// Preparar a semana: qual semana, sugestões, dia cheio e o mais importante.
import assert from "node:assert/strict";
import {
  DROP,
  SOMEDAY,
  canDrop,
  draftTasks,
  leftovers,
  moveSuggestion,
  normalizeWeekPlan,
  prepWeeks,
  showWeekInvite,
  suggestChoices,
  weekAgenda,
  weekFocusTask,
  weekMoneyRoom,
} from "../src/js/features/planning/week-prep.js";

const sunday = "2026-12-27";
const { next, past, until } = prepWeeks(sunday);
assert.deepEqual([next[0], next[6]], ["2026-12-28", "2027-01-03"]);
assert.deepEqual([past[0], until], ["2026-12-21", sunday]);
// Segunda a quarta ainda arruma a semana atual; quinta já olha a seguinte.
assert.equal(prepWeeks("2026-12-23").next[0], "2026-12-21");
assert.equal(prepWeeks("2026-12-24").next[0], "2026-12-28");

// O convite aparece só no domingo e some depois de feito ou de "Hoje não".
assert.equal(showWeekInvite(null, sunday), true);
assert.equal(showWeekInvite(null, "2026-12-26"), false);
for (const status of ["done", "skipped"])
  assert.equal(showWeekInvite({ weekOf: next[0], status }, sunday), false);
assert.equal(showWeekInvite({ weekOf: past[0], status: "done" }, sunday), true);
assert.equal(normalizeWeekPlan({ weekOf: "x" }), null);

const task = (id, dueDate, more = {}) => ({ id, title: id, dueDate, done: false, ...more });
const tasks = [
  task("ontem", "2026-12-26"),
  task("velha", "2026-11-20"),
  task("feita", "2026-12-20", { done: true }),
  task("agenda", "2026-12-20", { groupId: "google-calendar:1" }),
  task("seg", "2026-12-28"),
  task("semana", "2026-12-20", { repeat: "weekly" }),
];
const late = leftovers(tasks, sunday).items;
assert.deepEqual(late.map((item) => item.id).sort(), ["ontem", "semana", "velha"]);
const choices = suggestChoices(late, tasks, next, sunday);
assert.equal(choices.velha, SOMEDAY);
assert.equal(choices.ontem > "2026-12-28", true, "vai para um dia mais vazio que segunda");
assert.ok(!Object.values(choices).includes(DROP), "soltar nunca vem marcado");
assert.equal(canDrop(tasks.at(-1)), false);

// O rascunho não mexe nas tarefas de verdade.
const after = draftTasks(tasks, { choices: { ontem: DROP, velha: SOMEDAY } });
assert.equal(after.some((item) => item.id === "ontem"), false);
assert.equal(after.find((item) => item.id === "velha").dueDate, null);
assert.equal(tasks[1].dueDate, "2026-11-20");

// Dia cheio: passa a tarefa livre, nunca a que tem hora ou prioridade alta.
const busy = [
  task("a", next[0], { time: "09:00" }),
  task("b", next[0], { priority: "high" }),
  task("c", next[0]),
  task("d", next[0], { time: "15:00" }),
];
const week = weekAgenda({ tasks: busy, days: next });
const move = moveSuggestion(week, { today: sunday });
assert.deepEqual([move.task.id, move.from, move.to], ["c", next[0], next[1]]);
assert.equal(moveSuggestion(week, { today: sunday, kept: [next[0]] }), null);

const plan = { weekOf: next[0], status: "done", taskId: "seg" };
assert.equal(weekFocusTask(plan, tasks).id, "seg");
assert.equal(weekFocusTask(plan, [task("seg", next[0], { done: true })]), null);

const room = { days: next, today: sunday, monthEnd: "2026-12-31", perDayCents: 1000 };
assert.equal(weekMoneyRoom({ ...room, over: false }).cents, 4000);
assert.equal(weekMoneyRoom({ ...room, over: true }).cents, 0);
assert.equal(weekMoneyRoom({ ...room, monthEnd: "2026-12-20" }), null);
console.log("week prep ok");
