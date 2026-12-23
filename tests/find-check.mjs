// Buscar: o que se escreve acha tarefa, dinheiro, lista, meta, diário e página.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleAccount } from '../src/js/app/sample-account.js';
import { addGoal } from '../src/js/features/planning/goals.js';
import { addList, addListItems } from '../src/js/features/planning/lists.js';
import { findAll, highlight, searchIdeas } from '../src/js/features/search/find.js';

const today = '2026-12-22';
const PAGES = [
  { title: 'Calendário', words: 'mes semana dia agenda', icon: 'calendar3', href: '/planejar' },
  { title: 'Tema claro ou escuro', words: 'aparencia noite cor', icon: 'moon-stars', href: '/ajustes/aparencia' },
];
function search(query, change = () => {}) {
  const { account, events } = sampleAccount(today);
  account.settings.lists = [];
  account.tasks = account.tasks.filter((task) => !task.list);
  change(account);
  const groups = findAll(account, query, { today, events, pages: PAGES });
  return Object.fromEntries(groups.map(({ title, rows }) => [title, rows.map((row) => [row.title, row.note])]));
}

test('acha sem ligar para acento nem maiúscula', () => {
  assert.deepEqual(search('RELATORIO'), { 'No seu dia': [['Enviar o relatório do mês', 'Ontem']] });
  assert.deepEqual(search('calendario'), { Páginas: [['Calendário', '']] });
  assert.deepEqual(search('noite'), { Páginas: [['Tema claro ou escuro', '']] });
});

test('uma letra só não busca, e o que não existe volta vazio', () => {
  assert.deepEqual(search('m'), {});
  assert.deepEqual(search('  '), {});
  assert.deepEqual(search('passaporte'), {});
});

test('todas as palavras precisam estar, em qualquer ordem', () => {
  assert.deepEqual(search('mês relatório'), { 'No seu dia': [['Enviar o relatório do mês', 'Ontem']] });
  assert.deepEqual(search('relatório casa'), {});
});

test('o que falta vem antes do que já foi, do mais perto para o mais longe', () => {
  const task = (id, title, dueDate, extra) => ({ id, title, dueDate, done: false, ...extra });
  const found = search('pão', (account) => {
    account.tasks.push(
      task('a', 'Comprar pão', '2027-01-10'),
      task('b', 'Pão de queijo', '2026-12-23'),
      task('c', 'Fazer pão', null),
      task('d', 'Pão feito', '2026-12-01', { done: true, doneAt: '2026-12-01T12:00:00' }),
      task('e', 'Pão velho', '2026-11-01', { done: true, doneAt: '2026-11-01T12:00:00' }),
    );
  });
  assert.deepEqual(found['No seu dia'], [
    ['Pão de queijo', 'Amanhã'],
    ['Comprar pão', '10 jan'],
    ['Fazer pão', 'Sem data'],
    ['Pão feito', 'Feito em 1 dez'],
    ['Pão velho', 'Feito em 1 nov'],
  ]);
});

test('compromisso e hábito também são do dia', () => {
  assert.deepEqual(search('consulta'), { 'No seu dia': [['Consulta', 'Hoje, 14h']] });
  assert.deepEqual(search('beber'), { 'No seu dia': [['Beber água', 'Hábito']] });
});

test('dinheiro: pelo nome e pela categoria, do mais novo para o mais velho', () => {
  assert.deepEqual(search('moradia'), {
    Dinheiro: [
      ['Aluguel', '5 jan'],
      ['Conta de luz', 'Sexta'],
      ['Internet', 'Hoje'],
    ],
  });
  assert.deepEqual(search('mercado').Dinheiro, [['Mercado', '14 dez']]);
  assert.deepEqual(
    search('mercado', (account) => (account.settings.areas.finances = false)),
    {},
  );
});

test('lista pelo nome e pelo item, e os itens dizem de qual são', () => {
  const now = new Date(2026, 11, 22);
  const found = search('mer', (account) => {
    addListItems(account, addList(account, 'Mercado').id, 'Café\nMerengue', now);
  });
  assert.deepEqual(found.Listas, [
    ['Mercado', '0 de 2'],
    ['Merengue', 'Mercado'],
  ]);
});

test('meta do ano e texto do diário, com o pedaço em volta', () => {
  const found = search('piano', (account) => {
    account.settings.prefs.annualPlans = {};
    addGoal(account, '2027', 'Aprender piano');
    account.diary.push({
      date: '2026-12-20',
      text: `${'Um dia longo. '.repeat(8)}Toquei piano com a Ana e depois jantamos.`,
    });
  });
  assert.deepEqual(found.Ano, [['Aprender piano', '2027']]);
  assert.deepEqual(found.Diário, [['Domingo', '…longo. Um dia longo. Toquei piano com a Ana e depois jantamos.']]);
});

test('o pedaço encontrado fica marcado', () => {
  assert.deepEqual(highlight('Arrumar a casa', 'casa'), ['Arrumar a ', 'casa', '']);
  assert.deepEqual(highlight('Calendário', 'dario'), ['Calen', 'dário', '']);
  assert.deepEqual(highlight('Internet', 'moradia'), ['Internet', '', '']);
  assert.deepEqual(highlight('Enviar o relatório', 'relatorio enviar'), ['', 'Enviar', ' o relatório']);
});

test('as sugestões saem da própria conta', () => {
  const { account } = sampleAccount(today);
  account.settings.lists = [];
  addList(account, 'Viagem');
  assert.deepEqual(searchIdeas(account, today), ['Viagem', 'Conta de luz', 'Beber água', 'Tema escuro']);
});
