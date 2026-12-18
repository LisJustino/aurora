import assert from "node:assert/strict";
import {
  DIARY_MOODS,
  diaryDayLabel,
  diaryEntryFor,
  diaryHistory,
  diaryMood,
  diaryPreview,
  upsertDiaryEntry,
} from "../src/js/features/home/diary.js";

// Uma entrada por dia: atualizar não duplica nem mexe nos outros dias.
let diary = upsertDiaryEntry([], "2026-12-10", { text: "Dia bom." });
diary = upsertDiaryEntry(diary, "2026-12-09", { mood: 2 });
diary = upsertDiaryEntry(diary, "2026-12-10", { mood: 5 });
assert.deepEqual(
  diary.map((entry) => entry.date),
  ["2026-12-09", "2026-12-10"],
);
assert.deepEqual(diaryEntryFor(diary, "2026-12-10"), {
  date: "2026-12-10",
  text: "Dia bom.",
  mood: 5,
});

// Humor fora de 1 a 5 vira vazio; entrada sem texto nem humor sai da lista.
assert.equal(
  upsertDiaryEntry([], "2026-12-10", { text: "x", mood: 9 })[0].mood,
  null,
);
assert.deepEqual(
  upsertDiaryEntry(diary, "2026-12-09", { mood: null }).map(
    (entry) => entry.date,
  ),
  ["2026-12-10"],
);
assert.deepEqual(upsertDiaryEntry([], "2026-12-10", { text: "   " }), []);

// Lista de dias anteriores: só antes de hoje, do mais novo ao mais velho.
diary = upsertDiaryEntry(diary, "2026-12-08", {
  text: "Primeiro dia do diário.",
});
const history = diaryHistory(diary, "2026-12-10");
assert.deepEqual(
  history.map((item) => item.date),
  ["2026-12-09", "2026-12-08"],
);
assert.equal(history[0].preview, "");
assert.equal(history[0].mood[2], "Pesado");

// Começo do texto: uma linha só e sem cortar palavra no meio.
assert.equal(diaryPreview("Hoje\n\nfoi   um dia"), "Hoje foi um dia");
const long = diaryPreview("palavra ".repeat(30), 40);
assert.ok(long.endsWith("palavra…"), long);
assert.ok(long.length <= 41);

assert.equal(DIARY_MOODS.length, 5);
assert.equal(diaryMood(1)[2], "Difícil");
assert.equal(diaryMood(7), null);
assert.equal(
  diaryDayLabel("2026-12-10", "2026-12-10"),
  "Quinta, 10 de dezembro",
);
assert.equal(
  diaryDayLabel("2025-12-10", "2026-12-10"),
  "Quarta, 10 de dezembro de 2025",
);

console.log("diary: ok");
