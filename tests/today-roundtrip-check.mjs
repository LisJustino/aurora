// Hoje em cima do banco: ler, marcar, gravar e abrir de novo tem que dar no mesmo lugar.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleAccount } from '../src/js/app/sample-account.js';
import { RelationalAccountStore } from '../src/js/data/relational-account-store.js';
import { daySummary, todayItems } from '../src/js/features/day/items.js';
import { addAmount, postponeItem, toggleItem } from '../src/js/features/day/resolve.js';
import { addDayEntry, readDayEntry } from '../src/js/features/day/write.js';
import { setEntryImportant } from '../src/js/features/finance/edit-entry.js';
import { setHabitChallenge, setHabitNote, toggleHabitNotice } from '../src/js/features/habits/edit-habit.js';
import { singleFocusId } from '../src/js/features/planning/day-focus.js';
import {
  addStep,
  removeStep,
  renameTask,
  setDay,
  setMoment,
  setNotice,
  setDuration,
  setNotes,
  setPriority,
  setRepeatRule,
  toggleTag,
} from '../src/js/features/planning/edit-task.js';
import { fakeDatabase } from './support/fake-database.mjs';

const today = '2026-12-22';
const context = { today, now: new Date(2026, 11, 22, 15, 30) };
const userId = '11111111-1111-4111-8111-111111111111';

async function openAccount() {
  const database = fakeDatabase({ userId });
  const { account, events } = sampleAccount(today);
  const reopen = async () => {
    const store = new RelationalAccountStore(database, userId);
    return { store, account: await store.load() };
  };
  await (await reopen()).store.save(account);
  return { ...database, events, sample: account, reopen };
}

const items = (account, events) => todayItems(account, { today, events });
const titled = (list, title) => list.find((item) => item.title === title);

test('abrir do banco mostra o mesmo dia', async () => {
  const { sample, events, reopen } = await openAccount();
  const { account } = await reopen();
  const view = (list) =>
    list.map(({ title, kind, done, late, cents, hour, amount }) => ({
      title,
      kind,
      done,
      late,
      cents,
      hour,
      amount,
    }));
  assert.deepEqual(view(items(account, events)), view(items(sample, events)));
  assert.deepEqual(daySummary(items(account, events)), {
    total: 9,
    done: 2,
    left: 7,
  });
});

test('gravar sem mudar nada não grava linha nenhuma', async () => {
  const { reopen, saved } = await openAccount();
  const { store, account } = await reopen();
  await store.save(structuredClone(account), account);
  assert.deepEqual(saved(), []);
});

test('o que foi resolvido continua resolvido depois de reabrir', async () => {
  const { events, reopen, saved } = await openAccount();
  const { store, account } = await reopen();
  const next = structuredClone(account);
  const act = (title, change) => change(next, titled(items(next, events), title), context);
  act('Internet', toggleItem);
  await store.save(next, account);
  assert.deepEqual(saved(), ['finance_transactions']);

  const before = structuredClone(next);
  act('Freela do site', toggleItem);
  act('Arrumar a casa', toggleItem);
  act('Consulta', toggleItem);
  act('Enviar o relatório do mês', postponeItem);
  act('Beber água', (state, item) => addAmount(state, item, 750, context));
  addDayEntry(next, readDayEntry('dentista às 17h', { today }), context.now);
  await store.save(next, before);

  const list = items((await reopen()).account, events);
  for (const title of ['Internet', 'Freela do site', 'Arrumar a casa', 'Consulta', 'Beber água'])
    assert.equal(titled(list, title).done, true, title);
  assert.equal(titled(list, 'Enviar o relatório do mês'), undefined);
  assert.equal(titled(list, 'Dentista').hour, 17);
  assert.deepEqual(daySummary(list), { total: 9, done: 7, left: 2 });
});

