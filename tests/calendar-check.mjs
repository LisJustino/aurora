// O mês do Calendário. A conta de exemplo começa em 12 de novembro; hoje é terça, 22 de dezembro.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleAccount } from '../src/js/app/sample-account.js';
import { pastItems, undatedTasks } from '../src/js/features/day/items.js';
import { calendarLimits, canMoveFrom, dayNote, markedItems, monthDays } from '../src/js/features/planning/calendar.js';

const today = '2026-12-22';
const sample = () => sampleAccount(today);
const titles = (items) => items.map(({ title }) => title);
const share = (value) => (value === null ? null : Number(value.toFixed(2)));

test('dia que passou mostra quanto foi resolvido, e o que não tinha nada fica sem sol', () => {
  const { account, events } = sample();
  const days = monthDays(account, '2026-12', { today, events });
  // Dia 21: relatório por fazer; água, sono e leitura feitos. Dia 20: água e leitura, sem o sono.
  assert.deepEqual([share(days.get('2026-12-21').share), share(days.get('2026-12-20').share)], [0.75, 0.67]);
  assert.equal(days.size, 31);
  assert.equal(monthDays(account, '2026-10', { today }).get('2026-10-10').share, null);
});

test('hoje conta pela metade o que está pela metade', () => {
  const { account, events } = sample();
  // 9 coisas: 2 feitas, a casa com 1 de 3 passos e a água com 1.250 de 2.000 ml.
  const expected = (2 + 1 / 3 + 5 / 8) / 9;
  assert.equal(share(monthDays(account, '2026-12', { today, events }).get(today).share), share(expected));
});

test('dia que vem só ganha sol com algo marcado', () => {
  const { account, events } = sample();
  const days = monthDays(account, '2026-12', { today, events });
  const marked = [...days].filter(([day, { share: value }]) => day > today && value === 0);
  // 23: presente e reunião; 25: luz; 29: a casa, que repete toda terça.
  assert.deepEqual(
    marked.map(([day, { count }]) => [Number(day.slice(8)), count]),
    [
      [23, 2],
      [25, 1],
      [29, 1],
    ],
  );
  assert.deepEqual(titles(markedItems(account, '2026-12-23', { today, events })), [
    'Reunião do time',
    'Comprar o presente',
  ]);
});

test('a repetição aparece nas próximas semanas e meses, mas a de todo dia não enche o calendário', () => {
  const { account } = sample();
  const task = (id, extra) => account.tasks.push({ id, title: id, done: false, dueDate: today, ...extra });
  task('remédio', { repeat: 'day' });
  task('trabalho', { repeat: 'weekday' });
  task('aluguel da sala', { dueDate: '2027-01-31', repeat: 'month' });
  assert.deepEqual(titles(markedItems(account, '2027-01-05', { today })), ['Arrumar a casa', 'Aluguel']);
  assert.deepEqual(titles(markedItems(account, '2027-02-28', { today })), ['aluguel da sala']);
  assert.deepEqual(titles(markedItems(account, '2027-01-06', { today })), []);
  // Feita não repete: a próxima já existe.
  account.tasks.find(({ id }) => id === 'casa').done = true;
  assert.deepEqual(titles(markedItems(account, '2027-01-05', { today })), ['Aluguel']);
});

test('conta fixa aparece também nos meses que ainda não foram lançados', () => {
  const { account } = sample();
  const fixed = { type: 'out', accountId: 'conta', desc: 'Academia', cents: 9900, day: 31, startYM: '2026-10' };
  account.finance.recurring.push({ ...fixed, id: 'academia', lastYM: '2027-03' });
  account.finance.recurring.push({ ...fixed, id: 'curso', desc: 'Curso', lastYM: '2027-03', endYM: '2027-05' });
  const names = (day) => titles(markedItems(account, day, { today })).filter((title) => title !== 'Arrumar a casa');
  assert.deepEqual(names('2027-04-30'), ['Academia', 'Curso']);
  assert.deepEqual(names('2027-06-30'), ['Academia']);
  assert.deepEqual(names('2027-03-31'), [], 'até março, quem manda são os lançamentos que já existem');
  account.settings.areas.finances = false;
  assert.deepEqual(names('2027-04-30'), []);
});

test('o que havia num dia que passou, feito ou não', () => {
  const { account, events } = sample();
  events.push({ title: 'Almoço', day: '2026-12-21', time: '12:00', end: '13:00', id: 'almoco' });
  const items = pastItems(account, '2026-12-21', events).map(({ title, done }) => [title, done]);
  assert.deepEqual(items, [
    ['Ler 10 páginas', true],
    ['Almoço', false],
    ['Enviar o relatório do mês', false],
    ['Beber água', true],
    ['Dormir antes das 23h', true],
  ]);
});

