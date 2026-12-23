// Fechar a semana. Hoje é domingo, 27 de dezembro de 2026. A semana foi de 21 a 27, e a próxima vai até 3 de janeiro.
import assert from 'node:assert/strict';
import test from 'node:test';
import { todayItems } from '../src/js/features/day/items.js';
import { isWeekClosed, weekToClose } from '../src/js/features/day/reviews.js';
import { toggleItem } from '../src/js/features/day/resolve.js';
import {
  closeWeek,
  leftovers,
  leftoverOptions,
  placeLeftovers,
  weekChoices,
  weekRecap,
} from '../src/js/features/planning/close-week.js';

const today = '2026-12-27';
const now = new Date(2026, 11, 27, 18);
const context = { today, now };
const task = (id, dueDate, more = {}) => ({
  id,
  title: id,
  dueDate,
  done: false,
  priority: 'normal',
  createdAt: 1,
  ...more,
});
const account = (tasks = [], more = {}) => ({
  tasks,
  habits: [],
  water: [],
  finance: { accounts: [{ id: 'conta', type: 'checking' }], tx: [], recurring: [] },
  settings: { areas: { finances: true, habits: true }, prefs: {}, lists: [] },
  ...more,
});
const find = (value, id) => value.tasks.find((item) => item.id === id);

test('de quinta a domingo fecha a semana atual; de segunda a quarta, a que passou', () => {
  assert.deepEqual(weekToClose(today), { first: '2026-12-21', last: '2026-12-27', next: '2026-12-28' });
  assert.equal(weekToClose('2026-12-24').first, '2026-12-21');
  assert.deepEqual(weekToClose('2026-12-30'), { first: '2026-12-21', last: '2026-12-27', next: '2026-12-28' });
});

test('aparece no domingo de quem usou o aurora na semana, até fechar ou marcar', () => {
  const used = account([task('sexta', '2026-12-25', { done: true, doneAt: '2026-12-25T12:00:00' })]);
  const titles = (value, day) => todayItems(value, { today: day }).map(({ title, done }) => [title, done]);
  assert.deepEqual(titles(used, today), [['Fechar a semana', false]]);
  assert.deepEqual(titles(used, '2026-12-26'), []);
  assert.deepEqual(titles(account(), today), [], 'conta que começou hoje não tem o que fechar');
  toggleItem(used, todayItems(used, { today })[0], context);
  assert.equal(isWeekClosed(used, today), true);
  assert.deepEqual(titles(used, today), [['Fechar a semana', true]]);
  toggleItem(used, todayItems(used, { today })[0], context);
  assert.equal(isWeekClosed(used, today), false);
});

test('como foi: o que foi resolvido, os dias inteiros, os hábitos e o dinheiro', () => {
  const days = { days: [0, 1, 2, 3, 4, 5, 6], status: 'active', createdAt: new Date(2026, 10, 1).getTime() };
  const paid = (date, cents) => ({
    id: date,
    type: 'out',
    accountId: 'conta',
    cents,
    date,
    paid: true,
    settledDate: date,
  });
  const value = account(
    [
      task('a', '2026-12-21', { done: true }),
      task('b', '2026-12-22', { done: true }),
      task('c', '2026-12-23'),
      task('d', '2026-12-26', { done: true }),
    ],
    {
      habits: [
        {
          ...days,
          id: 'ler',
          name: 'Ler',
          completions: ['21', '22', '23', '24', '25', '26', '27'].map((d) => `2026-12-${d}`),
        },
        { ...days, id: 'dormir', name: 'Dormir cedo', completions: ['2026-12-21', '2026-12-22', '2026-12-26'] },
      ],
    },
  );
  value.finance.tx = [
    paid('2026-12-22', 30000),
    paid('2026-12-15', 50000),
    { ...paid('2026-12-23', 9900), paid: false },
  ];
  const recap = weekRecap(value, context);
  // 4 tarefas, 2 hábitos em 7 dias e uma conta que estava marcada e não foi paga.
  assert.deepEqual([recap.done, recap.total], [13, 19]);
  assert.deepEqual(
    recap.days.map((share) => share === 1),
    [true, true, false, false, false, true, false],
  );
  assert.equal(recap.wholeDays, 'Segunda, terça e sábado ficaram inteiros');
  assert.deepEqual(recap.habits, [
    { name: 'Ler', done: 7, total: 7 },
    { name: 'Dormir cedo', done: 3, total: 7 },
  ]);
  assert.deepEqual(recap.spent, { cents: 30000, note: 'Menos que na semana anterior' });
});

test('sem dia inteiro, sem hábito e sem gasto, não inventa frase', () => {
  const recap = weekRecap(account([task('a', '2026-12-23')]), context);
  assert.deepEqual([recap.wholeDays, recap.habits, recap.spent], ['', [], null]);
  const one = weekRecap(account([task('a', '2026-12-23', { done: true })]), context);
  assert.equal(one.wholeDays, 'Quarta ficou inteira');
});

