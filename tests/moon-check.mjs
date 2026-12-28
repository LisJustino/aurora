import assert from 'node:assert/strict';
import test from 'node:test';
process.env.TZ = 'America/Sao_Paulo';
const { moonPhases } = await import('../src/js/features/planning/moon.js');

const days = (month) => moonPhases(month).map(({ day, phase }) => [Number(day.slice(8)), phase]);

test('dá o dia de cada fase no fuso do aparelho', () => {
  assert.deepEqual(days('2026-12'), [
    [1, 3],
    [8, 0],
    [17, 1],
    [23, 2],
    [30, 3],
  ]);
});
