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

// Revisão da semana: quatro destaques comparados com o mesmo trecho da semana passada.
{
  const { reviewHighlights, compareCount } =
    await import("../src/js/features/planning/review-highlights.js");
  const base = {
    tasks: { completed: 5, overdue: 0 },
    habits: { count: 2, completed: 6, scheduled: 8 },
    waterDays: 3,
  };
  const before = {
    tasks: { completed: 2, overdue: 1 },
    habits: { count: 2, completed: 6, scheduled: 8 },
    waterDays: 4,
  };
  const items = reviewHighlights({ review: base, previous: before });
  assert.deepEqual(
    items.map((item) => item.id),
    ["tasks", "habits", "water", "overdue"],
  );
  assert.equal(items[0].compare, "3 tarefas a mais que na semana passada.");
  assert.equal(items[1].compare, "Igual à semana passada.");
  assert.equal(items[2].compare, "1 dia a menos que na semana passada.");
  assert.equal(items[3].compare, "Nada ficou para trás.");
  const money = reviewHighlights({
    review: base,
    previous: before,
    money: {
      hidden: false,
      spending: { current: 12000, previous: 15000, hasPrevious: true },
    },
  });
  assert.equal(money[3].id, "money");
  assert.match(
    money[3].compare,
    /^R\$\s30,00 a menos que no mesmo trecho da semana passada\.$/,
  );
  const hidden = reviewHighlights({
    review: base,
    previous: before,
    money: {
      hidden: true,
      spending: { current: 1, previous: 2, hasPrevious: true },
    },
  });
  assert.equal(hidden[3].value, "••••");
  assert.equal(hidden[3].compare, "");
  assert.equal(compareCount(0, 0, "dia", "dias"), "");
}
console.log("review-highlights: ok");

// Listas: quantidade separada do texto e seções automáticas.
{
  const {
    splitListQuantity,
    joinListQuantity,
    listItemSection,
    groupListSections,
  } = await import("../src/js/features/planning/list-sections.js");
  assert.deepEqual(splitListQuantity("queijo 300g"), {
    name: "queijo",
    qty: "300g",
  });
  assert.deepEqual(splitListQuantity("2 leites"), { name: "leites", qty: "2" });
  assert.deepEqual(splitListQuantity("papel higiênico 12 rolos"), {
    name: "papel higiênico",
    qty: "12 rolos",
  });
  assert.deepEqual(splitListQuantity("livro 1984"), {
    name: "livro 1984",
    qty: "",
  });
  assert.equal(joinListQuantity("queijo", "500g"), "queijo 500g");
  assert.equal(joinListQuantity("queijo", ""), "queijo");
  assert.equal(listItemSection("Pão francês"), "Padaria");
  assert.equal(listItemSection("tomates 1kg"), "Hortifrúti");
  assert.equal(listItemSection("papel higiênico"), "Higiene");
  assert.equal(listItemSection("presente da Ana"), "Outros");
  const items = [
    "queijo 300g",
    "tomate",
    "detergente",
    "arroz 5kg",
    "presente",
  ].map((title, i) => ({ id: String(i), title }));
  assert.deepEqual(
    groupListSections(items).map((group) => group.section),
    ["Hortifrúti", "Frios e laticínios", "Mercearia", "Limpeza", "Outros"],
  );
  // Lista que não é de compras fica sem seções.
  assert.equal(
    groupListSections(
      ["Duna", "Torto arado", "O alienista", "Dom Casmurro"].map((title) => ({
        title,
      })),
    ),
    null,
  );
}
console.log("list-sections: ok");