test('o que a folha de um item muda volta igual depois de reabrir', async () => {
  const { reopen } = await openAccount();
  const { store, account } = await reopen();
  const next = structuredClone(account);
  const task = next.tasks.find(({ title }) => title === 'Arrumar a casa');
  renameTask(task, 'Arrumar a sala');
  setMoment(next, task, 'noite', context);
  setDay(next, task, '2026-12-24', context);
  setPriority(next, task, 2, context);
  setNotice(task, '1d');
  addStep(task, 'Regar as plantas');
  removeStep(task, task.subtasks[0].id);
  await store.save(next, account);
  const plain = (value) => JSON.parse(JSON.stringify(value));
  const again = (await reopen()).account;
  assert.deepEqual(plain(again.tasks.find(({ id }) => id === task.id)), plain(task));
  assert.equal(singleFocusId(again.settings.prefs.dayFocus, '2026-12-24'), task.id);
  assert.deepEqual([task.moment, task.notice, task.subtasks.length], ['noite', '1d', 3]);
});

test('anotação, etiqueta, duração, repetição montada, desafio e conta importante voltam do banco', async () => {
  const { reopen } = await openAccount();
  const { store, account } = await reopen();
  const next = structuredClone(account);
  const task = next.tasks.find(({ title }) => title === 'Enviar o relatório do mês');
  setNotes(task, 'Mandar em PDF');
  toggleTag(next, task, 'Trabalho');
  setDuration(task, 45);
  setRepeatRule(next, task, { kind: 'weeks', every: 2, days: [1, 3] }, context);
  const [habit] = next.habits;
  toggleHabitNotice(habit, '08:00');
  toggleHabitNotice(habit, '20:00');
  setHabitNote(habit, today, 'Foi bom');
  setHabitChallenge(habit, 21, today);
  const bill = next.finance.tx.find(({ desc }) => desc === 'Internet');
  setEntryImportant(next, bill, true);
  await store.save(next, account);

  const { store: second, account: again } = await reopen();
  const same = (list) => list.find(({ id }) => id === task.id);
  const { notes, tags, duration, repeatRule } = same(again.tasks);
  assert.deepEqual([notes, tags, duration], ['Mandar em PDF', ['Trabalho'], 45]);
  assert.deepEqual(repeatRule, { kind: 'weeks', every: 2, days: [1, 3] });
  const saved = again.habits.find(({ id }) => id === habit.id);
  assert.deepEqual(
    saved.reminders.map(({ time }) => time),
    ['08:00', '20:00'],
  );
  assert.deepEqual([saved.notes, saved.challenge], [habit.notes, habit.challenge]);
  assert.equal(titled(items(again, []), 'Internet').priority, 1);

  // A etiqueta tirada e posta de novo é a mesma linha do banco, que não aceita nome repetido.
  const without = structuredClone(again);
  toggleTag(without, same(without.tasks), 'Trabalho');
  await second.save(without, again);
  const { store: third, account: bare } = await reopen();
  assert.equal(same(bare.tasks).tags, undefined);
  const back = structuredClone(bare);
  toggleTag(back, same(back.tasks), 'Trabalho');
  await third.save(back, bare);
  assert.deepEqual(same((await reopen()).account.tasks).tags, ['Trabalho']);
});

test('conta recém-criada abre um dia livre e guarda a primeira coisa escrita', async () => {
  const database = fakeDatabase({ userId, name: 'Marina' });
  const open = async () => {
    const store = new RelationalAccountStore(database, userId);
    return { store, account: await store.load() };
  };
  const { store, account } = await open();
  assert.deepEqual(items(account, []), []);
  const next = structuredClone(account);
  addDayEntry(next, readDayEntry('dentista às 17h', { today, finances: false }), context.now);
  await store.save(next, account);
  const reopened = (await open()).account;
  assert.deepEqual(
    items(reopened, []).map(({ title, hour }) => [title, hour]),
    [['Dentista', 17]],
  );
  assert.equal(reopened.settings.profile.name, 'Marina');
});
