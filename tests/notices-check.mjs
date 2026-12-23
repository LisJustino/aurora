// O aviso de cada tarefa e a hora em que ele sai. Hoje é terça, 22 de dezembro, 8h.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isNotice,
  isOwnNotice,
  noticeAt,
  noticeFits,
  noticeLabel,
  noticeOf,
  noticeOptions,
} from '../src/js/features/reminders/notices.js';
import { buildReminderPlan, REMINDER_DEFAULTS } from '../src/js/features/reminders/plan.js';

const now = new Date(2026, 11, 22, 8);
const settings = (extra) => ({ ...REMINDER_DEFAULTS, on: true, hide: false, ...extra });
const task = (extra) => ({ id: 'a', title: 'Dentista', dueDate: '2026-12-26', done: false, ...extra });
const when = (date) =>
  `${date.getDate()}/${date.getMonth() + 1} ${date.getHours()}h${String(date.getMinutes()).padStart(2, '0')}`;
const plan = (tasks, extra) =>
  buildReminderPlan({ settings: settings(extra), now, tasks }).map(
    ({ title, body, fire_at: at }) => `${when(new Date(at))} ${title} | ${body}`,
  );

test('o que dá para escolher depende de haver hora', () => {
  const titles = (value, current = 'none') => noticeOptions(value, current).map(({ title }) => title);
  assert.deepEqual(titles(task({ time: '14:00' })), [
    'Sem aviso',
    'Na hora',
    '10 min antes',
    '1 hora antes',
    'Um dia antes',
  ]);
  assert.deepEqual(titles(task()), ['Sem aviso', 'No dia, às 9h', 'Um dia antes', 'Três dias antes']);
  assert.ok(titles(task({ time: '14:00' }), '30').includes('30 min antes'), 'a meia hora escolhida em Ajustes aparece');
  assert.deepEqual(
    [noticeFits(task(), '10'), noticeFits(task(), '1d'), noticeFits(task(), 'none')],
    [false, true, true],
  );
  assert.deepEqual([isNotice('none'), isNotice('3d'), isNotice('15'), isNotice(10)], [true, true, false, false]);
});

test('sem escolha própria, vale o combinado em Ajustes', () => {
  const timed = task({ time: '14:00' });
  assert.equal(noticeOf(timed, settings()), '10');
  assert.equal(noticeOf(timed, settings({ tasksBefore: 60 })), '60');
  assert.equal(noticeOf(timed, settings({ tasks: false })), 'none');
  assert.equal(noticeOf(task(), settings()), 'none');
  assert.equal(noticeOf({ ...timed, notice: '1d' }, settings({ on: false })), 'none', 'desligado, nada avisa');
  assert.equal(noticeOf({ ...timed, notice: 'none' }, settings()), 'none', 'sem aviso também é escolha');
  assert.equal(noticeOf(task({ notice: '10' }), settings()), 'none', 'sobrou da hora que saiu');
  assert.deepEqual(
    [isOwnNotice(timed, settings()), isOwnNotice({ ...timed, notice: '10' }, settings())],
    [false, true],
  );
  assert.equal(noticeLabel(task(), '0d'), 'No dia, às 9h');
});

test('a hora em que cada um sai', () => {
  const timed = task({ time: '14:05' });
  assert.deepEqual(
    ['0', '10', '60', '1d'].map((notice) => when(noticeAt(timed, notice))),
    ['26/12 14h05', '26/12 13h55', '26/12 13h05', '25/12 14h05'],
  );
  assert.deepEqual(
    ['0d', '1d', '3d'].map((notice) => when(noticeAt(task(), notice))),
    ['26/12 9h00', '25/12 9h00', '23/12 9h00'],
  );
});

test('o texto diz o quê e quando, e escondido não diz o quê', () => {
  const tasks = [
    task({ notice: '3d' }),
    task({ id: 'b', time: '14:00', notice: '1d' }),
    task({ id: 'c', notice: '0d' }),
  ];
  assert.deepEqual(plan(tasks, { tasks: false }), [
    '23/12 9h00 Dentista | Daqui a três dias',
    '25/12 14h00 Dentista às 14h | Amanhã',
    '26/12 9h00 Dentista | Para hoje',
  ]);
  assert.deepEqual(plan(tasks, { hide: true }), [
    '23/12 9h00 Você tem uma tarefa em três dias | Toque para ver o seu dia.',
    '25/12 14h00 Você tem uma tarefa amanhã às 14h | Toque para ver o seu dia.',
    '26/12 9h00 Você tem uma tarefa hoje | Toque para ver o seu dia.',
  ]);
});

test('pedido na tarefa, o aviso vale à noite e passa na frente dos outros', () => {
  const night = task({ time: '23:00' });
  assert.deepEqual(plan([night]), []);
  assert.deepEqual(plan([{ ...night, notice: '0' }]), ['26/12 23h00 Dentista às 23h | Agora']);
  const usual = ['10:00', '11:00', '12:00'].map((time, index) => task({ id: `u${index}`, title: `U${index}`, time }));
  const asked = task({ id: 'z', title: 'Pedido', time: '18:00', notice: '60' });
  assert.deepEqual(
    plan([...usual, asked]).map((line) => line.split(' ')[2]),
    ['U0', 'U1', 'Pedido'],
  );
});

test('trocar o aviso depois de um já ter saído ainda avisa', () => {
  const keyOf = (extra) =>
    buildReminderPlan({ settings: settings(), now, tasks: [task({ time: '14:00', ...extra })] })[0].key;
  assert.equal(keyOf(), 'tasks:a:2026-12-26:14:00');
  assert.notEqual(keyOf({ notice: '1d' }), keyOf({ notice: '10' }));
});
