import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleAccount } from '../src/js/app/sample-account.js';
import { todayItems } from '../src/js/features/day/items.js';
import {
  doLabel,
  doneMessage,
  entryChips,
  fullDay,
  noteOf,
  relativeDay,
  whenLabel,
} from '../src/js/features/day/labels.js';
import { accountBalance } from '../src/js/features/finance/calculations.js';
import { firstMoves } from '../src/js/features/day/first-moves.js';
import { addDayEntry, addWithAccount, cardFor, needsAccount, readDayEntry } from '../src/js/features/day/write.js';

const today = '2026-12-22';
const read = (text, options) => readDayEntry(text, { today, ...options });
const nbsp = (text) => text.replace(/\u00a0/g, ' ');

test('tarefa: dia, hora, repetição e importante', () => {
  assert.deepEqual(read('dentista sexta às 17h30'), {
    kind: 'task',
    title: 'Dentista',
    day: '2026-12-25',
    time: '17:30',
    moment: '',
    cents: 0,
    important: false,
  });
  assert.deepEqual([read('comprar pão às 9h30').title, read('comprar pão às 9h30').time], ['Comprar pão', '09:30']);
  assert.deepEqual(
    [read('ligar para o banco !').title, read('ligar para o banco !').important],
    ['Ligar para o banco', true],
  );
  assert.equal(read('aniversário da Ana 14/01').day, '2027-01-14');
  const plants = read('regar as plantas toda quinta');
  assert.deepEqual([plants.title, plants.repeat, plants.day], ['Regar as plantas', 'week', '2026-12-24']);
  assert.equal(read('   '), null);
});

test('manhã, tarde e noite', () => {
  const momentOf = (text) => [read(text).title, read(text).moment, read(text).time];
  assert.deepEqual(momentOf('ler 10 minutos à noite'), ['Ler 10 minutos', 'noite', '']);
  assert.deepEqual(momentOf('amanhã de manhã caminhar'), ['Caminhar', 'manha', '']);
  assert.equal(read('amanhã de manhã caminhar').day, '2026-12-23');
  // Nome de coisa fica no nome, e a hora vale mais que o momento.
  assert.deepEqual(momentOf('comprar café da manhã'), ['Comprar café da manhã', '', '']);
  assert.deepEqual(momentOf('dentista às 8h da noite'), ['Dentista', '', '20:00']);
  assert.deepEqual(momentOf('reunião amanhã às 9:30 da manhã'), ['Reunião', '', '09:30']);
  assert.deepEqual(momentOf('jantar às 20h da noite'), ['Jantar', '', '20:00']);
  // Conta não tem momento: a palavra fica.
  assert.equal(read('pagar a luz à noite R$ 50').title, 'Pagar a luz à noite');
});

test('com outro dia escolhido, é nele que a frase sem dia entra', () => {
  const day = '2026-12-25';
  assert.equal(read('ligar para a família', { day }).day, day);
  assert.equal(read('ligar para a família amanhã', { day }).day, '2026-12-23');
  assert.equal(read('regar as plantas toda segunda', { day }).day, '2026-12-28');
});

test('dinheiro: conta a pagar e entrada, nunca número solto', () => {
  const bill = read('pagar a internet R$ 119,90');
  assert.deepEqual([bill.kind, bill.title, bill.cents], ['bill', 'Pagar a internet', 11990]);
  const income = read('freela do site 1.500 reais sexta');
  assert.deepEqual([income.kind, income.cents, income.day], ['income', 150000, '2026-12-25']);
  assert.equal(read('conta de luz 142,30').cents, 14230);
  assert.equal(read('conta de luz 142,30 !').important, true);
  assert.equal(read('recebi 200 !').important, false);
  assert.deepEqual([read('ler 10 páginas').kind, read('ler 10 páginas').title], ['task', 'Ler 10 páginas']);
  assert.equal(read('conta de luz 142,30', { finances: false }).kind, 'task');
});

