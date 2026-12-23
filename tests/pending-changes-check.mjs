import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeAccounts } from '../src/js/data/merge-accounts.js';
import { createPendingChanges, KEEP_DAYS, PENDING_KEY } from '../src/js/data/pending-changes.js';

const URL = 'https://abc.supabase.co';

function memory({ connected = true } = {}) {
  const items = new Map(connected ? [['sb-abc-auth-token', '{}']] : []);
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: (key) => items.delete(key),
  };
}

const account = () => ({
  tasks: [{ id: 'a', title: 'Mercado' }],
  cycle: [{ start: '2026-12-01' }],
  settings: { prefs: { cycleGoal: 'pregnancy', trash: [] } },
});

const changed = () => {
  const next = account();
  next.tasks.push({ id: 'b', title: 'Dentista' });
  next.cycle.push({ start: '2026-12-23' });
  return next;
};

test('guarda só o que mudou, sem nada do Ciclo', () => {
  const storage = memory();
  assert.equal(createPendingChanges('u1', { storage, url: URL }).keep({ base: account(), mine: changed() }), false);
  const kept = JSON.parse(storage.getItem(PENDING_KEY));
  assert.deepEqual(Object.keys(kept.mine), ['tasks']);
  assert.ok(!storage.getItem(PENDING_KEY).includes('2026-12-23'));
});

test('avisa que ficou tudo guardado quando nada é do Ciclo', () => {
  const mine = account();
  mine.tasks.push({ id: 'b', title: 'Dentista' });
  assert.equal(createPendingChanges('u1', { storage: memory(), url: URL }).keep({ base: account(), mine }), true);
});

test('sem manter conectado, não guarda', () => {
  const storage = memory({ connected: false });
  assert.equal(createPendingChanges('u1', { storage, url: URL }).keep({ base: account(), mine: changed() }), false);
  assert.equal(storage.getItem(PENDING_KEY), null);
});

test('volta junto com o que mudou em outro aparelho', () => {
  const storage = memory();
  createPendingChanges('u1', { storage, url: URL }).keep({ base: account(), mine: changed() });
  const { base, mine } = createPendingChanges('u1', { storage, url: URL }).read();
  const latest = account();
  latest.tasks.push({ id: 'c', title: 'Aluguel' });
  const merged = mergeAccounts({ ...latest, ...base }, { ...latest, ...mine }, latest);
  assert.deepEqual(merged.tasks.map(({ id }) => id).sort(), ['a', 'b', 'c']);
  assert.deepEqual(merged.cycle, latest.cycle);
});

test('outra pessoa ou prazo vencido apagam o guardado', () => {
  for (const reader of [{ user: 'u2' }, { user: 'u1', now: () => (KEEP_DAYS + 1) * 86_400_000 }]) {
    const storage = memory();
    createPendingChanges('u1', { storage, url: URL, now: () => 0 }).keep({ base: account(), mine: changed() });
    assert.equal(createPendingChanges(reader.user, { storage, url: URL, now: reader.now ?? (() => 0) }).read(), null);
    assert.equal(storage.getItem(PENDING_KEY), null);
  }
});

test('salvar apaga o que esta aba guardou, não o de outra', () => {
  const storage = memory();
  const first = createPendingChanges('u1', { storage, url: URL });
  first.keep({ base: account(), mine: changed() });
  createPendingChanges('u1', { storage, url: URL }).settle();
  assert.ok(storage.getItem(PENDING_KEY));
  first.settle();
  assert.equal(storage.getItem(PENDING_KEY), null);
});
