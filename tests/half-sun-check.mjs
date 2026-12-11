import assert from 'node:assert/strict';
import { halfSun, halfSunPoint, halfSunProgress } from '../src/js/utils/half-sun.js';

// Progresso fica sempre entre 0 e 1, mesmo com dados ruins.
assert.equal(halfSunProgress(3, 5), 0.6);
assert.equal(halfSunProgress(9, 5), 1);
assert.equal(halfSunProgress(-1, 5), 0);
assert.equal(halfSunProgress(2, 0), 0);
assert.equal(halfSunProgress('x', 5), 0);

// O sol começa à esquerda do horizonte, passa pelo topo na metade e termina à direita.
const start = halfSunPoint(0);
const middle = halfSunPoint(0.5);
const end = halfSunPoint(1);
assert.equal(Math.round(start.x), 11);
assert.equal(Math.round(start.y), 112);
assert.equal(Math.round(middle.x), 110);
assert.equal(Math.round(middle.y), 13);
assert.equal(Math.round(end.x), 209);

// O leitor de tela recebe a frase; os textos do centro não são lidos duas vezes.
const html = halfSun({ value: 3, total: 5, label: 'Hoje: 3 de 5 tarefas feitas. Faltam 2.', big: '3 de 5', small: 'para hoje' }).s;
assert.match(html, /role="img"/);
assert.match(html, /aria-label="Hoje: 3 de 5 tarefas feitas\. Faltam 2\."/);
assert.match(html, /stroke-dasharray="60 100"/);
assert.match(html, /<figcaption class="half-sun-center" aria-hidden="true"><b>3 de 5<\/b><span>para hoje<\/span>/);
assert.doesNotMatch(html, /is-complete/);

// Sem nada feito, o arco cheio não é desenhado; completo ganha a classe para o "Dia completo".
assert.doesNotMatch(halfSun({ value: 0, total: 4, label: 'Nada feito ainda.' }).s, /half-sun-fill/);
assert.match(halfSun({ value: 4, total: 4, label: 'Tudo feito.' }).s, /is-complete/);

// Textos vindos da pessoa são escapados.
assert.match(halfSun({ value: 1, total: 2, label: '<b>x</b>', big: '<i>' }).s, /aria-label="&lt;b&gt;x&lt;\/b&gt;"/);

// Tamanho desconhecido cai no grande.
assert.match(halfSun({ value: 1, total: 2, label: 'x', size: 'gigante' }).s, /half-sun--lg/);
console.log('half-sun: ok');
