import assert from 'node:assert/strict';
import test from 'node:test';
import { isSolvedDay, nextStepDue, summaryOfferDue } from '../src/js/features/day/next-steps.js';

const solved = [{ done: true }, { done: true }];
const open = [{ done: true }, { done: false }];
const account = ({ habits = true, habitList = [], prefs = {} } = {}) => ({
  settings: { areas: { habits }, prefs },
  habits: habitList,
});

test('dia resolvido precisa de pelo menos uma coisa e nada faltando', () => {
  assert.equal(isSolvedDay([]), false);
  assert.equal(isSolvedDay(open), false);
  assert.equal(isSolvedDay(solved), true);
});

test('pergunta do resumo aparece uma vez, só no dia resolvido, e não com o resumo já ligado', () => {
  assert.equal(summaryOfferDue({}, solved), true);
  assert.equal(summaryOfferDue({}, open), false);
  assert.equal(summaryOfferDue({ summaryOffered: true }, solved), false);
  assert.equal(summaryOfferDue({ reminders: { on: true } }, solved), false);
});

test('próximo passo só sugere hábito com a área ligada, sem hábitos e sem ter sido dispensado', () => {
  assert.equal(nextStepDue(account(), solved), true);
  assert.equal(nextStepDue(account(), open), false);
  assert.equal(nextStepDue(account({ habits: false }), solved), false);
  assert.equal(nextStepDue(account({ habitList: [{ id: 'agua' }] }), solved), false);
  assert.equal(nextStepDue(account({ prefs: { nextStepDismissed: true } }), solved), false);
});
