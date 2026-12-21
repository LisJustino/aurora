import assert from "node:assert/strict";
import {
  firstStepsState,
  fullDayInfo,
  homeAreaSuns,
  homeDaySun,
  homeNotices,
  checkinState,
  essentialTasks,
  isHomeNight,
  repeatedFixedExpenses,
  tomorrowPlan,
  usualDailyCompletions,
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

// Mini-sóis das áreas: Hábitos, Finanças, Ciclo (Bem-estar), nessa ordem sem tarefas.
// A água não aparece nos cartões; ela continua no Hábitos.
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
  ["habits", "finances", "cycle"],
);
assert.equal(suns[0].big, "3 de 5");
assert.equal(suns[0].sub, "feitos hoje");
assert.equal(suns[1].big, "R$ 105,00");
assert.equal(suns[1].sub, "gastos hoje");
assert.equal(suns[1].value, 0, "sem limites, o arco de Finanças fica vazio");
assert.equal(suns[2].big, "Dia 3");
assert.equal(suns[2].sub, "dia do ciclo");
// Fase do ciclo no subtítulo, em minúsculo.
assert.equal(
  homeAreaSuns({ cycle: { day: 3, length: 28, phase: "fértil" } })[0].sub,
  "fase fértil",
);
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
assert.equal(hidden[1].big, "Registrar");
assert.equal(
  homeAreaSuns({ cycle: { day: null, discreet: true } })[0].big,
  "••",
);
// Com limites no mês, a linha mostra quanto ainda está livre no mês.
const budgetSun = homeAreaSuns({
  finance: {
    spentTodayCents: 0,
    monthLimitCents: 100000,
    monthSpentCents: 62000,
    hidden: false,
    format: brl,
  },
})[0];
assert.equal(budgetSun.name, "Finanças");
assert.equal(budgetSun.big, "R$ 380,00");
assert.equal(budgetSun.sub, "livres no mês");
assert.equal(budgetSun.value, 62000);
assert.equal(budgetSun.total, 100000);
// Hábitos sem nada planejado hoje não ganham linha.
assert.deepEqual(homeAreaSuns({ habits: { done: 0, total: 0 } }), []);

// Média de tarefas concluídas: só com 7 dias ou mais de atividade nas últimas 4 semanas, sem contar hoje.
const doneOn = (day, n) =>
  Array.from({ length: n }, () => ({
    done: true,
    doneAt: `${day}T10:00:00.000Z`,
  }));
const history = [
  ...doneOn("2026-12-01", 4),
  ...doneOn("2026-12-02", 6),
  ...doneOn("2026-12-03", 5),
  ...doneOn("2026-12-04", 5),
  ...doneOn("2026-12-05", 4),
  ...doneOn("2026-12-06", 6),
  ...doneOn("2026-12-07", 5),
  ...doneOn("2026-12-10", 20),
  ...doneOn("2026-10-01", 30),
  { done: false, doneAt: "2026-12-08T10:00:00.000Z" },
];
assert.equal(usualDailyCompletions(history, "2026-12-10"), 5);
assert.equal(
  usualDailyCompletions(doneOn("2026-12-01", 9), "2026-12-10"),
  null,
);
assert.equal(usualDailyCompletions([], "data ruim"), null);

// Dia cheio: só com 3 ou mais tarefas acima da média.
assert.equal(fullDayInfo(7, 5), null);
assert.deepEqual(fullDayInfo(9, 5), { total: 9, usual: 5 });
assert.equal(fullDayInfo(9, null), null);
const fullNotice = homeNotices({
  fullDay: { total: 9, usual: 5 },
  tasksOverdue: 2,
  budgetsOver: ["Lazer"],
});
assert.deepEqual(
  fullNotice.map((notice) => notice.id),
  ["tasks-overdue", "full-day", "budget-over"],
);
assert.equal(
  fullNotice[1].text,
  "Hoje tem 9 tarefas. Você costuma concluir 5. Quer escolher o que fica para amanhã?",
);
assert.deepEqual(
  fullNotice[1].actions.map((action) => action.label),
  ["Escolher", "Deixar assim"],
);

// Noite: a partir das 20h ou com tudo feito.
assert.equal(isHomeNight(19, false), false);
assert.equal(isHomeNight(20, false), true);
assert.equal(isHomeNight(15, true), true);

// Lista de amanhã: tarefas com hora primeiro e hábitos previstos para o dia da semana.
const plan = tomorrowPlan({
  tasks: [
    { id: "a", title: "Sem hora", dueDate: "2026-12-11" },
    { id: "b", title: "Dentista", dueDate: "2026-12-11", time: "14:00" },
    { id: "c", title: "Café", dueDate: "2026-12-11", time: "08:30" },
    { id: "d", title: "Feita", dueDate: "2026-12-11", done: true },
    { id: "e", title: "Outro dia", dueDate: "2026-12-12" },
  ],
  habits: [
    { id: "h1", name: "Ler", days: [5], status: "active" },
    { id: "h2", name: "Correr", days: [1], status: "active" },
    { id: "h3", name: "Pausado", days: [5], status: "paused" },
  ],
  tomorrowKey: "2026-12-11",
  weekday: 5,
});
assert.deepEqual(
  plan.tasks.map((task) => task.title),
  ["Café", "Dentista", "Sem hora"],
);
assert.deepEqual(
  plan.habits.map((habit) => habit.name),
  ["Ler"],
);

