// Planejar: repetição personalizada, lembrete, dia em blocos, foco único, rotinas, revisão do mês e do ano,
// evento na agenda e os campos extras que vão para as preferências da conta.
import assert from "node:assert/strict";
import {
  baseRepeatOf,
  nextDueByRule,
  nextDueOf,
  normalizeRepeatRule,
  repeatRuleLabel,
  simplifyRepeatRule,
} from "../src/js/features/planning/recurrence.js";
import { normalizeRemind } from "../src/js/features/planning/reminders.js";
import {
  busyBlocks,
  clashesAt,
  durationLabel,
  fitSlot,
  freeSlots,
  toMinutes,
} from "../src/js/features/planning/day-blocks.js";
import {
  eveningLeftovers,
  focusCandidates,
  focusPhase,
  focusTask,
  normalizeDayFocus,
  setSingleFocus,
  singleFocusId,
  toggleFocus,
} from "../src/js/features/planning/day-focus.js";
import {
  CAPTURE_SOMEDAY,
  compactDurationLabel,
  dayItemCounts,
  dayItems,
  dayLoad,
  normalizePlanCapture,
  weekDayDots,
  weekDayStats,
} from "../src/js/features/planning/day-items.js";
import { dayWeather } from "../src/js/features/planning/day-weather.js";
import {
  normalizeRoutineLog,
  normalizeRoutines,
  parseRoutineSteps,
  routineProgress,
  toggleRoutineStep,
} from "../src/js/features/planning/routines.js";
import {
  periodRange,
  periodReview,
  periodTitle,
  shiftPeriod,
} from "../src/js/features/planning/period-review.js";
import {
  googleCalendarTemplateUrl,
  outsideAppUrl,
  taskIcs,
} from "../src/js/features/planning/calendar-link.js";
import {
  collectTaskExtras,
  taskExtrasFor,
} from "../src/js/features/planning/task-extras.js";
import {
  AREA_PAGES,
  areaPageOf,
  openAreaPage,
} from "../src/js/features/area-pages.js";

// Planejar e Cuidados: uma fileira de abas por área; cada página lida do estado volta a ser ela mesma.
assert.deepEqual(
  AREA_PAGES.planejar.filter(({ tab }) => !tab).map(({ title }) => title),
  ["Semana", "Mês", "Listas", "Ano"],
);
for (const [route, pages] of Object.entries(AREA_PAGES)) {
  for (const { id, tab } of pages) {
    const state = {};
    openAreaPage(route, state, id);
    assert.equal(areaPageOf(route, state).id, id);
    assert.ok(!tab || pages.some((item) => item.id === tab && !item.tab));
  }
  const state = {};
  openAreaPage(route, state, "não existe");
  assert.equal(areaPageOf(route, state).id, pages[0].id);
}
assert.equal(areaPageOf("financas", {}), null);

// Repetição personalizada
const biweekly = { kind: "weeks", every: 2, days: [3, 1, 1, 9] };
assert.deepEqual(normalizeRepeatRule(biweekly), {
  kind: "weeks",
  every: 2,
  days: [1, 3],
});
assert.equal(normalizeRepeatRule({ kind: "weeks", every: 0 }), null);
assert.equal(normalizeRepeatRule({ kind: "hours", every: 2 }), null);
assert.equal(baseRepeatOf(biweekly), "week");
assert.equal(baseRepeatOf({ kind: "after", days: 3 }), "day");
assert.equal(simplifyRepeatRule({ kind: "days", every: 1 }), null);
let due = "2026-12-07";
const seen = [];
for (let i = 0; i < 4; i++) seen.push((due = nextDueByRule(due, biweekly)));
assert.deepEqual(seen, [
  "2026-12-09",
  "2026-12-21",
  "2026-12-23",
  "2027-01-04",
]);
assert.equal(
  nextDueByRule("2026-12-10", { kind: "after", days: 3 }, "2026-12-13"),
  "2026-12-16",
);
assert.equal(
  nextDueByRule("2027-01-31", { kind: "months", every: 1 }),
  "2027-02-28",
);
assert.equal(
  nextDueOf({ dueDate: "2026-12-11", repeat: "day" }, "2026-12-11"),
  "2026-12-12",
);
assert.equal(repeatRuleLabel(biweekly), "A cada 2 semanas, seg e qua");
assert.equal(
  repeatRuleLabel({ kind: "after", days: 1 }),
  "1 dia depois de feita",
);

