// A lixeira em cima do banco: apagar, gravar, abrir de novo e restaurar tem que dar no mesmo lugar.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import { sampleAccount } from '../src/js/app/sample-account.js';
import { RelationalAccountStore } from '../src/js/data/relational-account-store.js';
import { buildBackup, readBackup, restoreBackup } from '../src/js/features/backup/backup-file.js';
import { moveToTrash } from '../src/js/features/trash/move.js';
import { restoreFromTrash } from '../src/js/features/trash/restore.js';
import { fakeDatabase } from './support/fake-database.mjs';

const today = '2026-12-22';
const now = new Date(2026, 11, 22, 15, 30);
const userId = '11111111-1111-4111-8111-111111111111';
const taskOf = (account, id) => account.tasks.find((task) => task.id === id);
const habitOf = (account, id) => account.habits.find((habit) => habit.id === id);

async function openAccount(prepare = () => {}) {
  const database = fakeDatabase({ userId });
  const { account } = sampleAccount(today);
  prepare(account);
  const open = async () => {
    const store = new RelationalAccountStore(database, userId);
    return { store, account: await store.load() };
  };
  await (await open()).store.save(account);
  /** Muda, grava e abre de novo, como quem recarrega a página. */
  const change = async (mutate = () => {}) => {
    const { store, account: before } = await open();
    const next = structuredClone(before);
    mutate(next);
    await store.save(next, before);
    return (await open()).account;
  };
  return { database, change };
}

test('o que já tinha saído da tarefa ou do hábito não volta com a restauração', async () => {
  const { change } = await openAccount((account) => {
    taskOf(account, 'casa').tags = ['fica', 'sai'];
  });
  const before = await change((account) => {
    taskOf(account, 'casa').tags = ['fica'];
    taskOf(account, 'casa').subtasks.pop();
    habitOf(account, 'ler').completions.pop();
  });
  const inTrash = await change((account) => {
    moveToTrash(account, { label: 'Tarefa: casa', collection: 'tasks', ids: ['casa'], now });
    moveToTrash(account, { label: 'Hábito: ler', collection: 'habits', ids: ['ler'], now });
  });
  assert.equal(taskOf(inTrash, 'casa'), undefined);
  const after = await change((account) => {
    for (const { id } of [...account.settings.prefs.trash]) assert.equal(restoreFromTrash(account, id), true);
  });
  assert.deepEqual(taskOf(after, 'casa'), taskOf(before, 'casa'));
  assert.deepEqual(habitOf(after, 'ler'), habitOf(before, 'ler'));
});

test('toda tabela que guarda a data de apagado entra na limpeza diária do banco', async () => {
  const folder = new URL('../supabase/migrations/', import.meta.url);
  const files = (await readdir(folder)).sort();
  const migrations = await Promise.all(files.map((file) => readFile(new URL(file, folder), 'utf8')));
  const [, purge] = migrations
    .findLast((text) => text.includes('function public.purge_deleted_records'))
    .split('function public.purge_deleted_records');
  const tables = [...new RelationalAccountStore({}, userId).rowVersions.keys()];
  const neverDeleted = ['profiles', 'user_settings'];
  const forgotten = tables.filter(
    (table) => !neverDeleted.includes(table) && !new RegExp(`\\b${table}\\b`).test(purge),
  );
  assert.deepEqual(forgotten, []);
});

test('limite de categoria e dia do Ciclo criados de novo não somem por causa do antigo na lixeira', async () => {
  const entry = (collection, key, value) => ({
    id: `antigo-${collection}`,
    label: key,
    deletedAt: now.getTime(),
    records: [{ collection, key, index: 0, value }],
  });
  const { change } = await openAccount((account) => {
    account.finance.budgets = { Mercado: { cents: 90000 } };
    account.cycleLog = { '2026-12-15': { flow: 'light' } };
    account.settings.prefs.trash = [
      entry('finance.budgets', 'Mercado', { cents: 50000 }),
      entry('cycleLog', '2026-12-15', { flow: 'heavy' }),
    ];
  });
  const account = await change();
  assert.equal(account.finance.budgets.Mercado?.cents, 90000);
  assert.equal(account.cycleLog['2026-12-15']?.flow, 'light');
  assert.deepEqual(account.settings.prefs.trash, []);
});

test('o que o backup trouxe de volta fica, mesmo que ainda estivesse na lixeira', async () => {
  const { change } = await openAccount();
  const before = await change();
  const removed = { tasks: 'casa', habits: 'ler', 'finance.tx': 'mercado', 'finance.goals': 'viagem' };
  const inTrash = await change((account) => {
    for (const [collection, id] of Object.entries(removed))
      moveToTrash(account, { label: id, collection, ids: [id], now });
  });
  assert.equal(inTrash.settings.prefs.trash.length, 4);
  const { parts } = readBackup(buildBackup(before, now));
  const after = await change((account) =>
    restoreBackup(account, parts, { areas: ['tasks', 'habits', 'finance'], mode: 'merge' }),
  );
  assert.ok(taskOf(after, 'casa') && habitOf(after, 'ler'));
  assert.ok(after.finance.tx.some(({ id }) => id === 'mercado') && after.finance.goals.length);
  assert.deepEqual(after.settings.prefs.trash, []);
});

test('item da lixeira que já saiu de vez do banco não impede a conta de abrir', async () => {
  const { database, change } = await openAccount();
  database.write('trash_records', {
    id: '22222222-2222-4222-8222-222222222222',
    entry_legacy_id: 'solto',
    collection: 'finance.tx',
    record_key: 'sumiu',
    record_index: 0,
    label: 'Lançamento: Sumiu',
    entity_table: 'finance_transactions',
    entity_id: '33333333-3333-4333-8333-333333333333',
    removed_at: now.toISOString(),
  });
  const account = await change((draft) => {
    taskOf(draft, 'casa').title = 'Outro nome';
  });
  assert.equal(taskOf(account, 'casa').title, 'Outro nome');
  assert.deepEqual(account.settings.prefs.trash, []);
});
