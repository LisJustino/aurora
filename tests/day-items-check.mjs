import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleAccount } from '../src/js/app/sample-account.js';
import {
  daySummary,
  itemProgress,
  pastDayShare,
  plannedItems,
  todayItems,
  upcomingBills,
} from '../src/js/features/day/items.js';

const today = '2026-12-22';
const sample = () => sampleAccount(today);
const titles = (items) => items.map((item) => item.title);

test('hoje junta tudo na ordem do relógio, com o atrasado antes', () => {
  const { account, events } = sample();
  const items = todayItems(account, { today, events });
  assert.deepEqual(titles(items.filter((item) => !item.done)), [
    'Enviar o relatório do mês',
    'Freela do site',
    'Consulta',
    'Arrumar a casa',
    'Internet',
    'Beber água',
    'Dormir antes das 23h',
  ]);
  assert.deepEqual(daySummary(items), { total: 9, done: 2, left: 7 });
  assert.equal(items[0].late, true);
});

test('água conta em ml e tarefa com passos mostra o quanto falta', () => {
  const { account } = sample();
  const items = todayItems(account, { today });
  const water = items.find((item) => item.id === 'agua');
  assert.deepEqual(water.amount, { done: 1250, total: 2000, unit: 'ml', step: 250 });
  assert.equal(itemProgress(water), 0.625);
  assert.equal(itemProgress(items.find((item) => item.id === 'casa')).toFixed(2), '0.33');
  assert.equal(itemProgress(items.find((item) => item.id === 'internet')), null);
});

test('principal do dia vem antes do atrasado, e importante sem hora vem antes do relógio', () => {
  const { account } = sample();
  account.settings.prefs.dayFocus = { [today]: { ids: ['casa'] } };
  account.tasks.push({
    id: 'ligar',
    title: 'Ligar para o banco',
    done: false,
    dueDate: today,
    priority: 'high',
  });
  const order = titles(todayItems(account, { today })).slice(0, 3);
  assert.deepEqual(order, ['Arrumar a casa', 'Enviar o relatório do mês', 'Ligar para o banco']);
});

test('gasto lançado hoje não é conta do dia, mas conta paga hoje continua na lista', () => {
  const { account } = sample();
  const paid = {
    type: 'out',
    accountId: 'conta',
    paid: true,
    settledDate: today,
  };
  const now = new Date(2026, 11, 22, 12).getTime();
  account.finance.tx.push(
    {
      ...paid,
      id: 'padaria',
      desc: 'Padaria',
      cents: 1200,
      date: today,
      createdAt: now,
    },
    {
      ...paid,
      id: 'agua-conta',
      desc: 'Conta de água',
      cents: 8000,
      date: '2026-12-20',
      createdAt: now,
    },
  );
  const found = titles(todayItems(account, { today }));
  assert.ok(!found.includes('Padaria'));
  assert.ok(found.includes('Conta de água'));
  assert.ok(titles(todayItems(account, { today, resolved: new Set(['padaria']) })).includes('Padaria'));
});

test('fatura só aparece quando vence e some do que falta depois de paga', () => {
  const { account } = sample();
  const card = account.finance.accounts[1];
  Object.assign(card, { closingDay: 15, dueDay: 22 });
  account.finance.tx.push({
    id: 'tenis',
    type: 'out',
    accountId: card.id,
    desc: 'Tênis',
    cents: 56000,
    date: '2026-12-10',
    paid: true,
  });
  const invoice = () => todayItems(account, { today }).find((item) => item.kind === 'invoice');
  assert.deepEqual([invoice().title, invoice().cents, invoice().done], ['Fatura do cartão', 56000, false]);
  assert.equal(
    todayItems(account, { today: '2026-12-21' }).some((item) => item.kind === 'invoice'),
    false,
  );
  account.finance.tx.push({
    id: 'pagamento',
    type: 'tr',
    accountId: 'conta',
    toAccountId: card.id,
    cents: 56000,
    date: today,
    paid: true,
  });
  assert.equal(invoice().done, true);
});

test('item de lista, área desligada e hábito pulado ficam de fora', () => {
  const { account } = sample();
  account.tasks.push({
    id: 'arroz',
    title: 'Arroz',
    done: false,
    dueDate: today,
    list: 'Mercado',
  });
  account.habits[1].skipped = [today];
  const items = titles(todayItems(account, { today }));
  assert.ok(!items.includes('Arroz') && !items.includes('Dormir antes das 23h'));
  account.settings.areas.finances = false;
  assert.ok(!titles(todayItems(account, { today })).includes('Internet'));
});

test('amanhã mostra só o que está marcado', () => {
  const { account, events } = sample();
  assert.deepEqual(titles(plannedItems(account, '2026-12-23', { today, events })), [
    'Reunião do time',
    'Comprar o presente',
  ]);
  assert.deepEqual(titles(plannedItems(account, '2026-12-25', { today, events })), ['Conta de luz']);
});

test('semana e próximas contas', () => {
  const { account } = sample();
  assert.equal(pastDayShare(account, '2026-12-21'), 0.75);
  assert.equal(pastDayShare(account, '2026-10-01'), null);
  assert.deepEqual(
    upcomingBills(account, today).map((item) => [item.title, item.day]),
    [
      ['Conta de luz', '2026-12-25'],
      ['Aluguel', '2027-01-05'],
    ],
  );
});
