import assert from "node:assert/strict";
import { renderTaskRow } from "../src/js/features/planning/task-row.js";

const row = (task) =>
  renderTaskRow({
    id: "t1",
    title: "Pagar luz",
    done: false,
    priority: "normal",
    ...task,
  }).s;

// Só a prioridade alta aparece: "!" antes do nome e bolinha com anel mais grosso; sem bandeira.
const high = row({ priority: "high" });
assert.match(high, /class="task-prio" aria-hidden="true">!<\/span>/);
assert.match(high, /chk p-high is-high/);
assert.doesNotMatch(high, />Alta</);
assert.doesNotMatch(row({ priority: "low" }), /task-prio|Baixa/);
assert.doesNotMatch(row({ priority: "high", done: true }), /task-prio/);

// Etiquetas em texto discreto e subtarefas como "1 de 2" com barrinha.
const meta = row({
  tags: ["saúde"],
  subtasks: [
    { id: "a", title: "a", done: true },
    { id: "b", title: "b", done: false },
  ],
});
assert.match(meta, /meta-chip meta-tag">#saúde</);
assert.match(meta, /1 de 2/);
assert.match(meta, /--p:50%/);

// Tirar a data manda a tarefa para "Algum dia".
assert.match(row({ dueDate: "2026-12-20" }), /<span>Algum dia<\/span>/);

console.log("task-row: ok");

// Faixa da semana: sete dias, com feitas/total do dia.
{
  const { weekStripDays, weekRangeLabel, dayStripLabel } =
    await import("../src/js/features/planning/week-strip.js");
  const days = weekStripDays({
    tasks: [
      { dueDate: "2026-12-11", done: true },
      { dueDate: "2026-12-11", done: false },
      { dueDate: "2026-12-13", done: false },
    ],
    today: "2026-12-11",
    weekStart: 1,
  });
  assert.deepEqual(
    days.map((d) => d.day),
    [
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ],
  );
  assert.equal(days[4].isToday, true);
  assert.equal(dayStripLabel(days[4]), "Hoje, sexta 11: 1 de 2 tarefas feitas");
  assert.equal(dayStripLabel(days[0]), "Segunda 7: sem tarefas");
  assert.equal(weekRangeLabel(days), "7 a 13 de dezembro");
  assert.equal(
    weekRangeLabel(weekStripDays({ today: "2026-12-31" })),
    "28 de dezembro a 3 de janeiro",
  );
  assert.equal(
    weekStripDays({ today: "2026-12-11", weekStart: 0 })[0].day,
    "2026-12-06",
  );
}
console.log("week-strip: ok");