test('valor sem centavos vale quando a frase fala de dinheiro', () => {
  const moneyOf = (text) => [read(text).kind, read(text).title, read(text).cents, read(text).day];
  assert.deepEqual(moneyOf('uber 23'), ['bill', 'Uber', 2300, today]);
  assert.deepEqual(moneyOf('mercado 120 ontem'), ['bill', 'Mercado', 12000, '2026-12-21']);
  assert.deepEqual(moneyOf('luz 142 dia 30'), ['bill', 'Luz', 14200, '2026-12-30']);
  assert.deepEqual(moneyOf('gastei 50 no mercado'), ['bill', 'Gastei no mercado', 5000, today]);
  assert.deepEqual(moneyOf('salário 4.200'), ['income', 'Salário', 420000, today]);
  for (const text of [
    'ônibus 107',
    'apartamento 302',
    'ler livro 30',
    'cinema 20',
    'comprar leite 2',
    'paguei 2 contas',
    'pagar ipva 2026',
    'mercado 50 toda sexta',
  ])
    assert.equal(read(text).kind, 'task', text);
});

test('conta escrita com "todo dia 10" volta todo mês', () => {
  const { account } = sampleAccount(today);
  const rent = read('aluguel 1450 todo dia 10');
  assert.deepEqual([rent.title, rent.cents, rent.day, rent.monthly], ['Aluguel', 145000, '2027-01-10', true]);
  addDayEntry(account, rent, new Date(2026, 11, 22, 12));
  const fixed = account.finance.recurring.at(-1);
  assert.deepEqual([fixed.desc, fixed.cents, fixed.day], ['Aluguel', 145000, 10]);
  assert.equal(account.finance.tx.find((tx) => tx.recId === fixed.id).date, '2027-01-10');
  // Vence hoje: ainda falta pagar.
  addDayEntry(account, read('academia 99 todo mês'), new Date(2026, 11, 22, 12));
  const gym = account.finance.recurring.at(-1);
  assert.equal(account.finance.tx.find((tx) => tx.recId === gym.id).paid, false);
});

test('compra parcelada vai para o cartão; sem cartão, vira contas a pagar', () => {
  const now = new Date(2026, 11, 22, 12);
  const shoes = read('tênis 300 em 3x');
  assert.deepEqual([shoes.title, shoes.cents, shoes.times], ['Tênis', 30000, 3]);
  assert.deepEqual([read('tv 12x de 199,90').cents, read('tv 12x de 199,90').times], [239880, 12]);
  assert.equal(read('sofá R$ 900 parcelado em 10 vezes sem juros').title, 'Sofá');
  for (const text of ['alongar 3x', 'treinar 3x por semana', 'agachamento 3x de 12', 'lavar roupa em 2 vezes'])
    assert.equal(read(text).kind, 'task', text);

  const { account } = sampleAccount(today);
  const card = cardFor(account.finance, shoes);
  assert.deepEqual(entryChips(shoes, today, '', card.name).map(nbsp), [
    'Hoje',
    'Gasto de R$ 300,00',
    '3x de R$ 100,00',
    card.name,
  ]);
  addDayEntry(account, shoes, now);
  const saved = account.finance.tx.slice(-3);
  assert.deepEqual(
    saved.map(({ desc, cents, date, accountId, paid }) => [desc, cents, date, accountId, paid]),
    [
      ['Tênis (1/3)', 10000, '2026-12-22', card.id, true],
      ['Tênis (2/3)', 10000, '2027-01-22', card.id, true],
      ['Tênis (3/3)', 10000, '2027-02-22', card.id, true],
    ],
  );

  account.finance.accounts = account.finance.accounts.filter(({ type }) => type !== 'credit');
  addDayEntry(account, shoes, now);
  assert.deepEqual(
    account.finance.tx.slice(-3).map(({ paid }) => paid),
    [false, false, false],
  );
  account.finance.accounts = [];
  assert.equal(needsAccount(account, shoes), true);
});

