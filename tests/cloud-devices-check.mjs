// Dois aparelhos na mesma conta, cada um mexendo ao acaso sem ver o outro, com a limpeza do banco no meio.
// Toda gravação entra, a conta sempre abre, nada some ao recarregar, cada lista aparece uma vez e nenhum lançamento fica
// sem a conta dele. A mesma rodada sorteia sempre as mesmas coisas: o erro diz qual foi e o que aconteceu nela.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleAccount } from '../src/js/app/sample-account.js';
import { createCloudAccount } from '../src/js/data/cloud-account.js';
import { RelationalAccountStore } from '../src/js/data/relational-account-store.js';
import { catchUp } from '../src/js/features/account/catch-up.js';
import { addEntry, removeEntries, updateEntry } from '../src/js/features/finance/entry.js';
import { accountIdsOf } from '../src/js/features/finance/kept-balance.js';
import {
  accountInUse,
  removeAccount,
  removeFixed,
  removeGoal,
  saveAccount,
} from '../src/js/features/finance/wallet.js';
import { toggleHabitDay } from '../src/js/features/habits/days.js';
import { removeHabit } from '../src/js/features/habits/edit-habit.js';
import { addStep, removeStep, removeTask, renameTask } from '../src/js/features/planning/edit-task.js';
import { addList, addListItems, listNameProblem, removeList, renameList } from '../src/js/features/planning/lists.js';
import { deleteForever, emptyTrash, restoreFromTrash } from '../src/js/features/trash/restore.js';
import { fakeDatabase } from './support/fake-database.mjs';

const ROUNDS = 60;
const STEPS = 16;
const userId = '11111111-1111-4111-8111-111111111111';
const today = '2026-12-22';
const now = new Date(2026, 11, 22, 15);
const context = { today, now, withNext: false };
const entry = { type: 'out', cents: 1500, title: 'Sorteado', category: 'Lazer', date: today, times: 1, monthly: false };

const trashOf = ({ settings }) => settings.prefs.trash || [];
const withList = (name, act) => (account) => listNameProblem(account, name) || act(account, name);

/** `some` sorteia um da lista e passa adiante. Lista vazia não faz nada. */
const ACTIONS = {
  lançamento: (account, some) =>
    some(account.finance.accounts, ({ id }) => addEntry(account, { ...entry, accountId: id }, context)),
  transferência: (account, some) =>
    some(account.finance.accounts, ({ id, type }) => {
      const to = account.finance.accounts.find((other) => other.id !== id);
      if (!to || type === 'credit') return;
      addEntry(account, { ...entry, type: 'tr', title: '', accountId: id, toAccountId: to.id }, context);
    }),
  'conta fixa': (account, some) =>
    some(account.finance.accounts, ({ id }) => addEntry(account, { ...entry, accountId: id, monthly: true }, context)),
  'muda lançamento': (account, some) =>
    some(account.finance.tx, (tx) => tx.type === 'tr' || updateEntry(account, tx.id, { ...tx, ...entry }, context)),
  'apaga lançamento': (account, some) => some(account.finance.tx, ({ id }) => removeEntries(account, id, context)),
  'conta nova': (account) => saveAccount(account, '', { name: 'Outra', type: 'checking', cents: 5000 }, context),
  'apaga conta': (account, some) =>
    some(account.finance.accounts, ({ id }) => accountInUse(account, id) || removeAccount(account, id, now)),
  'apaga conta fixa': (account, some) => some(account.finance.recurring, ({ id }) => removeFixed(account, id, context)),
  'apaga objetivo': (account, some) => some(account.finance.goals, ({ id }) => removeGoal(account, id, now)),
  'muda tarefa': (account, some) => some(account.tasks, (task) => renameTask(task, 'Outro nome')),
  'apaga tarefa': (account, some) => some(account.tasks, (task) => removeTask(account, task, now)),
  'passo novo': (account, some) => some(account.tasks, (task) => addStep(task, 'Passo')),
  'tira passo': (account, some) =>
    some(account.tasks, (task) => some(task.subtasks || [], ({ id }) => removeStep(task, id))),
  'marca hábito': (account, some) => some(account.habits, ({ id }) => toggleHabitDay(account, id, today, context)),
  'apaga hábito': (account, some) => some(account.habits, (habit) => removeHabit(account, habit, now)),
  'lista nova': withList('Casa', addList),
  'item de lista': (account, some) =>
    some(account.settings.lists, ({ id }) => addListItems(account, id, 'Pão\nLeite', now)),
  'muda lista': withList('Viagem', (account, name) => renameList(account, account.settings.lists[0]?.id, name)),
  'apaga lista': (account, some) => some(account.settings.lists, ({ id }) => removeList(account, id, now)),
  restaura: (account, some) => some(trashOf(account), ({ id }) => restoreFromTrash(account, id)),
  'apaga de vez': (account, some) => some(trashOf(account), ({ id }) => deleteForever(account, id)),
  'esvazia a lixeira': (account) => emptyTrash(account, true),
};