// Lembrete
assert.equal(normalizeRemind("30"), 30);
assert.equal(normalizeRemind("15"), null);
assert.equal(normalizeRemind(""), null);

// Dia em blocos
const blocks = busyBlocks({
  events: [
    { title: "Reunião", time: "09:00", end: "10:30" },
    { title: "Feriado", allDay: true },
  ],
  tasks: [{ id: "t1", title: "Mercado", time: "12:00", duration: 45 }],
});
assert.deepEqual(
  blocks.map((block) => [block.kind, block.start, block.end]),
  [
    ["event", 540, 630],
    ["task", 720, 765],
  ],
);
const slots = freeSlots(blocks, { from: 8 * 60 });
assert.deepEqual(
  slots.map((slot) => [slot.start, slot.end]),
  [
    [480, 540],
    [630, 720],
    [765, 1320],
  ],
);
assert.equal(fitSlot(slots, 90), 630);
assert.equal(fitSlot(slots, 120), 765);
assert.equal(fitSlot(slots, 60), 480);
assert.equal(clashesAt(blocks, toMinutes("09:30"), 30).length, 1);
assert.equal(durationLabel(90), "1 h 30 min");

// As 3 do dia
let focus = {};
for (const id of ["a", "b", "c"])
  focus = toggleFocus(focus, "2026-12-11", id).focus;
assert.equal(toggleFocus(focus, "2026-12-11", "d").full, true);
assert.deepEqual(
  toggleFocus(focus, "2026-12-11", "b").focus["2026-12-11"].ids,
  ["a", "c"],
);
assert.deepEqual(
  normalizeDayFocus({
    bad: 1,
    "2026-12-11": { ids: ["a", "a", 7], closed: true },
  }),
  {
    "2026-12-11": { ids: ["a"], closed: true },
  },
);
assert.equal(focusPhase(9, undefined), "morning");
assert.equal(focusPhase(9, { ids: ["a"] }), "day");
assert.equal(focusPhase(19, { ids: ["a"] }), "evening");
assert.equal(focusPhase(19, { ids: [], closed: true }), "closed");
const dayTasks = [
  { id: "a", title: "A", dueDate: "2026-12-11" },
  { id: "b", title: "B", dueDate: "2026-12-10" },
  { id: "c", title: "C", dueDate: "2026-12-11", done: true },
  {
    id: "g",
    title: "Agenda",
    dueDate: "2026-12-11",
    groupId: "google-calendar:x",
  },
];
assert.deepEqual(
  focusCandidates(dayTasks, "2026-12-11").map((task) => task.id),
  ["a", "b"],
);
assert.deepEqual(
  eveningLeftovers(dayTasks, "2026-12-11", ["a"]).map((task) => task.id),
  ["a"],
);

// Foco único do dia (Parte 2): o primeiro id guardado é o foco; trocar grava um só.
assert.equal(
  singleFocusId({ "2026-12-11": { ids: ["a", "b"] } }, "2026-12-11"),
  "a",
);
assert.equal(singleFocusId({}, "2026-12-11"), "");
assert.deepEqual(
  setSingleFocus({ "2026-12-11": { ids: ["a", "b"] } }, "2026-12-11", "c")
    .focus,
  {
    "2026-12-11": { ids: ["c"] },
  },
);
assert.equal(
  focusTask(dayTasks, { "2026-12-11": { ids: ["b", "a"] } }, "2026-12-11").id,
  "b",
);

