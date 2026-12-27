// O que a folha de um item muda. 22 de dezembro de 2026 é uma terça.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleAccount } from '../src/js/app/sample-account.js';
import { todayItems } from '../src/js/features/day/items.js';
import { postponeItem, toggleItem } from '../src/js/features/day/resolve.js';
import {
  addStep,
  dayOptions,
  removeStep,
  removeTask,
  renameTask,
  repeatOptions,
  setDay,
  setMoment,
  setNotice,
  setPriority,
  setRepeat,
  setTime,
} from '../src/js/features/planning/edit-task.js';
import {
  ruleOf,
  setDuration,
  setNotes,
  setRepeatRule,
  tagsOf,
  toggleTag,
} from '../src/js/features/planning/edit-task.js';
import { repeatText } from '../src/js/features/planning/recurrence.js';

const today = '2026-12-22';
const now = new Date(2026, 11, 22, 15, 30);
const context = { today, now };

function open(extra = {}) {
  const { account } = sampleAccount(today);
  const task = { id: 'aula', title: 'Aula', done: false, dueDate: today, priority: 'normal', createdAt: 0, ...extra };
  account.tasks.push(task);
  return { account, task, item: () => todayItems(account, { today }).find(({ id }) => id === 'aula') };
}
/** Os dias em que a tarefa cai, resolvendo uma de cada vez no próprio dia. */
function nextDays(account, id, count) {
  const days = [];
  let task = account.tasks.find((candidate) => candidate.id === id);
  for (let step = 0; step < count; step++) {
    const day = task.dueDate;
    const item = todayItems(account, { today: day }).find((candidate) => candidate.id === task.id);
    toggleItem(account, item, { today: day, now });
    task = account.tasks.at(-1);
    days.push(task.dueDate);
  }
  return days;
}

test('os dias oferecidos são hoje, amanhã, o próximo sábado, a próxima segunda e sem data', () => {
  const days = (day) => dayOptions(day).map((option) => option.day);
  assert.deepEqual(days(today), [today, '2026-12-23', '2026-12-26', '2026-12-28', '']);
  // No sábado, "sábado" é o da outra semana.
  assert.deepEqual(days('2026-12-26'), ['2026-12-26', '2026-12-27', '2027-01-02', '2026-12-28', '']);
  // Na sexta, amanhã já é sábado: não aparece duas vezes.
  assert.deepEqual(days('2026-12-25'), ['2026-12-25', '2026-12-26', '2026-12-28', '']);
});

test('nome vazio não apaga o que havia, e linha nova vira espaço', () => {
  const { task } = open();
  renameTask(task, '  Aula de\npiano ');
  assert.equal(task.title, 'Aula de piano');
  renameTask(task, '   ');
  assert.equal(task.title, 'Aula de piano');
});

test('tirar a data tira também a hora, a repetição e o aviso, que dependem dela', () => {
  const { account, task } = open({ time: '18:00', repeat: 'week', notice: '10' });
  setDay(account, task, '', context);
  assert.deepEqual([task.dueDate, task.time, task.repeat, task.notice], [null, undefined, undefined, undefined]);
});

test('hora e momento: um tira o outro, e sem data os dois põem para hoje', () => {
  const { account, task, item } = open({ dueDate: null });
  setMoment(account, task, 'noite', context);
  assert.deepEqual([task.dueDate, item().moment, item().hour], [today, 'noite', null]);
  setTime(account, task, '18:30', context);
  assert.deepEqual([task.moment, item().hour], [undefined, 18.5]);
  setMoment(account, task, '', context);
  assert.deepEqual([item().moment, item().hour], ['', null]);
});

test('só uma principal por dia: a anterior continua importante', () => {
  const { account, task, item } = open();
  const casa = account.tasks.find(({ id }) => id === 'casa');
  setPriority(account, casa, 2, context);
  setPriority(account, task, 2, context);
  assert.equal(item().priority, 2);
  assert.equal(todayItems(account, { today }).find(({ id }) => id === 'casa').priority, 1);
  setPriority(account, task, 1, context);
  assert.equal(item().priority, 1);
  setPriority(account, task, 0, context);
  assert.equal(item().priority, 0);
});