test('o que está sem data espera na ordem em que foi escrito; feito e de lista não aparecem', () => {
  const { account } = sample();
  const task = (id, extra) => account.tasks.push({ id, title: id, done: false, dueDate: null, ...extra });
  task('depois', { createdAt: Date.now() });
  task('feita', { done: true });
  task('café', { list: 'Mercado' });
  assert.deepEqual(titles(undatedTasks(account, today)), ['Trocar a lâmpada', 'depois']);
});

test('o feriado vem com o nome, com ou sem algo marcado no dia', () => {
  const { account } = sample();
  const holidays = (month) =>
    [...monthDays(account, month, { today })]
      .filter(([, { holiday }]) => holiday)
      .map(([day, { share, count, holiday }]) => [day, { share, count, holiday }]);
  assert.deepEqual(holidays('2026-12'), [['2026-12-25', { share: 0, count: 1, holiday: 'Natal' }]]);
  assert.deepEqual(holidays('2027-01'), [['2027-01-01', { share: null, count: 0, holiday: 'Ano-Novo' }]]);
  assert.deepEqual(
    holidays('2027-02').map(([day, { holiday }]) => [day, holiday]),
    [
      ['2027-02-08', 'Carnaval'],
      ['2027-02-09', 'Carnaval'],
    ],
  );
  assert.deepEqual(holidays('2027-03'), [['2027-03-26', { share: null, count: 0, holiday: 'Sexta-feira Santa' }]]);
  const optional = (day) => monthDays(account, day.slice(0, 7), { today }).get(day).isOptional;
  assert.deepEqual([optional('2027-02-08'), optional('2027-03-26'), optional('2027-03-27')], [true, false, false]);
});

test('vai do primeiro mês com registro até um ano à frente', () => {
  const { account } = sample();
  assert.deepEqual(calendarLimits(account, today), { first: '2026-11', last: '2027-12' });
  account.finance.tx.push({ id: 'velho', type: 'out', accountId: 'conta', cents: 1, date: '2025-03-10', paid: true });
  assert.equal(calendarLimits(account, today).first, '2025-03');
});

test('o que o leitor de tela ouve de cada dia', () => {
  assert.equal(dayNote({ day: '2026-12-21', today, share: 1 }), 'dia resolvido');
  assert.equal(dayNote({ day: '2026-12-21', today, share: 0.75 }), 'quase tudo resolvido');
  assert.equal(dayNote({ day: '2026-12-21', today, share: 0.5 }), 'metade resolvida');
  assert.equal(dayNote({ day: '2026-12-21', today, share: 0.1 }), 'um pouco resolvido');
  assert.equal(dayNote({ day: '2026-12-21', today, share: 0 }), 'nada resolvido');
  assert.equal(dayNote({ day: '2026-12-21', today, share: null }), '');
  assert.equal(dayNote({ day: '2026-12-23', today, share: 0, count: 2 }), '2 coisas marcadas');
  assert.equal(dayNote({ day: '2026-12-23', today, share: 0, count: 1 }), '1 coisa marcada');
});

test('o mês traz o que tem data em cada dia, sem os hábitos, e o que atrasou fica onde estava', () => {
  const { account, events } = sample();
  const days = monthDays(account, '2026-12', { today, events });
  const names = (day) => titles(days.get(`2026-12-${day}`).items);
  assert.deepEqual(names('21'), ['Enviar o relatório do mês']);
  assert.deepEqual(names('20'), []);
  assert.ok(!names('22').includes('Enviar o relatório do mês') && !names('22').includes('Beber água'));
  assert.ok(names('22').includes('Arrumar a casa'));
  assert.deepEqual(names('29'), ['Arrumar a casa']);
  for (const [day, { count, items }] of days) if (day > today) assert.equal(items.length, count);
});

test('só muda de dia a tarefa por fazer, e a que repete, a partir da vez de agora', () => {
  const { account } = sample();
  const can = (key, day) => canMoveFrom(account, key, { day, today });
  assert.deepEqual([can('task:presente', '2026-12-23'), can('task:lampada', today)], [true, true]);
  assert.deepEqual([can('task:relatorio', '2026-12-21'), can('task:relatorio', today)], [true, true]);
  assert.deepEqual([can('task:casa', today), can('task:casa', '2026-12-29')], [true, false]);
  assert.deepEqual(
    [can('task:time-feita', today), can('bill:luz', '2026-12-25'), can('task:nada', today)],
    [false, false, false],
  );
});