function randomFrom(seed) {
  let state = seed * 7919;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** O que usa uma conta que não está valendo. */
function withoutAccount({ finance: { accounts, tx, recurring, goals } }) {
  const live = new Set(accounts.map(({ id }) => id));
  return [...tx, ...recurring, ...goals].filter((record) => accountIdsOf(record).some((id) => !live.has(id)));
}

const livingIn = ({ tasks, habits, finance, settings }) =>
  [tasks, habits, finance.accounts, finance.tx, finance.recurring, finance.goals, settings.lists]
    .flat()
    .map(({ id }) => id);

async function play(round, story) {
  const random = randomFrom(round);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const some = (list, act) => list.length && act(pick(list));
  const database = fakeDatabase({ userId });
  const seed = new RelationalAccountStore(database, userId);
  await seed.load();
  await seed.save(sampleAccount(today).account);
  let saves = 0;
  const load = async () => {
    const cloud = createCloudAccount({ client: database, userId, includeCycle: true });
    return { cloud, account: await cloud.open(), seen: saves };
  };
  /** Como o app: ao abrir, põe a conta em dia e grava o que mudou. */
  const open = async () => {
    const device = await load();
    const next = structuredClone(device.account);
    if (!catchUp(next, context)) return device;
    device.account = await device.cloud.save(next, device.account);
    device.seen = ++saves;
    return device;
  };
  const devices = [await open(), await open()];
  for (let step = 0; step < STEPS; step++) {
    if (random() < 0.4) {
      database.purge();
      story.push('limpeza');
    }
    const which = random() < 0.5 ? 0 : 1;
    if (random() < 0.15) {
      devices[which] = await open();
      story.push(`${which + 1} abriu de novo`);
      assert.deepEqual(withoutAccount(devices[which].account), [], 'sem conta ao abrir');
    }
    const device = devices[which];
    const name = pick(Object.keys(ACTIONS));
    story.push(`${which + 1} ${name}`);
    const next = structuredClone(device.account);
    ACTIONS[name](next, some);
    const wasCurrent = device.seen === saves;
    device.account = await device.cloud.save(next, device.account);
    saves += 1;
    const reloaded = new Set(livingIn((await load()).account));
    // O aparelho que ainda não viu o que o outro apagou mostra coisas que já saíram.
    if (!wasCurrent && device.account === next) continue;
    device.seen = saves;
    assert.deepEqual(withoutAccount(device.account), [], 'sem conta na tela');
    assert.deepEqual(
      livingIn(device.account).filter((id) => !reloaded.has(id)),
      [],
      'sumiu ao recarregar',
    );
  }
}

test('dois aparelhos ao acaso: tudo é gravado, a conta sempre abre e nada some ao recarregar', async () => {
  for (let round = 1; round <= ROUNDS; round++) {
    const story = [];
    await play(round, story).catch((error) => {
      throw new Error(`rodada ${round}: ${story.join(', ')}`, { cause: error });
    });
  }
});