test('a atrasada que vira principal é a de hoje, e a de amanhã é a de amanhã', () => {
  const { account, task, item } = open({ dueDate: '2026-12-20' });
  setPriority(account, task, 2, context);
  assert.equal(item().priority, 2);
  setDay(account, task, '2026-12-23', context);
  const tomorrow = todayItems(account, { today: '2026-12-23' }).find(({ id }) => id === 'aula');
  assert.equal(tomorrow.priority, 2, 'a marca vai junto quando o dia de destino não tem principal');
  assert.equal(account.settings.prefs.dayFocus[today], undefined);
});

test('mudar para um dia que já tem principal deixa a tarefa como importante', () => {
  const { account, task } = open();
  const presente = account.tasks.find(({ id }) => id === 'presente');
  setPriority(account, presente, 2, context);
  setPriority(account, task, 2, context);
  setDay(account, task, '2026-12-23', context);
  const priorities = Object.fromEntries(todayItems(account, { today: '2026-12-23' }).map((i) => [i.id, i.priority]));
  assert.deepEqual([priorities.presente, priorities.aula], [2, 1]);
});

test('as repetições oferecidas seguem o dia da tarefa', () => {
  const titles = (task) => repeatOptions(task).map(({ title }) => title);
  assert.deepEqual(titles({ dueDate: today }), ['Não', 'Todo dia', 'Dias úteis', 'Toda terça', 'Todo mês, dia 22']);
  assert.equal(titles({ dueDate: '2026-12-26' })[3], 'Todo sábado');
  // Uma repetição que não está entre elas aparece no fim, escolhida.
  const task = { dueDate: today, repeat: 'week', repeatRule: { kind: 'weeks', every: 2, days: [2, 4] } };
  assert.deepEqual(repeatOptions(task).at(-1), {
    value: 'current',
    title: 'A cada 2 semanas, ter e qui',
    selected: true,
  });
});

test('repetir sem data começa hoje; dias úteis num sábado começa na segunda', () => {
  const { account, task } = open({ dueDate: null });
  setRepeat(account, task, 'day', context);
  assert.deepEqual([task.dueDate, task.repeat], [today, 'day']);
  setDay(account, task, '2026-12-26', context);
  setRepeat(account, task, 'weekday', context);
  assert.equal(task.dueDate, '2026-12-28');
  setRepeat(account, task, 'none', context);
  assert.deepEqual([task.repeat, task.repeatRule], [undefined, undefined]);
});

test('mudar o dia de uma vez não muda a repetição', () => {
  const { account, task } = open({ dueDate: '2026-12-21', repeat: 'week' });
  assert.equal(repeatText(task), 'Toda segunda');
  setDay(account, task, today, context);
  assert.equal(repeatText(task), 'Toda segunda');
  assert.deepEqual(nextDays(account, 'aula', 2), ['2026-12-28', '2027-01-04']);
});

test('adiar pelo botão também mantém a repetição, por semana e por mês', () => {
  const weekly = open({ repeat: 'week' });
  postponeItem(weekly.account, weekly.item(), context);
  assert.deepEqual([weekly.task.dueDate, repeatText(weekly.task)], ['2026-12-23', 'Toda terça']);
  assert.deepEqual(nextDays(weekly.account, 'aula', 1), ['2026-12-29']);
  const monthly = open({ repeat: 'month' });
  postponeItem(monthly.account, monthly.item(), context);
  assert.equal(repeatText(monthly.task), 'Todo mês, dia 22');
  assert.deepEqual(nextDays(monthly.account, 'aula', 2), ['2027-01-22', '2027-02-22']);
});

test('voltar para o dia de sempre não deixa regra sobrando', () => {
  const { account, task } = open({ repeat: 'week' });
  setDay(account, task, '2026-12-24', context);
  assert.deepEqual(task.repeatRule, { kind: 'weeks', every: 1, days: [2] });
  setDay(account, task, '2026-12-29', context);
  assert.deepEqual([task.repeat, task.repeatRule], ['week', undefined]);
  setDay(account, task, '2026-12-31', context);
  setRepeat(account, task, 'week', context);
  assert.deepEqual([task.repeatRule, repeatText(task)], [undefined, 'Toda quinta']);
});