test('sobrou: o atrasado do mais antigo ao mais novo e depois o que está sem data', () => {
  const value = account([
    task('sem data', null),
    task('sábado', '2026-12-26'),
    task('antiga', '2026-11-20'),
    task('hoje', today),
    task('feita', '2026-12-20', { done: true }),
    task('item', null, { list: 'Mercado' }),
    task('agenda', '2026-12-20', { groupId: 'google-calendar:1' }),
  ]);
  assert.deepEqual(
    leftovers(value, today).map(({ id }) => id),
    ['antiga', 'sábado', 'sem data'],
  );
});

test('esta semana é o dia útil mais vazio, um para cada', () => {
  const value = account([
    task('a', '2026-12-25'),
    task('b', '2026-12-26'),
    task('c', null),
    task('segunda', '2026-12-28'),
    task('terça', '2026-12-29'),
  ]);
  const places = placeLeftovers(value, context, {});
  assert.deepEqual(places, { a: '2026-12-30', b: '2026-12-31', c: '' }, 'o que estava sem data continua sem');
  assert.deepEqual(placeLeftovers(value, context, { a: 'undated', b: 'drop', c: 'week' }), {
    a: '',
    b: 'drop',
    c: '2026-12-30',
  });
});

test('feriado não recebe o que sobrou', () => {
  const late = ['a', 'b', 'c', 'd', 'e'].map((id, index) => task(id, `2026-12-2${index + 1}`));
  // 1º de janeiro cai na sexta: a quinta coisa volta para a segunda.
  assert.deepEqual(placeLeftovers(account(late), context, {}), {
    a: '2026-12-28',
    b: '2026-12-29',
    c: '2026-12-30',
    d: '2026-12-31',
    e: '2026-12-28',
  });
});

test('o que repete não é apagado nem perde a repetição: só pula esta vez', () => {
  const weekly = task('casa', '2026-12-26', { repeat: 'week' });
  assert.deepEqual(
    leftoverOptions(weekly).map(({ value }) => value),
    ['week', 'skip'],
  );
  assert.deepEqual(
    leftoverOptions(task('x', null)).map(({ title }) => title),
    ['Esta semana', 'Sem data', 'Apagar'],
  );
  const value = account([weekly]);
  closeWeek(value, { choices: { casa: 'skip' }, top: [], added: [] }, context);
  assert.deepEqual([find(value, 'casa').dueDate, find(value, 'casa').repeat], ['2027-01-02', 'week']);
});

test('para escolher o que importa vem a próxima semana, já com o que sobrou', () => {
  const value = account([
    task('longe', '2027-01-20'),
    task('quinta', '2026-12-31'),
    task('sobrou', '2026-12-26'),
    task('sem data', null),
    task('solta', null),
  ]);
  const choices = { 'sem data': 'drop' };
  assert.deepEqual(
    weekChoices(value, context, choices).map(({ title, day }) => [title, day]),
    [
      ['sobrou', '2026-12-28'],
      ['quinta', '2026-12-31'],
      ['solta', ''],
    ],
  );
});

test('fechar aplica as escolhas, marca o que importa e cria o que foi escrito', () => {
  const value = account([
    task('a', '2026-12-26', { time: '18:00' }),
    task('b', '2026-12-26'),
    task('c', null),
    task('quinta', '2026-12-31'),
  ]);
  const added = [
    { id: 'nova', kind: 'task', title: 'Ligar para o contador', day: '2026-12-28', time: '', moment: '', cents: 0 },
  ];
  closeWeek(value, { choices: { b: 'drop', c: 'week' }, top: ['quinta', 'nova', 'a'], added }, context);
  assert.deepEqual([find(value, 'a').dueDate, 'time' in find(value, 'a')], ['2026-12-28', false]);
  assert.equal(find(value, 'b'), undefined);
  assert.equal(value.settings.prefs.trash[0].label, 'Tarefa: b');
  assert.equal(find(value, 'c').dueDate, '2026-12-29');
  assert.deepEqual(
    value.tasks.filter(({ priority }) => priority === 'high').map(({ title }) => title),
    ['a', 'quinta', 'Ligar para o contador'],
  );
  assert.equal(value.tasks.at(-1).dueDate, '2026-12-28');
  assert.equal(isWeekClosed(value, today), true);
});

test('o que importa e não tinha dia entra no começo da semana', () => {
  const value = account([task('solta', null)]);
  closeWeek(value, { choices: {}, top: ['solta'], added: [] }, context);
  assert.equal(find(value, 'solta').dueDate, '2026-12-28');
});
