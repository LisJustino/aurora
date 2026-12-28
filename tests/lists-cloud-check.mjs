// A lista é a mesma no banco mesmo quando muda de nome: é por ela que quem foi convidado continua dentro.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleAccount } from '../src/js/app/sample-account.js';
import { mergeAccounts } from '../src/js/data/merge-accounts.js';
import { RelationalAccountStore } from '../src/js/data/relational-account-store.js';
import { catchUp } from '../src/js/features/account/catch-up.js';
import {
  addList,
  addListItems,
  listsOf,
  removeList,
  removeListItem,
  renameList,
} from '../src/js/features/planning/lists.js';
import { deleteForever, restoreFromTrash } from '../src/js/features/trash/restore.js';
import { fakeDatabase } from './support/fake-database.mjs';

const today = '2026-12-22';
const now = new Date(2026, 11, 22, 15, 30);
const userId = '11111111-1111-4111-8111-111111111111';

async function openAccount(change = () => {}) {
  const database = fakeDatabase({ userId });
  const reopen = async () => {
    const store = new RelationalAccountStore(database, userId);
    const account = await store.load();
    return {
      account,
      /** Muda uma cópia e grava a diferença, como o app faz. */
      async save(...changes) {
        const next = structuredClone(this.account);
        changes.forEach((mutate) => mutate(next));
        await store.save(next, this.account);
        this.account = next;
      },
    };
  };
  const { account } = sampleAccount(today);
  account.settings.lists = [];
  account.tasks = account.tasks.filter((task) => !task.list);
  change(account);
  const first = new RelationalAccountStore(database, userId);
  await first.load();
  await first.save(account);
  return { ...database, reopen };
}

const create =
  (name, ...items) =>
  (account) => {
    const id = addList(account, name).id;
    addListItems(account, id, items.join('\n'), now);
  };
const idOf = (account, name) => listsOf(account).find((list) => list.name === name)?.id;
const add = (name, item) => (account) => addListItems(account, idOf(account, name), item, now);
const removeItem = (title) => (account) =>
  removeListItem(account, account.tasks.find((task) => task.title === title).id, now);
const rename = (from, to) => (account) => renameList(account, idOf(account, from), to);
const remove = (name) => (account) => removeList(account, idOf(account, name), now);
const view = (account) => listsOf(account).map(({ name, items }) => [name, ...items.map((item) => item.title)]);

test('renomear mantém a mesma lista no banco, com os itens', async () => {
  const { reopen, rows, saved } = await openAccount(create('Mercado', 'Arroz', 'Café'));
  const app = await reopen();
  const before = idOf(app.account, 'Mercado');
  await app.save(rename('Mercado', 'Compras do mês'));
  assert.deepEqual(saved(), ['task_lists'], 'os itens nem precisam ser gravados de novo');
  const [row] = rows('task_lists');
  assert.deepEqual(
    [row.id, row.name, row.legacy_id, row.deleted_at],
    [before, 'Compras do mês', 'Compras do mês', null],
  );
  assert.deepEqual(view((await reopen()).account), [['Compras do mês', 'Arroz', 'Café']]);
});

test('apagar leva os itens para a lixeira, e a lista não volta sozinha', async () => {
  const { reopen, rows } = await openAccount(create('Mercado', 'Arroz', 'Café'));
  const app = await reopen();
  await app.save(remove('Mercado'));
  const again = await reopen();
  assert.deepEqual(view(again.account), []);
  assert.deepEqual(
    again.account.settings.prefs.trash.map(({ label, records }) => [label, records.map(({ value }) => value.list)]),
    [['Lista: Mercado', ['Mercado', 'Mercado']]],
  );
  assert.ok(rows('task_lists')[0].deleted_at);
});

test('o nome de uma lista apagada pode ser usado de novo, em outra lista', async () => {
  const { reopen, rows } = await openAccount(create('Mercado', 'Arroz'));
  const app = await reopen();
  const old = idOf(app.account, 'Mercado');
  await app.save(remove('Mercado'));
  await app.save(create('Mercado', 'Leite'));
  assert.deepEqual(view((await reopen()).account), [['Mercado', 'Leite']]);
  assert.notEqual(idOf(app.account, 'Mercado'), old, 'quem estava na antiga não entra na nova');
  // As duas mudanças também podem chegar juntas, depois de um tempo sem internet.
  await app.save(remove('Mercado'), create('Mercado', 'Pão'));
  assert.deepEqual(view((await reopen()).account), [['Mercado', 'Pão']]);
  assert.equal(rows('task_lists').filter((row) => !row.deleted_at).length, 1);
});

