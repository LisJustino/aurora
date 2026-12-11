import assert from 'node:assert/strict';
import { captureExamples, capturePlaceholder, capturePreviewSentence } from '../src/js/features/capture/examples.js';
import { filterSearchResults, SEARCH_FILTERS } from '../src/js/features/search/search.js';

// Exemplos só das áreas em uso.
assert.deepEqual(captureExamples(), ['dentista amanhã 14h', 'ligar para a escola sexta']);
assert.ok(captureExamples({ finances: true }).includes('café 12,50'));
assert.ok(captureExamples({ water: true }).includes('água 500'));
assert.ok(!captureExamples({ finances: false }).some((item) => item.includes('12,50')));
assert.equal(capturePlaceholder('café 12,50'), 'Tente: café 12,50');

// A prévia diz antes o que vai ser criado.
assert.equal(capturePreviewSentence({ kind: 'empty' }), 'Escreva e veja aqui o que vai ser criado.');
assert.equal(capturePreviewSentence({ kind: 'water', ml: 500 }), 'Vai somar 500 mL de água hoje.');
assert.equal(
  capturePreviewSentence({ kind: 'finance', entryKind: 'out', cents: 1250, category: 'Alimentação' }).replace(/\s/g, ' '),
  'Vai virar um gasto de R$ 12,50 em Alimentação.',
);
assert.match(capturePreviewSentence({ kind: 'finance', entryKind: 'in', cents: 420000, category: '' }), /^Vai virar uma entrada de R\$\s4\.200,00\.$/);
assert.equal(capturePreviewSentence({ kind: 'task', recognized: false }), 'Vai virar uma tarefa sem data.');
assert.equal(
  capturePreviewSentence({ kind: 'task', recognized: true, dateLabel: 'hoje', time: '14:00' }),
  'Vai virar uma tarefa para hoje às 14:00.',
);
assert.equal(capturePreviewSentence({ kind: 'task', error: 'Data inválida.' }), 'Data inválida.');

// Filtros da busca.
const results = [
  { kind: 'task' }, { kind: 'transaction' }, { kind: 'account' }, { kind: 'habit' }, { kind: 'water' }, { kind: 'action' }, { kind: 'cycle' },
];
assert.equal(SEARCH_FILTERS.map(({ label }) => label).join(','), 'Tudo,Tarefas,Gastos,Hábitos');
assert.equal(filterSearchResults(results, 'all').length, 7);
assert.deepEqual(filterSearchResults(results, 'tasks').map(({ kind }) => kind), ['task']);
assert.deepEqual(filterSearchResults(results, 'finance').map(({ kind }) => kind), ['transaction', 'account']);
assert.deepEqual(filterSearchResults(results, 'habits').map(({ kind }) => kind), ['habit', 'water']);
assert.equal(filterSearchResults(results, 'desconhecido').length, 7);
console.log('capture: ok');

// Telas vazias que ensinam: frase, três exemplos tocáveis e o botão de criar o primeiro item.
{
  const { teachingEmptyState } = await import('../src/js/utils/empty-state.js');
  const { FIRST_ACCOUNT_EMPTY } = await import('../src/js/features/finance/first-account.js');
  const html = teachingEmptyState(FIRST_ACCOUNT_EMPTY).s;
  assert.match(html, /Comece pela conta onde seu dinheiro fica/);
  assert.equal((html.match(/data-action="acct-new-named"/g) || []).length, 3);
  assert.match(html, /data-v="Poupança" data-type="savings"/);
  assert.match(html, /data-action="acct-new"/);
  const escaped = teachingEmptyState({
    title: 'T',
    text: 'x',
    examples: [{ label: '<b>', action: 'capture-open-with', data: { v: '"><script>' } }],
  }).s;
  assert.doesNotMatch(escaped, /<script>|<b>/);
}