test('o que foi escrito entra em Hoje', () => {
  const { account } = sampleAccount(today);
  const now = new Date(2026, 11, 22, 12);
  addDayEntry(account, read('dentista às 17h'), now);
  addDayEntry(account, read('conta de luz 142,30'), now);
  addDayEntry(account, read('tomar chá à noite'), now);
  const items = todayItems(account, { today });
  assert.equal(items.find((item) => item.title === 'Dentista').hour, 17);
  assert.equal(
    whenLabel(
      items.find((item) => item.title === 'Tomar chá'),
      today,
    ),
    'noite',
  );
  assert.deepEqual(
    items.filter((item) => item.title === 'Conta de luz').map((item) => [item.kind, item.cents]),
    [['bill', 14230]],
  );
  account.finance.accounts = [];
  addDayEntry(account, read('gás 90 reais'), now);
  assert.equal(account.tasks.at(-1).title, 'Gás');
});

test('textos do dia', () => {
  const { account, events } = sampleAccount(today);
  const items = Object.fromEntries(todayItems(account, { today, events }).map((item) => [item.title, item]));
  assert.equal(fullDay(today), 'Terça, 22 de dezembro');
  assert.equal(whenLabel(items['Enviar o relatório do mês'], today), 'ontem');
  assert.equal(whenLabel(items['Reunião do time'], today), '10h15');
  assert.equal(whenLabel(items['Dormir antes das 23h'], today), 'noite');
  assert.equal(nbsp(noteOf(items['Freela do site'])), 'Entra R$ 500,00');
  assert.equal(noteOf(items['Beber água']), '1.250 de 2.000 ml');
  assert.equal(noteOf(items['Arrumar a casa']), '1 de 3 passos');
  assert.equal(noteOf(items['Dormir antes das 23h']), '4 dos últimos 7 dias');
  assert.equal(noteOf(items['Ler 10 páginas']), '7 dias seguidos');
  assert.equal(noteOf(items.Consulta), 'Até as 14h30');
  assert.equal(doLabel(items['Beber água']), 'Mais 250 ml');
  assert.deepEqual([doLabel(items.Internet), doneMessage(items.Internet)], ['Paguei', 'Internet paga']);
  assert.deepEqual([relativeDay('2026-12-26', today), relativeDay('2027-01-14', today)], ['sábado', '14 jan']);
  assert.deepEqual(entryChips(read('dentista sexta às 17h30'), today), ['Sexta', '17h30']);
  assert.deepEqual(entryChips(read('ler à noite'), today), ['Hoje', 'Noite']);
});

test('dinheiro de ontem já saiu, e fica no dia certo', () => {
  const read = (text) => readDayEntry(text, { today });
  const market = read('mercado 54,90 ontem');
  assert.deepEqual(
    [market.kind, market.title, market.day, market.cents, market.happened],
    ['bill', 'Mercado', '2026-12-21', 5490, true],
  );
  assert.deepEqual([read('anteontem uber R$ 20').day, read('anteontem uber R$ 20').title], ['2026-12-20', 'Uber']);
  assert.equal(read('jantar 80 reais ontem à noite').title, 'Jantar');
  assert.deepEqual(entryChips(market, today), ['Ontem', 'Gasto de R$\u00a054,90']);
  const { account } = sampleAccount(today);
  const saved = addDayEntry(account, market, new Date(`${today}T10:00:00`));
  const { date, settledDate, paid } = account.finance.tx.find(({ id }) => id === saved);
  assert.deepEqual([date, settledDate, paid], ['2026-12-21', '2026-12-21', true]);
  // Sem dinheiro, "ontem" faz parte do nome.
  assert.deepEqual(
    [read('devolver o livro de ontem').title, read('devolver o livro de ontem').day],
    ['Devolver o livro de ontem', today],
  );
  assert.equal(read('mercado 54,90').happened, undefined);
});