test('renomear para o nome de uma lista apagada, e trocar dois nomes de uma vez', async () => {
  const { reopen } = await openAccount((account) => {
    create('Mercado', 'Arroz')(account);
    create('Viagem', 'Mala')(account);
    create('Livros', 'Romance')(account);
  });
  const app = await reopen();
  await app.save(remove('Livros'));
  await app.save(rename('Viagem', 'Livros'));
  assert.deepEqual(view((await reopen()).account), [
    ['Mercado', 'Arroz'],
    ['Livros', 'Mala'],
  ]);
  const ids = ['Mercado', 'Livros'].map((name) => idOf(app.account, name));
  await app.save(rename('Mercado', 'x'), rename('Livros', 'Mercado'), rename('x', 'Livros'));
  const { account } = await reopen();
  assert.deepEqual(view(account), [
    ['Livros', 'Arroz'],
    ['Mercado', 'Mala'],
  ]);
  assert.deepEqual(
    listsOf(account).map((list) => list.id),
    ids,
  );
});

test('renomeada aqui e com item novo de outro aparelho: o item acompanha a lista', async () => {
  const { reopen, rows } = await openAccount(create('Mercado', 'Arroz'));
  const here = await reopen();
  const there = await reopen();
  await there.save((account) => addListItems(account, idOf(account, 'Mercado'), 'Leite', now));
  const mine = structuredClone(here.account);
  rename('Mercado', 'Feira')(mine);
  const latest = await reopen();
  const merged = mergeAccounts(here.account, mine, latest.account);
  assert.deepEqual(view(merged), [['Feira', 'Arroz', 'Leite']]);
  await latest.save((account) => Object.assign(account, merged));
  assert.equal(rows('task_lists').length, 1);
  assert.deepEqual(view((await reopen()).account), [['Feira', 'Arroz', 'Leite']]);
});

test('a mesma lista criada em dois aparelhos vira uma só', async () => {
  const { reopen } = await openAccount();
  const here = await reopen();
  const there = await reopen();
  await there.save(create('Mercado', 'Leite'));
  const mine = structuredClone(here.account);
  create('Mercado', 'Arroz')(mine);
  const latest = await reopen();
  const merged = mergeAccounts(here.account, mine, latest.account);
  assert.deepEqual(view(merged), [['Mercado', 'Leite', 'Arroz']]);
  await latest.save((account) => Object.assign(account, merged));
  assert.deepEqual(view((await reopen()).account), [['Mercado', 'Leite', 'Arroz']]);
});

test('listas de mesmo nome viram uma, mesmo quando outra volta no mesmo momento', async () => {
  const { reopen } = await openAccount((account) => {
    create('Mercado', 'Arroz')(account);
    create('Viagem', 'Mala')(account);
  });
  const here = await reopen();
  const there = await reopen();
  await there.save(create('Casa', 'Lâmpada'), add('Viagem', 'Passaporte'));
  const mine = structuredClone(here.account);
  rename('Mercado', 'Casa')(mine);
  remove('Viagem')(mine);
  const latest = await reopen();
  const merged = mergeAccounts(here.account, mine, latest.account);
  const lists = [
    ['Casa', 'Arroz', 'Lâmpada'],
    ['Viagem', 'Passaporte'],
  ];
  assert.deepEqual(view(merged), lists);
  await latest.save((account) => Object.assign(account, merged));
  assert.deepEqual(view((await reopen()).account), lists);
});

test('conta que ficou com duas listas de mesmo nome se arruma ao abrir e continua salvando', async () => {
  const { reopen, rows, write } = await openAccount((account) => {
    create('Mercado', 'Arroz')(account);
    create('Viagem', 'Mala')(account);
  });
  const [, trip] = rows('task_lists');
  write('task_lists', { ...trip, name: 'Mercado', legacy_id: null });
  const app = await reopen();
  await app.save((account) => catchUp(account, { today, now }));
  await app.save(add('Mercado', 'Café'));
  assert.deepEqual(view((await reopen()).account), [['Mercado', 'Arroz', 'Mala', 'Café']]);
});

test('lista apagada aqui e com item novo de lá: o item não se perde', async () => {
  const { reopen } = await openAccount(create('Mercado', 'Arroz'));
  const here = await reopen();
  const there = await reopen();
  await there.save((account) => addListItems(account, idOf(account, 'Mercado'), 'Leite', now));
  const mine = structuredClone(here.account);
  remove('Mercado')(mine);
  const merged = mergeAccounts(here.account, mine, (await reopen()).account);
  assert.deepEqual(view(merged), [['Mercado', 'Leite']]);
});

