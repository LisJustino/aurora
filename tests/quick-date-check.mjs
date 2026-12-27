import assert from 'node:assert/strict';
import { parseQuickDate } from '../src/js/features/planning/quick-date.js';

// sem data reconhecida, a data volta como hoje, mas recognized é falso:
// quem chama decide o prazo (a captura rápida deixa sem prazo).
const plain = parseQuickDate('Comprar presente', '2026-12-05');
assert.equal(plain.date, '2026-12-05');
assert.equal(plain.recognized, false);
assert.equal(plain.title, 'Comprar presente');

// data sem ano que já passou vai para o ano que vem
assert.equal(parseQuickDate('Renovar documento 20/11', '2026-12-05').date, '2027-11-20');
assert.equal(parseQuickDate('Renovar documento 20/11', '2026-11-18').date, '2026-11-20');
assert.equal(parseQuickDate('Renovar documento 20/11/2026', '2026-12-05').date, '2026-11-20');
assert.equal(parseQuickDate('Aniversário 29/02', '2026-03-01').date, '2028-02-29');

// “próxima semana” é a próxima segunda-feira
assert.equal(parseQuickDate('Revisar próxima semana', '2026-11-18').date, '2026-11-23'); // quarta -> segunda
assert.equal(parseQuickDate('Revisar próxima semana', '2026-11-23').date, '2026-11-30'); // segunda -> próxima segunda
assert.equal(parseQuickDate('Revisar próxima semana', '2026-11-22').date, '2026-11-23'); // domingo -> segunda

// o resto continua igual
assert.equal(parseQuickDate('Pagar sexta-feira', '2026-11-10').date, '2026-11-13');
assert.equal(parseQuickDate('Revisar amanhã 14h30', '2026-11-10').date, '2026-11-11');
assert.equal(parseQuickDate('Revisar amanhã 14h30', '2026-11-10').time, '14:30');
assert.ok(parseQuickDate('Agendar consulta 31/02', '2026-11-18').error);

// "dia 30" é a próxima vez que o dia existe
const dayOf = (text, today = '2026-12-27') => parseQuickDate(text, today).date;
assert.equal(dayOf('Dentista dia 30'), '2026-12-30');
assert.equal(dayOf('Dentista dia 27'), '2026-12-27');
assert.equal(dayOf('Dentista dia 10'), '2027-01-10');
assert.equal(dayOf('Dentista dia 31', '2027-02-03'), '2027-03-31');
assert.equal(dayOf('Festa dia 5 de março'), '2027-03-05');
assert.equal(dayOf('Consulta dia 28 do mês que vem'), '2027-01-28');
assert.equal(dayOf('Dentista sexta, dia 30'), '2026-12-30');
assert.equal(dayOf('Dentista dia 30, sexta'), '2026-12-30');
assert.deepEqual(parseQuickDate('Dentista dia 30 às 15h30', '2026-12-27'), {
  title: 'Dentista',
  date: '2026-12-30',
  time: '15:30',
  recognized: true,
});
assert.equal(parseQuickDate('Pagar luz dia 10/01', '2026-12-27').title, 'Pagar luz');
assert.equal(parseQuickDate('Dia 40', '2026-12-27').recognized, false);
assert.equal(parseQuickDate('Bom dia 30 reais', '2026-12-27').recognized, false);

console.log('quick-date-check: ok');