// Itens do dia: um só conjunto alimenta lista e contadores (tarefas + eventos da Agenda).
// A tarefa-espelho do evento nunca conta separada; o feito dela vira o feito do evento.
const bugDay = dayItems({
  tasks: [
    {
      id: "m1",
      title: "Daily - QA Azul",
      dueDate: "2026-12-15",
      time: "10:15",
      groupId: "google-calendar:e1",
    },
    {
      id: "t1",
      title: "Escrever",
      dueDate: "2026-12-15",
      time: "09:00",
      duration: 30,
    },
    { id: "t2", title: "Ler", dueDate: "2026-12-15", duration: 45, done: true },
  ],
  events: [
    {
      title: "Daily - QA Azul",
      day: "2026-12-15",
      time: "10:15",
      calendarName: "Trabalho",
      accountLabel: "elisa.justino@wefit.com.br",
    },
    {
      title: "Status B2C",
      day: "2026-12-15",
      time: "10:30",
      calendarName: "Trabalho",
      accountLabel: "elisa.justino@wefit.com.br",
    },
  ],
  day: "2026-12-15",
});
assert.deepEqual(
  bugDay.map((item) => [item.kind, item.title]),
  [
    ["task", "Escrever"],
    ["event", "Daily - QA Azul"],
    ["event", "Status B2C"],
    ["task", "Ler"],
  ],
);
assert.deepEqual(dayItemCounts(bugDay), { total: 4, done: 1, open: 3 });
// O cenário do bug ao vivo (só 2 eventos, nenhuma tarefa) conta 2, não 0.
assert.deepEqual(
  dayItemCounts(
    dayItems({
      tasks: [],
      events: [
        { title: "Daily - QA Azul", day: "2026-12-15", time: "10:15" },
        { title: "Status B2C", day: "2026-12-15", time: "10:30" },
      ],
      day: "2026-12-15",
    }),
  ),
  { total: 2, done: 0, open: 2 },
);
assert.equal(dayLoad(bugDay), 195);
assert.equal(compactDurationLabel(210), "3h30");
assert.equal(compactDurationLabel(60), "1h");
assert.equal(compactDurationLabel(30), "30 min");
// Semana: os pontos são verdes por feita, depois vermelhos por prioridade alta em aberto (até 3).
assert.deepEqual(weekDayDots({ done: 2, high: 2 }), ["done", "done", "high"]);
assert.deepEqual(weekDayDots({ done: 0, high: 0 }), []);
const monday = weekDayStats({
  tasks: [
    {
      id: "t1",
      title: "A",
      dueDate: "2026-12-14",
      duration: 60,
      priority: "high",
    },
  ],
  events: [{ title: "Daily", day: "2026-12-14", time: "09:00" }],
  day: "2026-12-14",
});
assert.equal(monday.total, 2);
assert.equal(monday.high, 1);
// A tarefa (60 min) + o evento sem fim (60 min por padrão).
assert.equal(monday.load, 120);
assert.equal(monday.weekend, false);

// Tempo do dia: texto de exemplo do protótipo por dia da semana (sem fonte real no app).
assert.equal(
  dayWeather("2026-12-14").headline,
  "Sol de manhã, chuva no fim da tarde",
);
assert.equal(dayWeather("2026-12-14").max, 24);
assert.equal(dayWeather("2026-12-15").headline, "Sol o dia todo");
assert.equal(dayWeather("2026-12-17").detail.includes("guarda-chuva"), true);

// Captura "Adicionar num toque": normalização e destinos.
assert.deepEqual(normalizePlanCapture({}, "2026-12-14"), {
  title: "",
  day: "2026-12-14",
  withTime: false,
  time: "",
  timeTouched: false,
  duration: 30,
});
assert.deepEqual(
  normalizePlanCapture(
    { day: "algum-dia", withTime: true, time: "13:30", duration: 200 },
    "2026-12-14",
  ),
  {
    title: "",
    day: CAPTURE_SOMEDAY,
    withTime: true,
    time: "13:30",
    timeTouched: false,
    duration: 30,
  },
);
assert.equal(normalizePlanCapture({ time: "9:5" }, "2026-12-14").time, "");
assert.equal(
  normalizePlanCapture({ withTime: true, time: "13:30" }, "2026-12-14").time,
  "13:30",
);

// Rotinas
assert.deepEqual(parseRoutineSteps("- Água\n\n2. Cama\n• Café"), [
  "Água",
  "Cama",
  "Café",
]);
const [routine] = normalizeRoutines([
  {
    id: "r1",
    name: " Manhã ",
    days: [1, 1, 9],
    steps: [
      { id: "s1", title: "Água" },
      { id: "s2", title: "Cama" },
    ],
  },
]);
assert.deepEqual(routine.days, [1]);
assert.equal(routine.name, "Manhã");
let log = toggleRoutineStep({}, routine, "2026-12-07", "s1");
assert.equal(routineProgress(routine, log, "2026-12-07").count, 1);
log = toggleRoutineStep(log, routine, "2026-12-07", null);
assert.equal(routineProgress(routine, log, "2026-12-07").complete, true);
log = toggleRoutineStep(log, routine, "2026-12-07", null);
assert.deepEqual(normalizeRoutineLog(log), {});

