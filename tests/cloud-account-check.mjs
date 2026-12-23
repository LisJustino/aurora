// A mesma conta aberta em dois aparelhos, em cima de um banco com as regras do Supabase.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleAccount } from '../src/js/app/sample-account.js';
import { createCloudAccount } from '../src/js/data/cloud-account.js';
import { RelationalAccountStore } from '../src/js/data/relational-account-store.js';
import { fakeDatabase } from './support/fake-database.mjs';

const today = '2026-12-22';
const userId = '11111111-1111-4111-8111-111111111111';

async function setUp() {
  const database = fakeDatabase({ userId });
  const { account } = sampleAccount(today);
  const seed = new RelationalAccountStore(database, userId);
  await seed.load();
  await seed.save(account);
  /** Um aparelho: abre a conta e grava as mudanças em cima do que ele conhece. */
  async function device(client = database, options = {}) {
    const cloud = createCloudAccount({ client, userId, includeCycle: true, ...options });
    let account = await cloud.open();
    return {
      cloud,
      account: () => account,
      async change(mutate) {
        const next = structuredClone(account);
        mutate(next);
        account = await cloud.save(next, account);
      },
    };
  }
  return { database, device };
}

const taskOf = (account, id) => account.tasks.find((task) => task.id === id);
const habitOf = (account, id) => account.habits.find((habit) => habit.id === id);

test('mudanças em itens diferentes não brigam', async () => {
  const { device } = await setUp();
  const [phone, computer] = [await device(), await device()];
  await phone.change((account) => {
    taskOf(account, 'casa').done = true;
  });
  await computer.change((account) => {
    taskOf(account, 'presente').done = true;
  });
  const account = (await device()).account();
  assert.deepEqual([taskOf(account, 'casa').done, taskOf(account, 'presente').done], [true, true]);
});

test('o mesmo item mudado nos dois guarda as duas mudanças', async () => {
  const { device } = await setUp();
  const [phone, computer] = [await device(), await device()];
  await phone.change((account) => {
    taskOf(account, 'presente').title = 'Comprar o presente da Ana';
  });
  await computer.change((account) => {
    taskOf(account, 'presente').done = true;
    account.tasks.push({ id: 'nova', title: 'Só daqui', done: false, dueDate: today, priority: 'normal' });
  });
  for (const account of [computer.account(), (await device()).account()]) {
    assert.equal(taskOf(account, 'presente').title, 'Comprar o presente da Ana');
    assert.equal(taskOf(account, 'presente').done, true);
    assert.equal(taskOf(account, 'nova').title, 'Só daqui');
  }
});

test('o mesmo hábito marcado nos dois aparelhos vira uma marca só', async () => {
  const { database, device } = await setUp();
  const [phone, computer] = [await device(), await device()];
  const mark = (account) => habitOf(account, 'dormir').completions.push(today);
  await phone.change(mark);
  await computer.change(mark);
  assert.equal(habitOf(computer.account(), 'dormir').completions.filter((day) => day === today).length, 1);
  assert.equal(database.rows('habit_logs').filter((log) => log.log_date === today && !log.deleted_at).length, 2);
});

test('gravação que chegou, mas a resposta se perdeu, não repete nada', async () => {
  const { database, device } = await setUp();
  let drop = false;
  const phone = await device({
    async rpc(name, args) {
      const answer = await database.rpc(name, args);
      if (!drop || name !== 'apply_relational_changes') return answer;
      drop = false;
      throw new TypeError('Failed to fetch');
    },
  });
  const addTask = (account) =>
    account.tasks.push({ id: 'nova', title: 'Uma vez só', done: false, dueDate: today, priority: 'normal' });
  drop = true;
  await assert.rejects(phone.change(addTask), TypeError);
  await phone.change(addTask);
  assert.equal(database.rows('tasks').filter((task) => task.title === 'Uma vez só').length, 1);
  assert.deepEqual(database.saved(), ['tasks'], 'a segunda tentativa não grava de novo');
});

test('depois de juntar, a próxima gravação segue normal', async () => {
  const { database, device } = await setUp();
  const [phone, computer] = [await device(), await device()];
  await phone.change((account) => {
    taskOf(account, 'presente').title = 'outro nome';
  });
  await computer.change((account) => {
    taskOf(account, 'presente').done = true;
  });
  await computer.change((account) => {
    taskOf(account, 'presente').done = false;
  });
  assert.deepEqual(database.saved(), ['tasks']);
  assert.equal(taskOf((await device()).account(), 'presente').title, 'outro nome');
});

test('ler de novo traz o que mudou no outro aparelho, e a gravação seguinte não briga', async () => {
  const { database, device } = await setUp();
  const calls = [];
  const phone = await device();
  const computer = await device({
    rpc(name, args) {
      calls.push(name);
      return database.rpc(name, args);
    },
  });
  await phone.change((account) => {
    taskOf(account, 'presente').title = 'outro nome';
  });
  let latest;
  await computer.cloud.refresh((account) => {
    latest = account;
    return true;
  });
  assert.equal(taskOf(latest, 'presente').title, 'outro nome');
  const next = structuredClone(latest);
  taskOf(next, 'presente').done = true;
  calls.length = 0;
  await computer.cloud.save(next, latest);
  assert.deepEqual(calls, ['apply_relational_changes']);
  assert.deepEqual(database.saved(), ['tasks']);
});

test('se a sessão virou de outra pessoa, nada é lido nem gravado', async () => {
  const { database, device } = await setUp();
  let owner = userId;
  const phone = await device(database, {
    checkOwner: async () => {
      if (owner !== userId) throw new Error('outra conta');
    },
  });
  const before = database.rows('tasks');
  owner = 'outra pessoa';
  await assert.rejects(
    phone.change((account) => account.tasks.pop()),
    /outra conta/,
  );
  await assert.rejects(
    phone.cloud.refresh(() => true),
    /outra conta/,
  );
  assert.deepEqual(database.rows('tasks'), before);
});

test('nuvem que não responde vira erro, e a mudança continua por gravar', async () => {
  const { database, device } = await setUp();
  const hang = (signal) =>
    new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(new Error('abortado'))));
  const phone = await device(
    {
      rpc: (name, args) =>
        name === 'load_relational_account'
          ? database.rpc(name, args)
          : { abortSignal: (signal) => hang(signal), then: undefined },
    },
    { limit: 10 },
  );
  await assert.rejects(
    phone.change((account) => {
      taskOf(account, 'casa').done = true;
    }),
    /não respondeu a tempo/,
  );
  assert.equal(taskOf(phone.account(), 'casa').done, false);
});
