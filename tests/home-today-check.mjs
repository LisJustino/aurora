import assert from "node:assert/strict";
import {
  homeAreaSuns,
  homeDaySun,
  homeNotices,
  shouldCelebrateDay,
} from "../src/js/features/home/home-today.js";

// Sol do dia: tarefas + hábitos juntos.
assert.equal(homeDaySun({ tasks: { done: 0, total: 0 }, habits: null }), null);
const mixed = homeDaySun({
  tasks: { done: 3, total: 5 },
  habits: { done: 2, total: 3 },
});
assert.equal(mixed.big, "5 de 8");
assert.equal(mixed.detail, "3 tarefas e 2 hábitos feitos");
assert.equal(mixed.complete, false);
assert.match(mixed.label, /Faltam 3/);
assert.equal(
  homeDaySun({ tasks: { done: 1, total: 2 } }).detail,
  "1 tarefa feita",
);
assert.equal(
  homeDaySun({ tasks: { done: 0, total: 0 }, habits: { done: 1, total: 2 } })
    .detail,
  "1 hábito feito",
);
const full = homeDaySun({
  tasks: { done: 2, total: 2 },
  habits: { done: 1, total: 1 },
});
assert.equal(full.complete, true);
assert.equal(full.detail, "Dia completo. Bom descanso.");
// Mais feitos do que o total (dado inconsistente) não passa de 100%.
assert.equal(homeDaySun({ tasks: { done: 4, total: 2 } }).big, "2 de 2");

// Pétalas: só quando o dia passa de incompleto para completo no mesmo dia.
const day = "2026-12-10";
assert.equal(
  shouldCelebrateDay(null, { day, complete: true, total: 3 }),
  false,
);
assert.equal(
  shouldCelebrateDay(
    { day, complete: false },
    { day, complete: true, total: 3 },
  ),
  true,
);
assert.equal(
  shouldCelebrateDay(
    { day, complete: true },
    { day, complete: true, total: 3 },
  ),
  false,
);
assert.equal(
  shouldCelebrateDay(
    { day: "2026-12-09", complete: false },
    { day, complete: true, total: 3 },
  ),
  false,
);

// Avisos: vence hoje > atrasadas > dinheiro > resto; novidades sempre por último.
const notices = homeNotices({
  release: true,
  backup: { never: true },
  billsUpcoming: { count: 4, days: 7 },
  budgetsOver: ["Alimentação"],
  monthName: "dezembro",
  tasksOverdue: 2,
  billsOverdue: 1,
  billsDueToday: 1,
});
assert.deepEqual(
  notices.map((notice) => notice.id),
  [
    "bills-today",
    "tasks-overdue",
    "bills-overdue",
    "budget-over",
    "bills-upcoming",
    "backup",
    "release",
  ],
);
assert.equal(notices[1].text, "2 tarefas ficaram para trás.");
assert.equal(notices[1].actions[0].action, "tasks-reschedule-overdue");
assert.equal(notices[3].text, "Alimentação passou do orçamento de dezembro.");
// As que vencem hoje e as vencidas não são contadas de novo em "a vencer".
assert.equal(notices[4].text, "2 contas vencem nos próximos 7 dias.");
assert.equal(notices.at(-1).id, "release");
// Fechado hoje não volta.
assert.deepEqual(
  homeNotices({
    tasksOverdue: 1,
    release: true,
    dismissed: ["tasks-overdue"],
  }).map((notice) => notice.id),
  ["release"],
);
assert.deepEqual(homeNotices({}), []);
assert.equal(
  homeNotices({ billsDueToday: 1 })[0].text,
  "Uma conta vence hoje.",
);

// Sóis pequenos das áreas.
const brl = (cents) => `R$ ${(cents / 100).toFixed(2).replace(".", ",")}`;
const suns = homeAreaSuns({
  habits: { done: 3, total: 5 },
  water: { total: 1200, goal: 2000 },
  finance: {
    spentTodayCents: 10500,
    perDayCents: 5000,
    hidden: false,
    format: brl,
  },
  cycle: { day: 3, length: 28 },
});
assert.deepEqual(
  suns.map((sun) => sun.id),
  ["habits", "water", "finances", "cycle"],
);
assert.equal(suns[0].big, "3 de 5");
assert.equal(suns[1].big, "1,2 L");
assert.equal(suns[1].small, "de 2 L");
assert.equal(suns[2].big, "R$ 105,00");
assert.equal(
  suns[2].value,
  5000,
  "o arco de Finanças não passa do valor do dia",
);
assert.equal(suns[3].big, "Dia 3");
// Valores ocultos e Ciclo discreto não aparecem.
const hidden = homeAreaSuns({
  finance: {
    spentTodayCents: 10500,
    perDayCents: 0,
    hidden: true,
    format: brl,
  },
  cycle: { day: null },
});
assert.equal(hidden[0].big, "••••");
assert.doesNotMatch(hidden[0].label, /105/);
assert.equal(hidden[1].big, "—");
// Hábitos sem nada planejado hoje não ganham sol.
assert.deepEqual(homeAreaSuns({ habits: { done: 0, total: 0 } }), []);

console.log("home-today: ok");
