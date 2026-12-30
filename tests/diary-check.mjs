import assert from 'node:assert/strict';
import {
  DIARY_MOODS,
  diaryDayLabel,
  diaryDays,
  diaryEntryFor,
  diaryHistory,
  diaryMemory,
  diaryMonth,
  diaryMood,
  diaryPreview,
  hideMemory,
  upsertDiaryEntry,
} from '../src/js/features/home/diary.js';

// Uma entrada por dia: atualizar não duplica nem mexe nos outros dias.
let diary = upsertDiaryEntry([], '2026-12-10', { text: 'Dia bom.' });
diary = upsertDiaryEntry(diary, '2026-12-09', { mood: 2 });
diary = upsertDiaryEntry(diary, '2026-12-10', { mood: 5 });
assert.deepEqual(
  diary.map((entry) => entry.date),
  ['2026-12-09', '2026-12-10'],
);
assert.deepEqual(diaryEntryFor(diary, '2026-12-10'), {
  date: '2026-12-10',
  text: 'Dia bom.',
  mood: 5,
});

// Humor fora de 1 a 5 vira vazio; entrada sem texto nem humor sai da lista.
assert.equal(upsertDiaryEntry([], '2026-12-10', { text: 'x', mood: 9 })[0].mood, null);
assert.deepEqual(
  upsertDiaryEntry(diary, '2026-12-09', { mood: null }).map((entry) => entry.date),
  ['2026-12-10'],
);
assert.deepEqual(upsertDiaryEntry([], '2026-12-10', { text: '   ' }), []);

// Lista de dias anteriores: só antes de hoje, do mais novo ao mais velho.
diary = upsertDiaryEntry(diary, '2026-12-08', {
  text: 'Primeiro dia do diário.',
});
const history = diaryHistory(diary, '2026-12-10');
assert.deepEqual(
  history.map((item) => item.date),
  ['2026-12-09', '2026-12-08'],
);
assert.equal(history[0].preview, '');
assert.equal(history[0].mood[2], 'Puxado');

// Começo do texto: uma linha só e sem cortar palavra no meio.
assert.equal(diaryPreview('Hoje\n\nfoi   um dia'), 'Hoje foi um dia');
const long = diaryPreview('palavra '.repeat(30), 40);
assert.ok(long.endsWith('palavra…'), long);
assert.ok(long.length <= 41);

assert.equal(DIARY_MOODS.length, 5);
assert.equal(diaryMood(1)[2], 'Difícil');
assert.equal(diaryMood(7), null);
assert.equal(diaryDayLabel('2026-12-10', '2026-12-10'), 'Quinta, 10 de dezembro');
assert.equal(diaryDayLabel('2025-12-10', '2026-12-10'), 'Quarta, 10 de dezembro de 2025');

console.log('diary: ok');

// Lembrança: o mesmo dia de um ano atrás e, sem ele, o de um mês atrás. Dia ruim ou sem humor nunca volta.
const memories = [
  { date: '2025-12-27', text: 'Praia.', mood: 5 },
  { date: '2026-11-27', text: 'Cerâmica.', mood: 3 },
];
const memoryOf = (list, hidden) => {
  const found = diaryMemory(list, '2026-12-27', hidden);
  return found && [found.title, found.entry.text];
};
assert.deepEqual(memoryOf(memories), ['Há um ano', 'Praia.']);
assert.deepEqual(memoryOf(memories, hideMemory(undefined, '2025-12-27')), ['Há um mês', 'Cerâmica.']);
for (const mood of [1, 2, null]) assert.equal(memoryOf([{ ...memories[1], mood }]), null);
assert.equal(memoryOf([{ ...memories[1], text: ' ' }]), null);
assert.deepEqual(hideMemory(['a', 'b'], 'a'), ['b', 'a']);

// O mês do Diário tem todos os dias, com ou sem página.
const month = diaryMonth(memories, '2026-11');
assert.equal(month.length, 30);
assert.deepEqual(month[26], { day: '2026-11-27', hasPage: true, mood: 3 });
assert.deepEqual(month[0], { day: '2026-11-01', hasPage: false, mood: null });

// A semana atravessa o mês, com o primeiro e o último dia incluídos.
assert.deepEqual(
  diaryDays([{ date: '2026-12-01', text: '', mood: 3 }], '2026-11-29', '2026-12-02').map(({ day, mood }) => [
    day,
    mood,
  ]),
  [
    ['2026-11-29', null],
    ['2026-11-30', null],
    ['2026-12-01', 3],
    ['2026-12-02', null],
  ],
);
assert.equal(diaryMonth([], '2028-02').length, 29);