test('lista restaurada aparece na hora, é a mesma e continua lá ao abrir de novo', async () => {
  const restoreLast = (account) => restoreFromTrash(account, account.settings.prefs.trash.at(-1).id);
  for (const isReopened of [false, true]) {
    const { reopen } = await openAccount(create('Mercado', 'Arroz', 'Café'));
    let app = await reopen();
    const id = idOf(app.account, 'Mercado');
    await app.save(remove('Mercado'));
    if (isReopened) app = await reopen();
    await app.save((account) => assert.equal(restoreLast(account), true));
    const later = await reopen();
    for (const { account } of [app, later]) {
      assert.deepEqual(view(account), [['Mercado', 'Arroz', 'Café']]);
      assert.equal(idOf(account, 'Mercado'), id);
    }
  }
});

test('item apagado antes da lista também a traz de volta, e é a mesma', async () => {
  const { reopen } = await openAccount(create('Mercado', 'Arroz', 'Café'));
  const { account } = await reopen();
  const id = idOf(account, 'Mercado');
  removeItem('Arroz')(account);
  remove('Mercado')(account);
  restoreFromTrash(account, account.settings.prefs.trash[0].id);
  assert.deepEqual(view(account), [['Mercado', 'Arroz']]);
  assert.equal(idOf(account, 'Mercado'), id);
});

test('item apagado aqui volta para a lista que outro aparelho renomeou', async () => {
  const { reopen } = await openAccount(create('Mercado', 'Arroz', 'Café'));
  const here = await reopen();
  const there = await reopen();
  await there.save(rename('Mercado', 'Feira'));
  const mine = structuredClone(here.account);
  removeItem('Arroz')(mine);
  const merged = mergeAccounts(here.account, mine, (await reopen()).account);
  restoreFromTrash(merged, merged.settings.prefs.trash[0].id);
  assert.deepEqual(view(merged), [['Feira', 'Arroz', 'Café']]);
});

test('item novo numa lista que outro aparelho trocou por outra de mesmo nome: a conta abre e continua salvando', async () => {
  const { reopen } = await openAccount(create('Mercado', 'Arroz'));
  const here = await reopen();
  const there = await reopen();
  await there.save(remove('Mercado'), create('Mercado', 'Leite'));
  await here.save(add('Mercado', 'Pão'));
  await there.save(rename('Mercado', 'Feira'));
  const app = await reopen();
  await app.save((account) => catchUp(account, { today, now }));
  await app.save(add('Mercado', 'Ovos'));
  assert.deepEqual(view((await reopen()).account), [
    ['Feira', 'Leite'],
    ['Mercado', 'Pão', 'Ovos'],
  ]);
});

test('item apagado de uma lista antiga sai de vez, mesmo depois de outra usar o nome dela', async () => {
  const { reopen, rows } = await openAccount(create('Mercado', 'Arroz'));
  const here = await reopen();
  const there = await reopen();
  await there.save(remove('Mercado'), create('Mercado', 'Leite'));
  await here.save(add('Mercado', 'Pão\nOvos'));
  await here.save(removeItem('Pão'), removeItem('Ovos'));
  await (await reopen()).save(rename('Mercado', 'Feira'));
  const inTrash = ({ settings }) =>
    settings.prefs.trash.flatMap(({ id, records }) => records.map((record) => ({ id, ...record.value, entry: id })));
  const app = await reopen();
  const bread = inTrash(app.account).find(({ title }) => title === 'Pão');
  await app.save((account) => deleteForever(account, bread.entry));
  assert.equal(rows('task_lists').length, 2, 'nenhuma lista de sobra no banco');
  const { account } = await reopen();
  assert.deepEqual(
    inTrash(account)
      .map(({ title }) => title)
      .sort(),
    ['Arroz', 'Ovos'],
  );
});

test('item restaurado pelo app anterior sem a lista: ela volta ao abrir', async () => {
  const { reopen } = await openAccount(create('Mercado', 'Arroz'));
  const app = await reopen();
  await app.save(remove('Mercado'));
  // O app anterior devolve o item e não mexe na lista.
  await app.save((account) => {
    const [entry] = account.settings.prefs.trash.splice(0, 1);
    account.tasks.push(...entry.records.map(({ value }) => value));
  });
  const again = await reopen();
  await again.save((account) => catchUp(account, { today, now }));
  assert.deepEqual(view((await reopen()).account), [['Mercado', 'Arroz']]);
});
