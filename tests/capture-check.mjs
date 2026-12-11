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
assert.equal(capturePreviewSentence({ kind: 'task', recognized: false }), 'Vai virar uma tarefa em Algum dia, sem data.');
assert.equal(
  capturePreviewSentence({ kind: 'task', recognized: true, dateLabel: 'hoje', time: '14:00' }),
  'Vai virar uma tarefa para hoje às 14:00.',
);
assert.equal(capturePreviewSentence({ kind: 'task', error: 'Data inválida.' }), 'Data inválida.');

// Filtros da busca.
const results = [
  { kind: 'task' }, { kind: 'transaction' }, { kind: 'account' }, { kind: 'habit' }, { kind: 'water' }, { kind: 'action' }, { kind: 'cycle' },
];
assert.equal(SEARCH_FILTERS.map(({ label }) => label).join(','), 'Tudo,Tarefas,Finanças,Hábitos');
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

// Repetir escrevendo: a expressão sai do título, marca a repetição e o primeiro dia.
{
  const { parseQuickRepeat, repeatLabel } = await import('../src/js/features/planning/recurrence.js');
  const today = '2026-12-11'; // sexta
  assert.deepEqual(parseQuickRepeat('pagar aluguel todo dia 5', today), {
    title: 'pagar aluguel',
    repeat: 'month',
    date: '2027-01-05',
    time: '',
  });
  assert.deepEqual(parseQuickRepeat('academia toda segunda 7h', today), {
    title: 'academia',
    repeat: 'week',
    date: '2026-12-14',
    time: '07:00',
  });
  assert.equal(parseQuickRepeat('remédio todo dia 8h', today).repeat, 'day');
  assert.equal(parseQuickRepeat('remédio todo dia 8h', today).time, '08:00');
  assert.equal(parseQuickRepeat('relatório dias úteis', '2026-12-12').date, '2026-12-14');
  assert.equal(parseQuickRepeat('conta todo dia 31', '2027-02-10').date, '2027-02-28');
  assert.equal(parseQuickRepeat('ligar para a mãe amanhã', today), null);
  assert.equal(parseQuickRepeat('todo dia 40', today), null);
  assert.equal(repeatLabel('month', '2027-01-05'), 'Todo mês, dia 5');
  assert.equal(repeatLabel('week', '2026-12-12'), 'Todo sábado');
  assert.equal(repeatLabel('week', '2026-12-14'), 'Toda segunda');
  assert.equal(repeatLabel('weekday', '2026-12-14'), 'Dias úteis');
  assert.equal(repeatLabel('none', '2026-12-14'), '');
  assert.equal(
    capturePreviewSentence({ kind: 'task', recognized: true, dateLabel: 'hoje', time: '08:00', repeat: 'Todo dia' }),
    'Vai virar uma tarefa que repete: ↻ Todo dia. A primeira é hoje às 08:00.',
  );
}

// Busca: datas por extenso, Diário e telas.
{
  const { searchRecords, searchDateLabel, searchDateWords } = await import('../src/js/features/search/search.js');
  assert.equal(searchDateLabel('2026-12-12', '2026-12-11'), 'Amanhã');
  assert.equal(searchDateLabel('2026-03-05', '2026-12-11'), '5 mar');
  assert.equal(searchDateLabel('2025-03-05', '2026-12-11'), '5 mar 2025');
  assert.match(searchDateWords('2026-12-11', '2026-12-11'), /11 de dezembro de 2026 · sexta-feira · 11\/12 · 11\/12\/2026 · hoje/);
  const data = {
    todayIso: '2026-12-11',
    tasks: [
      { id: 'a', title: 'Dentista', dueDate: '2026-12-12' },
      { id: 'b', title: 'Mercado', dueDate: '2026-11-02' },
    ],
    diary: [{ date: '2026-12-10', text: 'Dia bom na praia com a família.' }],
    actions: [{ id: 'settings:data', action: 'go:config?section=data', area: 'Ajustes', title: 'Privacidade e dados', aliases: ['lixeira', 'backup'] }],
  };
  assert.deepEqual(searchRecords(data, 'amanhã').map((item) => item.id), ['a']);
  assert.deepEqual(searchRecords(data, 'novembro').map((item) => item.id), ['b']);
  assert.equal(searchRecords(data, 'dentista')[0].detail, 'Amanhã · Pendente');
  assert.equal(searchRecords(data, 'praia')[0].kind, 'diary');
  assert.equal(searchRecords(data, 'lixeira')[0].action, 'go:config?section=data');
}
