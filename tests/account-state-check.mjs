import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccountState } from '../src/js/app/account-state.js';

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const setTo = (value) => (account) => {
  account.n = value;
};

/** Nuvem de mentira: guarda o que recebeu e falha quando está fora do ar. */
function cloud({ slow = 0 } = {}) {
  const calls = [];
  const self = {
    calls,
    online: true,
    reply: null,
    async save(next, previous) {
      if (slow) await new Promise((resolve) => setTimeout(resolve, slow));
      if (!self.online) throw new Error('sem internet');
      calls.push([previous.n, next.n]);
      return self.reply;
    },
  };
  return self;
}

test('grava uma vez por vez e junta o que mudou no meio', async () => {
  const { calls, save } = cloud({ slow: 5 });
  const state = createAccountState({ n: 0 }, { save });
  state.change(setTo(1));
  state.change(setTo(2));
  state.change(setTo(3));
  assert.equal(state.get().n, 3);
  assert.deepEqual([state.status().waiting, state.status().saving], [3, true]);
  // Com a máquina ocupada, cada gravação demora mais: espera acabar, até um segundo.
  for (let tries = 0; state.status().waiting && tries < 200; tries++) await settle();
  assert.deepEqual(calls, [
    [0, 1],
    [1, 3],
  ]);
  assert.deepEqual(state.status(), { waiting: 0, saving: false, failure: null });
});

test('desfazer volta na tela e no banco', async () => {
  const { calls, save } = cloud();
  const state = createAccountState({ n: 0 }, { save });
  const undo = state.change(setTo(1));
  await settle();
  undo();
  await settle();
  assert.equal(state.get().n, 0);
  assert.deepEqual(calls, [
    [0, 1],
    [1, 0],
  ]);
});

test('desfazer tira só aquela mudança e deixa o que veio depois', () => {
  const state = createAccountState({ tasks: [{ id: 'a', done: false }], water: [] });
  const undo = state.change((account) => {
    account.tasks[0].done = true;
  });
  state.change((account) => account.water.push({ id: 'copo' }));
  undo();
  assert.deepEqual(state.get(), { tasks: [{ id: 'a', done: false }], water: [{ id: 'copo' }] });
});

test('se a gravação falha, nada se perde e dá para tentar de novo', async () => {
  const server = cloud();
  server.online = false;
  const state = createAccountState({ n: 0 }, { save: server.save });
  state.change(setTo(1));
  await settle();
  assert.equal(state.status().failure.message, 'sem internet');
  assert.deepEqual([state.get().n, state.status().waiting, state.saved().n], [1, 1, 0]);
  server.online = true;
  await state.retry();
  assert.deepEqual(server.calls, [[0, 1]]);
  assert.deepEqual(state.status(), { waiting: 0, saving: false, failure: null });
});

test('se a gravação falha no meio, a conta é só do que ficou para trás', async () => {
  const state = createAccountState(
    { n: 0 },
    {
      async save(next) {
        if (next.n > 1) throw new Error('sem internet');
      },
    },
  );
  state.change(setTo(1));
  state.change(setTo(2));
  state.change(setTo(3));
  await settle();
  assert.deepEqual([state.saved().n, state.status().waiting], [1, 2]);
});

test('fazer e desfazer sem internet não deixa nada para gravar', async () => {
  const server = cloud();
  server.online = false;
  const state = createAccountState({ n: 0 }, { save: server.save });
  const undo = state.change(setTo(1));
  await settle();
  undo();
  assert.equal(state.status().waiting, 0);
  server.online = true;
  await state.retry();
  assert.deepEqual(server.calls, []);
});

test('desfazer enquanto grava conta como mudança, e sem internet continua por salvar', async () => {
  const server = cloud({ slow: 5 });
  const state = createAccountState({ n: 0 }, { save: server.save });
  const undo = state.change(setTo(1));
  undo();
  assert.deepEqual([state.get().n, state.status().waiting], [0, 2]);
  // A primeira gravação chega, e a internet cai antes da segunda.
  while (!server.calls.length) await settle();
  server.online = false;
  while (state.status().saving) await settle();
  assert.deepEqual([state.saved().n, state.status().waiting], [1, 1]);
  state.change((account) => {
    account.other = true;
  });
  assert.equal(state.status().waiting, 2);
  while (state.status().saving) await settle();
  server.online = true;
  await state.retry();
  assert.deepEqual([state.saved().n, state.saved().other, state.status().waiting], [0, true, 0]);
});

test('desfazer enquanto grava, e a gravação falhar, não deixa nada por salvar', async () => {
  const server = cloud({ slow: 5 });
  server.online = false;
  const state = createAccountState({ n: 0 }, { save: server.save });
  const undo = state.change(setTo(1));
  undo();
  while (state.status().saving) await settle();
  assert.deepEqual([state.get().n, state.status().waiting], [0, 0]);
});

test('mudança de outro aparelho entra junto com o que foi feito aqui enquanto gravava', async () => {
  const server = cloud({ slow: 5 });
  let merges = 0;
  const state = createAccountState(
    { tasks: [{ id: 'a', done: false }] },
    {
      save: server.save,
      onMerge: () => {
        merges += 1;
      },
    },
  );
  server.reply = { tasks: [{ id: 'a', done: true }, { id: 'de lá' }] };
  state.change((account) => {
    account.tasks[0].done = true;
  });
  state.change((account) => account.tasks.push({ id: 'daqui' }));
  await new Promise((resolve) => setTimeout(resolve, 7));
  server.reply = null;
  await state.retry();
  assert.deepEqual(state.get().tasks, [{ id: 'a', done: true }, { id: 'de lá' }, { id: 'daqui' }]);
  assert.deepEqual([merges, state.status().waiting, state.saved() === state.get()], [1, 0, true]);
});

test('avisa quando muda o que falta gravar', async () => {
  const seen = [];
  const { save } = cloud();
  const state = createAccountState({ n: 0 }, { save, onStatus: () => seen.push(state.status().waiting) });
  state.change(setTo(1));
  await settle();
  assert.deepEqual([seen[0], seen.at(-1)], [1, 0]);
});

test('a versão mais nova da nuvem só entra se nada mudou aqui desde a leitura', async () => {
  let merges = 0;
  const server = cloud();
  const state = createAccountState({ n: 0 }, { save: server.save, onMerge: () => (merges += 1) });
  assert.equal(state.replace({ n: 0 }, state.get()), true);
  assert.equal(merges, 0);
  assert.equal(state.replace({ n: 5 }, state.get()), true);
  assert.deepEqual([state.get().n, state.saved().n, merges], [5, 5, 1]);

  const since = state.get();
  state.change(setTo(6));
  assert.equal(state.replace({ n: 9 }, state.get()), false);
  await settle();
  assert.equal(state.status().waiting, 0);
  assert.equal(state.replace({ n: 5 }, since), false);
  assert.equal(state.get().n, 6);
});

test('conta de exemplo muda na tela e não tem o que gravar', () => {
  const state = createAccountState({ n: 0 });
  state.change(setTo(1));
  assert.deepEqual([state.get().n, state.status().waiting], [1, 0]);
});