// Primeiros passos: os cinco do protótipo — tarefa, gasto, água, cor e perfil.
const steps = firstStepsState({});
assert.equal(steps.done, 0);
assert.equal(steps.total, 5);
assert.deepEqual(
  steps.steps.map((step) => step.id),
  ["task", "expense", "water", "accent", "profile"],
);
assert.equal(
  firstStepsState({
    hasTask: true,
    hasExpense: true,
    hasWaterGoal: true,
    hasAccent: true,
    hasProfile: true,
  }).complete,
  true,
);

// Gasto fixo repetido: o fixo gerou o lançamento do mês e há outro, feito à mão, igual.
const recurring = [
  {
    id: "r1",
    type: "out",
    cents: 150000,
    desc: "Aluguel",
    category: "Moradia",
  },
  { id: "r2", type: "out", cents: 9990, desc: "", category: "Internet" },
  {
    id: "r3",
    type: "out",
    cents: 5000,
    desc: "Academia",
    category: "Saúde",
    paused: true,
  },
  { id: "r4", type: "in", cents: 500000, desc: "Salário", category: "Renda" },
];
const tx = [
  {
    id: "1",
    type: "out",
    recId: "r1",
    cents: 150000,
    date: "2026-12-05",
    desc: "Aluguel",
  },
  { id: "2", type: "out", cents: 150000, date: "2026-12-06", desc: "aluguel " },
  {
    id: "3",
    type: "out",
    recId: "r2",
    cents: 9990,
    date: "2026-12-10",
    category: "Internet",
  },
  {
    id: "4",
    type: "out",
    cents: 9990,
    date: "2026-11-10",
    category: "Internet",
  },
  {
    id: "5",
    type: "out",
    recId: "r3",
    cents: 5000,
    date: "2026-12-01",
    desc: "Academia",
  },
  { id: "6", type: "out", cents: 5000, date: "2026-12-02", desc: "Academia" },
];
assert.deepEqual(repeatedFixedExpenses({ recurring, tx, month: "2026-12" }), [
  "Aluguel",
]);
assert.deepEqual(
  repeatedFixedExpenses({ recurring, tx, month: "2026-11" }),
  [],
);
assert.equal(
  homeNotices({ repeatedFixed: ["Aluguel"], monthName: "dezembro" })[0].text,
  "Aluguel parece ter sido lançado duas vezes em dezembro.",
);

// Check-in da manhã: só das 5h às 12h, até responder as duas perguntas ou pular.
const todayKey = "2026-12-10";
assert.equal(checkinState({ hour: 8, todayKey, checkins: [] }).mode, "ask");
assert.equal(checkinState({ hour: 4, todayKey, checkins: [] }).mode, null);
assert.equal(checkinState({ hour: 12, todayKey, checkins: [] }).mode, null);
assert.equal(
  checkinState({
    hour: 9,
    todayKey,
    checkins: [{ date: todayKey, energy: "low", time: null }],
  }).mode,
  "ask",
);
assert.equal(
  checkinState({
    hour: 9,
    todayKey,
    checkins: [{ date: todayKey, dismissed: true }],
  }).mode,
  null,
);
assert.equal(
  checkinState({
    hour: 9,
    todayKey,
    checkins: [{ date: todayKey, energy: "high", time: "day" }],
  }).mode,
  null,
);
// Com pouco tempo, "Dia apertado" segue depois do meio-dia até ser fechado.
assert.equal(
  checkinState({
    hour: 15,
    todayKey,
    checkins: [{ date: todayKey, energy: "low", time: "30m" }],
  }).mode,
  "tight",
);
assert.equal(
  checkinState({
    hour: 9,
    todayKey,
    checkins: [{ date: "2026-12-09", energy: "low", time: "30m" }],
  }).mode,
  "ask",
);

// Essenciais: prioridade alta, depois atrasadas, depois hora mais cedo; no máximo 3.
const essentials = essentialTasks(
  [
    { id: "a", dueDate: todayKey, time: "15:00" },
    { id: "b", dueDate: todayKey, priority: "high" },
    { id: "c", dueDate: "2026-12-08" },
    { id: "d", dueDate: todayKey, time: "09:00" },
    { id: "e", dueDate: todayKey, done: true, priority: "high" },
    { id: "f", dueDate: "2026-12-11", priority: "high" },
  ],
  todayKey,
);
assert.deepEqual(
  essentials.map((task) => task.id),
  ["b", "c", "d"],
);

console.log("home-today: ok");

// Feita às 23h de São Paulo (UTC no dia seguinte) conta no dia local.
process.env.TZ = "America/Sao_Paulo";
assert.equal(
  usualDailyCompletions(
    [1, 2, 3, 4, 5].map((n) => ({
      done: true,
      doneAt: `2026-12-0${n + 1}T02:00:00.000Z`,
    })),
    "2026-12-06",
  ),
  usualDailyCompletions(
    [1, 2, 3, 4, 5].map((n) => ({ done: true, doneAt: `2026-12-0${n}` })),
    "2026-12-06",
  ),
);
