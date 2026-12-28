// A mesma conta aberta em dois aparelhos, em cima de um banco com as regras do Supabase.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleAccount } from '../src/js/app/sample-account.js';
import { createCloudAccount } from '../src/js/data/cloud-account.js';
import { RelationalAccountStore } from '../src/js/data/relational-account-store.js';
import { catchUp } from '../src/js/features/account/catch-up.js';
import { removeEntries } from '../src/js/features/finance/entry.js';
import { removeAccount, removeFixed, removeGoal } from '../src/js/features/finance/wallet.js';
import { removeHabit } from '../src/js/features/habits/edit-habit.js';
import { addListItems, listsOf, removeList, renameList, settleLists } from '../src/js/features/planning/lists.js';
import { emptyTrash, restoreFromTrash } from '../src/js/features/trash/restore.js';
import { fakeDatabase } from './support/fake-database.mjs';

const today = '2026-12-22';
const userId = '11111111-1111-4111-8111-111111111111';

async function setUp(prepare = () => {}) {
  const database = fakeDatabase({ userId });
  const { account } = sampleAccount(today);
  prepare(account);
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
const payment = { type: 'out', cents: 1500, date: today, category: 'Outros', paid: true };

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

/** O computador apaga de vez e a limpeza do banco passa. O celular não viu nada e mexe no que saiu. */
async function touchAfterPurge(erase, touch, prepare) {
  const { database, device } = await setUp(prepare);
  const [phone, computer] = [await device(), await device()];
  await computer.change(erase);
  database.purge();
  await phone.change(touch);
  return (await device()).account();
}

test('o que saiu de vez em outro aparelho volta se algo daqui ainda usa', async () => {
  const withoutList = await touchAfterPurge(
    (account) => {
      account.tasks = account.tasks.filter(({ list }) => list !== 'Mercado');
      account.settings.lists = account.settings.lists.filter(({ name }) => name !== 'Mercado');
    },
    (account) => account.tasks.push({ id: 'nova', title: 'Café', done: false, list: 'Mercado', priority: 'normal' }),
  );
  assert.deepEqual(
    withoutList.tasks.filter(({ list }) => list === 'Mercado').map(({ id }) => id),
    ['nova'],
  );
  assert.ok(withoutList.settings.lists.some(({ name }) => name === 'Mercado'));

  const withoutTask = await touchAfterPurge(
    (account) => {
      account.tasks = account.tasks.filter(({ id }) => id !== 'casa');
    },
    (account) => taskOf(account, 'casa').subtasks.push({ id: 'parte', title: 'Só daqui', done: false }),
  );
  assert.equal(taskOf(withoutTask, 'casa').subtasks.length, 4);

  const withoutHabit = await touchAfterPurge(
    (account) => {
      account.habits = account.habits.filter(({ id }) => id !== 'dormir');
    },
    (account) => habitOf(account, 'dormir').completions.push(today),
  );
  assert.ok(habitOf(withoutHabit, 'dormir').completions.includes(today));
});

test('lançamento novo numa conta apagada de vez em outro aparelho traz a conta, só com ele', async () => {
  const { finance } = await touchAfterPurge(
    (account) => {
      account.finance.accounts = account.finance.accounts.filter(({ id }) => id !== 'reserva');
    },
    (account) => account.finance.tx.push({ ...payment, id: 'novo', accountId: 'reserva' }),
  );
  assert.ok(finance.accounts.some(({ id }) => id === 'reserva'));
  assert.deepEqual(
    finance.tx.filter(({ accountId }) => accountId === 'reserva').map(({ id }) => id),
    ['novo'],
  );
});

test('lançamento novo numa conta que outro aparelho apagou traz a conta inteira da lixeira', async () => {
  const idsIn = ({ finance }) => [...finance.accounts, ...finance.tx].map(({ id }) => id).sort();
  const erase = (account) => removeAccount(account, 'reserva', new Date());
  const launch = (account) => {
    account.finance.tx.find(({ accountId }) => accountId === 'reserva').desc = 'Mudado';
    account.finance.tx.push({ ...payment, id: 'novo', accountId: 'reserva' });
  };
  const prepare = ({ finance }) => finance.tx.push({ ...payment, id: 'antigo', accountId: 'reserva' });
  for (const changes of [
    [erase, launch],
    [launch, erase],
  ]) {
    const { device } = await setUp(prepare);
    const devices = [await device(), await device()];
    const before = idsIn(devices[0].account());
    for (const [index, change] of changes.entries()) await devices[index].change(change);
    const later = await device();
    await later.change((account) => catchUp(account, { today, now: new Date() }));
    for (const { account } of [devices[1], later, await device()]) {
      assert.deepEqual(idsIn(account()), [...before, 'novo'].sort());
      assert.deepEqual(account().settings.prefs.trash, []);
    }
  }
});

test('com a lixeira já esvaziada lá, a conta volta só com o lançamento novo, e dá para apagar de novo', async () => {
  const { database, device } = await setUp();
  const [phone, computer] = [await device(), await device()];
  await computer.change((account) => {
    removeAccount(account, 'reserva', new Date());
    emptyTrash(account, true);
  });
  await phone.change((account) => account.finance.tx.push({ ...payment, id: 'novo', accountId: 'reserva' }));
  database.purge();
  const reserveIn = ({ finance }) => [
    finance.accounts.filter(({ id }) => id === 'reserva').length,
    finance.tx.filter((tx) => tx.accountId === 'reserva' || tx.toAccountId === 'reserva').map(({ id }) => id),
  ];
  const later = await device();
  assert.deepEqual(reserveIn(later.account()), [1, ['novo']]);
  await later.change((account) => removeAccount(account, 'reserva', new Date()));
  const { account } = await device();
  assert.deepEqual(reserveIn(account()), [0, []]);
  assert.equal(account().settings.prefs.trash.length, 1);
});

test('mandar para a lixeira o que já saiu de vez em outro aparelho, com a conta junto, não trava a gravação', async () => {
  const context = { today, now: new Date(`${today}T12:00:00`) };
  const { finance, settings } = await touchAfterPurge(
    (account) => {
      removeGoal(account, 'casa', context.now);
      removeAccount(account, 'reserva', context.now);
      emptyTrash(account, true);
    },
    (account) => {
      removeEntries(account, 'rendimento', context);
      removeFixed(account, 'aporte', context);
      removeGoal(account, 'casa', context.now);
    },
    (account) => {
      const [fixed] = account.finance.recurring;
      account.finance.tx.push({ ...payment, id: 'rendimento', accountId: 'reserva' });
      account.finance.recurring.push({ ...fixed, id: 'aporte', accountId: 'reserva' });
      account.finance.goals.push({
        id: 'casa',
        name: 'Casa',
        targetCents: 100,
        savedCents: 0,
        linkedAccountId: 'reserva',
      });
    },
  );
  assert.ok(!finance.accounts.some(({ id }) => id === 'reserva'));
  assert.deepEqual(settings.prefs.trash, []);
});

test('hábito apagado nos dois aparelhos volta de vez, restaurado em qualquer um', async () => {
  for (const [where, index] of [
    ['celular', 0],
    ['computador', 0],
    ['computador', 1],
  ]) {
    const { device } = await setUp();
    const devices = { celular: await device(), computador: await device() };
    for (const each of Object.values(devices))
      await each.change((account) => removeHabit(account, habitOf(account, 'ler'), new Date()));
    await devices[where].change((account) => restoreFromTrash(account, account.settings.prefs.trash[index].id));
    const { habits, settings } = (await device()).account();
    assert.ok(
      habits.some(({ id }) => id === 'ler'),
      `${where}, item ${index}`,
    );
    assert.deepEqual(settings.prefs.trash, []);
  }
});

test('lista apagada lá e com item novo daqui volta para o banco, e aceita o item seguinte', async () => {
  const listOf = (account) => listsOf(account).find(({ name }) => name === 'Livros para ler');
  const add = (title) => (account) => addListItems(account, listOf(account).id, title, new Date());
  const { device } = await setUp();
  const [phone, computer] = [await device(), await device()];
  await computer.change((account) => removeList(account, listOf(account).id, new Date()));
  await phone.change(add('Dom Casmurro'));
  const later = await device();
  await later.change((account) => Object.assign(account, settleLists(account)));
  await later.change(add('Vidas Secas'));
  const { id, items } = listOf((await device()).account());
  assert.equal(id, listOf(later.account()).id);
  assert.deepEqual(
    items.map(({ title }) => title),
    ['Dom Casmurro', 'Vidas Secas'],
  );
});

test('lista que os dois mudaram para o mesmo nome, e lá foi apagada, volta a valer no banco', async () => {
  const { device } = await setUp();
  const [phone, computer] = [await device(), await device()];
  const [{ id }] = listsOf(phone.account());
  const rename = (account) => renameList(account, id, 'Feira');
  await computer.change(rename);
  await computer.change((account) => removeList(account, id, new Date()));
  await phone.change((account) => addListItems(account, id, 'Pão', new Date()));
  await phone.change(rename);
  const fairIn = (account) => listsOf(account).find(({ name }) => name === 'Feira');
  const onScreen = fairIn(phone.account());
  const { id: savedId, items } = fairIn((await device()).account());
  assert.deepEqual([savedId, items.map(({ title }) => title)], [id, onScreen.items.map(({ title }) => title)]);
});

test('lançamento apagado lá e a conta dele apagada aqui: restaurar devolve tudo, em qualquer ordem', async () => {
  const idsIn = ({ finance }) => [...finance.accounts, ...finance.tx, ...finance.recurring].map(({ id }) => id).sort();
  for (const order of [
    [0, 1],
    [1, 0],
  ]) {
    const { device } = await setUp();
    const [phone, computer] = [await device(), await device()];
    const before = idsIn(phone.account());
    await phone.change((account) => removeEntries(account, 'mercado', { now: new Date() }));
    await computer.change((account) => removeAccount(account, 'conta', new Date()));
    const later = await device();
    const { trash } = later.account().settings.prefs;
    assert.equal(trash.length, 2);
    // O lançamento traz a conta dele. A conta sozinha não traz o que saiu antes dela.
    for (const index of order) await later.change((account) => restoreFromTrash(account, trash[index].id));
    const { account } = await device();
    assert.deepEqual(idsIn(account()), before);
    assert.deepEqual(account().settings.prefs.trash, []);
  }
});

test('mês pago de uma conta fixa apagada de vez em outro aparelho fica como lançamento comum', async () => {
  const { finance } = await touchAfterPurge(
    (account) => {
      account.finance.recurring = [];
    },
    (account) => account.finance.tx.push({ ...payment, id: 'pago', accountId: 'conta', recId: 'academia' }),
  );
  assert.deepEqual(finance.recurring, []);
  const paid = finance.tx.find(({ id }) => id === 'pago');
  assert.deepEqual([paid.cents, paid.recId], [1500, undefined]);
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