test('a categoria vem da regra, do último gasto igual ou do nome', () => {
  const { account } = sampleAccount(today);
  const categoryOf = (text) => {
    const id = addDayEntry(account, readDayEntry(text, { today }), new Date(`${today}T10:00:00`));
    return account.finance.tx.find((tx) => tx.id === id).category;
  };
  assert.equal(categoryOf('mercado 54,90'), 'Alimentação');
  assert.equal(categoryOf('uber R$ 20'), 'Transporte');
  assert.equal(categoryOf('coisa qualquer R$ 20'), 'Outros');
  account.finance.tx.at(-1).category = 'Lazer';
  assert.equal(categoryOf('coisa qualquer R$ 30'), 'Lazer');
});

test('o primeiro gasto cria a conta junto, e o saldo continua o que a pessoa disse', () => {
  const read = (text) => readDayEntry(text, { today });
  const context = { today, now: new Date(`${today}T10:00:00`) };
  const draft = { name: 'Nubank', type: 'checking', cents: 50000, bank: 'nubank' };
  for (const [text, type, paid] of [
    ['mercado 54,90 ontem', 'out', true],
    ['pagar a internet R$ 119,90', 'out', false],
    ['freela 300 reais', 'in', false],
  ]) {
    const { account } = sampleAccount(today);
    Object.assign(account.finance, {
      tx: [],
      accounts: account.finance.accounts.filter((one) => one.type === 'credit'),
    });
    const tasks = account.tasks.length;
    const entry = read(text);
    assert.equal(needsAccount(account, entry), true);
    const id = addWithAccount(account, entry, draft, context);
    const bank = account.finance.accounts.at(-1);
    const [tx] = account.finance.tx;
    assert.deepEqual([tx.id, tx.accountId, tx.cents, tx.type, tx.paid], [id, bank.id, entry.cents, type, paid]);
    assert.equal(accountBalance(bank, account.finance.tx), 50000);
    assert.equal(account.tasks.length, tasks);
    assert.equal(needsAccount(account, entry), false);
  }
  const { account } = sampleAccount(today);
  account.finance.accounts = [];
  assert.equal(needsAccount(account, read('dentista às 17h')), false);
});

test('por onde começar: só o que falta, e nada depois da primeira tarefa', () => {
  const empty = () => ({
    tasks: [],
    habits: [],
    finance: { accounts: [] },
    settings: { areas: { finances: true, habits: true } },
  });
  assert.deepEqual(firstMoves(empty()), ['write', 'habit', 'account']);
  assert.deepEqual(firstMoves({ ...empty(), habits: [{}] }), ['write', 'account']);
  assert.deepEqual(firstMoves({ ...empty(), settings: { areas: { habits: true, finances: false } } }), [
    'write',
    'habit',
  ]);
  assert.deepEqual(firstMoves({ ...empty(), tasks: [{}] }), []);
});

test('conta importante: as parcelas e os próximos meses também ficam', () => {
  const marked = (text) => {
    const { account } = sampleAccount(today);
    const before = new Set(account.finance.tx.map(({ id }) => id));
    addDayEntry(account, readDayEntry(text, { today }), new Date(2026, 11, 22, 10));
    const { tx, recurring } = account.finance;
    return { added: tx.filter(({ id }) => !before.has(id)), fixed: recurring.at(-1) };
  };
  const single = marked('conta de gás 90 !').added;
  assert.deepEqual([single.length, single[0].important], [1, true]);
  const split = marked('tênis 300 em 3x !').added;
  assert.deepEqual([split.length, split.every(({ important }) => important)], [3, true]);
  const monthly = marked('aluguel 1450 todo dia 28 !');
  assert.ok(monthly.added.length > 1 && monthly.added.every(({ important }) => important));
  assert.equal(monthly.fixed.important, true);
});