test('passos entram no fim, com o limite do banco, e o último que sai leva a lista', () => {
  const { task } = open();
  addStep(task, '  Separar o caderno ');
  addStep(task, 'x'.repeat(400));
  addStep(task, '   ');
  assert.deepEqual(
    task.subtasks.map(({ title, done }) => [title.length, done]),
    [
      [17, false],
      [80, false],
    ],
  );
  removeStep(task, task.subtasks[0].id);
  removeStep(task, task.subtasks[0].id);
  assert.equal(task.subtasks, undefined);
});

test('aviso que só vale com hora sai junto com ela', () => {
  const { account, task } = open({ time: '18:00' });
  setNotice(task, '10');
  setTime(account, task, '', context);
  assert.equal(task.notice, undefined);
  setNotice(task, '1d');
  setTime(account, task, '09:00', context);
  assert.equal(task.notice, '1d');
  setNotice(task, 'qualquer coisa');
  assert.equal(task.notice, '1d');
});

test('apagar manda para a lixeira e tira a marca de principal', () => {
  const { account, task } = open();
  setPriority(account, task, 2, context);
  removeTask(account, task, now);
  assert.equal(account.tasks.includes(task), false);
  assert.equal(account.settings.prefs.dayFocus[today], undefined);
  const [entry] = account.settings.prefs.trash;
  assert.deepEqual([entry.label, entry.records[0].value.title], ['Tarefa: Aula', 'Aula']);
});

test('anotação, duração e etiqueta', () => {
  const { account } = sampleAccount(today);
  const [task, other] = account.tasks;
  setNotes(task, '  Levar o crachá\nSala 3  ');
  assert.equal(task.notes, 'Levar o crachá\nSala 3');
  setNotes(task, ' ');
  assert.equal(task.notes, undefined);
  toggleTag(account, task, '#Trabalho');
  toggleTag(account, other, 'trabalho');
  toggleTag(account, other, 'Casa');
  toggleTag(account, other, ' # ');
  assert.deepEqual(
    [task.tags, other.tags, tagsOf(account)],
    [['Trabalho'], ['Trabalho', 'Casa'], ['Casa', 'Trabalho']],
  );
  toggleTag(account, task, 'Trabalho');
  assert.equal(task.tags, undefined);
  Object.assign(task, { dueDate: today, time: '14:00' });
  setDuration(task, 90);
  const item = () => todayItems(account, { today }).find(({ id }) => id === task.id);
  assert.equal(item().endHour, 15.5);
  task.time = '23:30';
  assert.equal(item().endHour, undefined, 'o fim de madrugada não aparece');
  setDuration(task, 0);
  assert.equal(task.duration, undefined);
});

test('montar a repetição: o que dá no mesmo que uma comum vira a comum', () => {
  const { account } = sampleAccount(today);
  const [task] = account.tasks;
  task.dueDate = today;
  const text = (rule) => {
    setRepeatRule(account, task, rule, context);
    return repeatText(task);
  };
  assert.deepEqual(ruleOf(task, today), { kind: 'weeks', every: 1, days: [2] });
  assert.equal(text({ kind: 'weeks', every: 1, days: [2] }), 'Toda terça');
  assert.equal(task.repeatRule, undefined);
  assert.equal(text({ kind: 'weeks', every: 1, days: [4] }), 'Toda quinta');
  assert.equal(text({ kind: 'weeks', every: 2, days: [1, 3] }), 'A cada 2 semanas, seg e qua');
  assert.deepEqual([task.repeat, ruleOf(task, today).every], ['week', 2]);
  assert.equal(text({ kind: 'days', every: 1 }), 'Todo dia');
  assert.equal(text({ kind: 'after', days: 3 }), '3 dias depois de feita');
  assert.equal(text({ kind: 'months', every: 1 }), 'Todo mês, dia 22');
  text({ kind: 'anos', every: 1 });
  assert.equal(repeatText(task), 'Todo mês, dia 22', 'regra que não existe não muda nada');
});
