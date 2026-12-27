// A frase de Hoje acompanha a hora e nunca manda esperar o que vence hoje.
import assert from 'node:assert/strict';
import test from 'node:test';
import { dayPart, farewell, greeting } from '../src/js/features/day/mood-of-day.js';

const at = (hour, minute = 0) => new Date(2026, 11, 22, hour, minute);
const item = (title, extra = {}) => ({ title, kind: 'task', hour: null, late: false, done: false, ...extra });

test('o dia tem quatro partes', () => {
  const parts = [0, 4, 5, 11, 12, 16, 17, 18, 19, 23].map((hour) => dayPart(at(hour)));
  assert.deepEqual(parts, ['noite', 'noite', 'manha', 'manha', 'tarde', 'tarde', 'fim', 'fim', 'noite', 'noite']);
});

test('de dia, fala do próximo horário', () => {
  const items = [item('Relatório'), item('Consulta', { hour: 14 })];
  assert.equal(greeting(items, at(9), 'Marina'), 'Bom dia, Marina. Dá para resolver uma coisa antes das 14h.');
  assert.equal(greeting(items, at(13, 40), 'Marina'), 'Boa tarde, Marina. Às 14h tem Consulta.');
  assert.equal(greeting(items, at(15), 'Marina'), 'Boa tarde, Marina. Nada mais tem hora marcada hoje.');
  assert.equal(greeting([item('Almoço', { hour: 13.5 })], at(9)), 'Bom dia. Às 13h30 tem Almoço.');
  assert.equal(
    greeting([item('Pão'), item('Banco', { hour: 1 + 12 })], at(9)),
    'Bom dia. Dá para resolver uma coisa antes das 13h.',
  );
});

test('o que já foi feito e o que está atrasado não contam como próximo horário', () => {
  const items = [
    item('Ontem', { hour: 18, late: true }),
    item('Feita', { hour: 16, done: true }),
    item('Banco', { hour: 17 }),
  ];
  assert.equal(greeting(items, at(14)), 'Boa tarde. Dá para resolver uma coisa antes das 17h.');
});

test('no fim do dia, não cobra', () => {
  assert.equal(greeting([item('Um')], at(18), 'Marina'), 'O dia está acabando, Marina. Falta pouco.');
  const many = [1, 2, 3, 4].map((id) => item(`${id}`));
  assert.equal(greeting(many, at(18)), 'O dia está acabando. Que tal só mais uma?');
});

test('à noite, só diz que pode esperar quando pode', () => {
  assert.equal(greeting([item('Um')], at(21), 'Marina'), 'Boa noite, Marina. O que sobrar pode esperar até amanhã.');
  assert.equal(greeting([item('Internet', { kind: 'bill' })], at(21)), 'Boa noite. Internet ainda vence hoje.');
  assert.equal(greeting([item('Pílula', { kind: 'pill' })], at(21)), 'Boa noite. Falta pouco para fechar o dia.');
  assert.equal(greeting([item('Remédio', { hour: 22 })], at(21)), 'Boa noite. Às 22h tem Remédio.');
  assert.equal(greeting([item('Um')], at(2)), 'Boa noite. O dia ainda nem começou.');
});

test('dia sem nada convida a escrever', () => {
  assert.equal(greeting([], at(9), 'Marina'), 'Bom dia, Marina. Escreva aqui embaixo o que precisa fazer.');
});

test('o dia resolvido se despede conforme a hora', () => {
  const tomorrow = [item('Presente'), item('Time', { hour: 10.25 }), item('Jantar', { hour: 20 })];
  assert.equal(farewell(at(9), 'Marina'), 'Ainda é cedo, Marina. O resto do dia é seu.');
  assert.equal(farewell(at(15)), 'A tarde ficou livre. Aproveite.');
  assert.equal(farewell(at(18)), 'Tudo pronto por hoje. A noite é sua.');
  assert.equal(farewell(at(21), 'Marina', tomorrow), 'Pode descansar, Marina. Amanhã começa às 10h15.');
  assert.equal(farewell(at(21), 'Marina', [item('Presente')]), 'Pode descansar, Marina.');
  assert.equal(farewell(at(2), '', tomorrow), 'Pode descansar.');
});
