import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleAccount } from '../src/js/app/sample-account.js';
import { todayItems } from '../src/js/features/day/items.js';
import { addAmount, lateToPostpone, postponeItem, toggleItem, toggleStep } from '../src/js/features/day/resolve.js';
import { accountBalance } from '../src/js/features/finance/calculations.js';

const today = '2026-12-22';
const context = { today, now: new Date(2026, 11, 22, 15, 30) };
const open = () => sampleAccount(today).account;
const find = (account, id) => todayItems(account, { today }).find((item) => item.id === id);
const toggle = (account, id) => toggleItem(account, find(account, id), context);

test('tarefa que repete cria a próxima, e desmarcar tira essa próxima', () => {
  const account = open();
  const before = account.tasks.length;
  toggle(account, 'casa');
  const next = account.tasks.at(-1);
  assert.equal(account.tasks.length, before + 1);
  assert.deepEqual([next.title, next.dueDate, next.done], ['Arrumar a casa', '2026-12-29', false]);
  assert.ok(next.subtasks.every((step) => !step.done));
  assert.ok(find(account, 'casa').steps.every((step) => step.done));
  toggle(account, 'casa');
  assert.equal(account.tasks.length, before);
  assert.equal(find(account, 'casa').done, false);
});

test('tarefa atrasada feita hoje continua na lista como feita', () => {
  const account = open();
  toggle(account, 'relatorio');
  assert.deepEqual([find(account, 'relatorio').done, find(account, 'relatorio').late], [true, false]);
});

test('pagar tira o dinheiro da conta e desmarcar devolve', () => {
  const account = open();
  const balance = () => accountBalance(account.finance.accounts[0], account.finance.tx);
  assert.equal(balance(), 165740);
  toggle(account, 'internet');
  assert.equal(balance(), 153750);
  toggle(account, 'freela');
  assert.equal(balance(), 203750);
  toggle(account, 'internet');
  assert.equal(balance(), 215740);
  assert.equal(find(account, 'internet').done, false);
});

test('pagar a fatura transfere da conta para o cartão', () => {
  const account = open();
  const [bank, card] = account.finance.accounts;
  Object.assign(card, { closingDay: 15, dueDay: 22 });
  account.finance.tx.push({
    id: 'tenis',
    type: 'out',
    accountId: card.id,
    cents: 56000,
    date: '2026-12-10',
    paid: true,
  });
  toggle(account, card.id);
  assert.equal(accountBalance(card, account.finance.tx), 0);
  assert.equal(accountBalance(bank, account.finance.tx), 109740);
  assert.equal(find(account, card.id).done, true);
  toggle(account, card.id);
  assert.equal(accountBalance(card, account.finance.tx), -56000);
});

test('cada copo soma, e o último fecha o hábito', () => {
  const account = open();
  const cup = () => addAmount(account, find(account, 'agua'), 250, context);
  cup();
  cup();
  assert.deepEqual([find(account, 'agua').amount.done, find(account, 'agua').done], [1750, false]);
  cup();
  assert.equal(find(account, 'agua').done, true);
  toggle(account, 'agua');
  assert.deepEqual([find(account, 'agua').amount.done, find(account, 'agua').done], [1750, false]);
});

test('água tira do mais novo, guarda a parte que sobra e volta de quem passou da meta', () => {
  const account = open();
  const water = () => find(account, 'agua');
  addAmount(account, water(), -300, context);
  assert.equal(water().amount.done, 950);
  assert.deepEqual(account.water.filter(({ at }) => at).slice(-1)[0].ml, 200);
  addAmount(account, water(), 1500, context);
  assert.deepEqual([water().amount.done, water().done], [2450, true]);
  toggle(account, 'agua');
  assert.deepEqual([water().amount.done, water().done], [1750, false]);
  addAmount(account, water(), -9999, context);
  assert.equal(water().amount.done, 0);
});

test('hábito marca e desmarca, e pular tira só de hoje', () => {
  const account = open();
  toggle(account, 'dormir');
  assert.equal(find(account, 'dormir').done, true);
  toggle(account, 'dormir');
  postponeItem(account, find(account, 'dormir'), context);
  assert.equal(find(account, 'dormir'), undefined);
  const tomorrow = todayItems(account, { today: '2026-12-23' });
  assert.ok(tomorrow.some((item) => item.id === 'dormir'));
});

test('compromisso marcado vira uma tarefa ligada a ele', () => {
  const { account, events } = sampleAccount(today);
  const visit = () => todayItems(account, { today, events }).find((item) => item.title === 'Consulta');
  toggleItem(account, visit(), context);
  assert.equal(visit().done, true);
  assert.equal(todayItems(account, { today, events }).filter((item) => item.title === 'Consulta').length, 1);
  toggleItem(account, visit(), context);
  assert.equal(visit().done, false);
});

test('adiar passa para amanhã sem hora, e o último passo avisa', () => {
  const account = open();
  assert.equal(toggleStep(account, 'casa', 'sala'), false);
  assert.equal(toggleStep(account, 'casa', 'lixo'), true);
  postponeItem(account, find(account, 'casa'), context);
  const task = account.tasks.find((item) => item.id === 'casa');
  assert.deepEqual([task.dueDate, task.time], ['2026-12-23', undefined]);
});

test('três atrasadas ou mais passam de uma vez para amanhã, e a fatura fica', () => {
  const account = open();
  const late = () => lateToPostpone(todayItems(account, { today }));
  assert.equal(late().length, 0, 'com poucas, cada uma tem o seu botão');
  for (const id of ['a', 'b'])
    account.tasks.push({ id, title: id, done: false, dueDate: '2026-12-18', time: '09:00', priority: 'normal' });
  assert.equal(late().length, 3);
  late().forEach((item) => postponeItem(account, item, context));
  assert.deepEqual(
    account.tasks.filter(({ id }) => ['a', 'b', 'relatorio'].includes(id)).map(({ dueDate }) => dueDate),
    Array(3).fill('2026-12-23'),
  );
  const invoice = { kind: 'invoice', late: true };
  assert.deepEqual(lateToPostpone([invoice, invoice, invoice]), []);
});
