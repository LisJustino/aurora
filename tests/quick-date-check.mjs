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

console.log('quick-date-check: ok');