// Revisão do mês e do ano
assert.deepEqual(periodRange("month", "2027-02"), {
  from: "2027-02-01",
  to: "2027-02-28",
});
assert.equal(periodTitle("month", "2026-12"), "dezembro de 2026");
assert.equal(shiftPeriod("month", "2026-12", 1), "2027-01");
assert.equal(shiftPeriod("year", "2026", -1), "2025");
const review = periodReview({
  kind: "month",
  key: "2026-12",
  today: "2026-12-11",
  tasks: [
    {
      id: "a",
      title: "A",
      done: true,
      doneAt: "2026-12-07T15:00:00.000Z",
      priority: "high",
    },
    { id: "b", title: "B", done: true, dueDate: "2026-12-08" },
    { id: "c", title: "C", dueDate: "2026-12-05" },
    { id: "d", title: "D", dueDate: "2026-12-20" },
  ],
  habits: [
    {
      id: "h",
      name: "Ler",
      days: [0, 1, 2, 3, 4, 5, 6],
      completions: ["2026-12-01", "2026-12-02"],
    },
  ],
  dayFocus: { "2026-12-07": { ids: ["a"] }, "2026-12-08": { ids: ["c"] } },
  routines: [routine],
  routineLog: { "2026-12-07": { r1: ["s1", "s2"] } },
  annualGoals: [{ id: "g", done: true }, { id: "g2" }],
});
assert.equal(review.done.length, 2);
assert.deepEqual(
  review.leftOpen.map((task) => task.id),
  ["c"],
);
assert.equal(review.highPriorityDone, 1);
assert.equal(review.habits[0].completed, 2);
assert.equal(review.focusDays, 2);
assert.equal(review.focusKept, 1);
assert.equal(review.routines[0].complete, 1);
assert.equal(review.goalsDone, 1);
assert.equal(
  periodReview({ kind: "year", key: "2027", today: "2026-12-11" }).started,
  false,
);

// Evento na agenda
const url = new URL(
  googleCalendarTemplateUrl({
    title: "Dentista",
    dueDate: "2026-12-12",
    time: "23:45",
  }),
);
assert.equal(url.hostname, "calendar.google.com");
assert.equal(url.searchParams.get("dates"), "20261212T234500/20261213T001500");
assert.equal(url.searchParams.get("ctz"), "America/Sao_Paulo");
assert.equal(
  new URL(
    googleCalendarTemplateUrl({ title: "Folga", dueDate: "2026-12-31" }),
  ).searchParams.get("dates"),
  "20261231/20270101",
);
// No app instalado no iPhone, o link vai para o Safari; no navegador, fica como está.
const calendarHref =
  "https://calendar.google.com/calendar/render?action=TEMPLATE";
assert.equal(
  outsideAppUrl(calendarHref, { isIos: true, standalone: true }),
  `x-safari-${calendarHref}`,
);
assert.equal(
  outsideAppUrl(calendarHref, { isIos: true, standalone: false }),
  calendarHref,
);
assert.equal(
  outsideAppUrl(calendarHref, { isIos: false, standalone: true }),
  calendarHref,
);
assert.equal(
  outsideAppUrl("http://exemplo.com", { isIos: true, standalone: true }),
  "http://exemplo.com",
);
const ics = taskIcs(
  {
    id: "t-1",
    title: "Pagar; luz, gás",
    dueDate: "2026-12-12",
    time: "09:00",
    duration: 60,
  },
  { now: new Date("2026-12-11T12:00:00Z") },
);
assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
assert.match(ics, /DTSTART;TZID=America\/Sao_Paulo:20261212T090000\r\n/);
assert.match(ics, /DTEND;TZID=America\/Sao_Paulo:20261212T100000\r\n/);
assert.ok(ics.includes("SUMMARY:Pagar\\; luz\\, gás\r\n"));
assert.equal(googleCalendarTemplateUrl({ title: "Sem dia" }), "");

// Campos extras da tarefa nas preferências
const extras = collectTaskExtras([
  { id: "x", duration: 30, repeat: "week", repeatRule: biweekly },
  { id: "y", duration: 3 },
  { id: "z" },
]);
assert.deepEqual(extras, {
  x: { duration: 30, repeatRule: { kind: "weeks", every: 2, days: [1, 3] } },
});
assert.deepEqual(taskExtrasFor(extras.x, { repeat_rule: "week" }), extras.x);
assert.deepEqual(taskExtrasFor(extras.x, { repeat_rule: "month" }), {
  duration: 30,
});

console.log("planning-extras-check: ok");
