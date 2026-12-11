import assert from 'node:assert/strict';
import { clearOfflinePending, readOfflinePending, writeOfflinePending } from '../src/js/data/offline-queue.js';

// Node.js não possui IndexedDB nativo: valida o contrato de fallback em memória, isolamento por usuário e normalização.
assert.equal(await readOfflinePending(''), null);
assert.equal(await readOfflinePending('user-a'), null);

const saved = await writeOfflinePending('user-a', {
  snapshot: { tasks: [{ id: 't1', title: 'Pagar conta', done: true }], habits: [] },
  slices: ['tasks', 'tasks', ''],
  count: 2,
  baseSlices: { tasks: [{ id: 't1', title: 'Pagar conta', done: false }] },
});
assert.equal(saved, true);

const readA = await readOfflinePending('user-a');
assert.ok(readA);
assert.equal(readA.userId, 'user-a');
assert.deepEqual(readA.slices, ['tasks']);
assert.equal(readA.count, 2);
assert.equal(readA.snapshot.tasks[0].title, 'Pagar conta');
assert.equal(readA.baseSlices.tasks[0].done, false);

// Isolamento entre contas
assert.equal(await readOfflinePending('user-b'), null);

// Limpeza após sincronização / logout
await clearOfflinePending('user-a');
assert.equal(await readOfflinePending('user-a'), null);

// Política de Privacidade: a fila vive só na memória. Nada de IndexedDB, e a cópia que versões antigas
// deixaram no aparelho é apagada.
{
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/js/data/offline-queue.js', import.meta.url), 'utf8');
  assert.ok(!source.includes('indexedDB.open'), 'a fila offline não pode abrir banco no aparelho');
  assert.ok(!/\.put\(/.test(source), 'a fila offline não pode gravar no aparelho');
  assert.ok(source.includes("deleteDatabase(LEGACY_DB_NAME)"), 'a cópia antiga precisa ser apagada');
}

// Regressão de Persist.flush() e loadAccountData(): falha transitória não reverte S
// nem perde edições seguintes, e conflito offline não sobrescreve dados mais novos da nuvem.
globalThis.window = {
  location: { pathname: '/inicio', search: '', hash: '', href: 'http://localhost/inicio' },
  scrollY: 0,
  innerWidth: 1280,
  addEventListener() {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
};
globalThis.location = globalThis.window.location;
globalThis.document = {
  documentElement: {
    dataset: {},
    style: { setProperty() {}, removeProperty() {} },
    classList: { toggle() {}, add() {}, remove() {} },
    hasAttribute: () => false,
    setAttribute() {},
    removeAttribute() {},
  },
  body: { appendChild() {}, classList: { toggle() {}, add() {}, remove() {} } },
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: () => ({
    id: '',
    className: '',
    setAttribute() {},
    querySelector: () => ({ hidden: false, style: {}, addEventListener() {} }),
    remove() {},
  }),
};
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
globalThis.requestAnimationFrame = () => 0;
Object.defineProperty(globalThis, 'navigator', {
  value: { onLine: true },
  configurable: true,
});

const { Persist, loadAccountData } = await import('../src/js/app/persistence.js');
const state = await import('../src/js/app/state.js');
const { setS, defaults, syncState, ui } = state;

// Cenário A: erro transitório (503) mantém S + grava backup offline; 2ª edição carrega ambas no retry.
const initial = defaults();
setS(JSON.parse(JSON.stringify(initial)));
Persist.userId = 'user-persist-test';
Persist.confirmedState = JSON.parse(JSON.stringify(initial));
Persist.offlineQueuedCount = 0;
Persist.offlineQueuedSlices.clear();
let saveAttempts = 0;
let lastSavedSnapshot = null;
Persist.store = {
  rawTables: null,
  async load() {
    return JSON.parse(JSON.stringify(initial));
  },
  async save(snapshot) {
    saveAttempts += 1;
    if (saveAttempts === 1) throw new Error('503 Service Unavailable');
    lastSavedSnapshot = JSON.parse(JSON.stringify(snapshot));
  },
};

state.S.tasks.push({ id: 'task-1', title: 'Primeira tarefa', done: false, createdAt: 1 });
Persist.save('tasks');
await Persist.inFlight;
assert.equal(state.S.tasks.length, 1, 'Falha transitória não deve reverter S');
assert.ok(Persist.pendingSnapshot, 'pendingSnapshot deve permanecer preenchido');
assert.equal(syncState.failed.has('account'), true);
const backupAfter503 = await readOfflinePending('user-persist-test');
assert.equal(backupAfter503?.snapshot.tasks.length, 1, 'Falha transitória deve salvar backup offline');

// Segunda edição sobre o estado preservado -> retry envia AMBAS as tarefas.
state.S.tasks.push({ id: 'task-2', title: 'Segunda tarefa', done: false, createdAt: 2 });
Persist.save('tasks');
await Persist.inFlight;
assert.equal(lastSavedSnapshot?.tasks.length, 2, 'Segunda gravação deve enviar ambas as edições');
assert.equal(syncState.failed.size, 0);
assert.equal(await readOfflinePending('user-persist-test'), null);

// Cenário B: conflito offline em loadAccountData() preserva a nuvem e expõe ui.offlineConflict sem apagar a fila.
const baseTask = { id: 'task-base', title: 'Original', done: false, createdAt: 1 };
const offlineTask = { id: 'task-offline', title: 'Editada offline', done: false, createdAt: 2 };
const cloudTask = { id: 'task-cloud', title: 'Editada no notebook', done: false, createdAt: 3 };
await writeOfflinePending('user-persist-test', {
  snapshot: { ...defaults(), tasks: [baseTask, offlineTask] },
  slices: ['tasks'],
  count: 1,
  baseSlices: { tasks: [baseTask] },
});
Persist.store.load = async () => ({ ...defaults(), tasks: [baseTask, cloudTask] });
await loadAccountData();
assert.deepEqual(
  state.S.tasks.map((t) => t.id),
  ['task-base', 'task-cloud'],
  'Conflito offline não deve sobrescrever dados mais novos da nuvem',
);
assert.ok(ui.offlineConflict, 'Conflito offline deve ficar acessível em ui.offlineConflict');
assert.deepEqual(ui.offlineConflict.slices, ['tasks']);
assert.ok(await readOfflinePending('user-persist-test'), 'Fila offline conflitante não deve ser apagada silenciosamente');

// Cenário C: conflito de versão em flush() guarda a cópia local em ui.offlineConflict.
const initialC = defaults();
setS(JSON.parse(JSON.stringify(initialC)));
Persist.userId = 'user-persist-test';
Persist.confirmedState = JSON.parse(JSON.stringify(initialC));
Persist.offlineQueuedCount = 0;
Persist.offlineQueuedSlices.clear();
Persist.store = {
  rawTables: null,
  async load() {
    return JSON.parse(JSON.stringify(initialC));
  },
  async save() {
    const error = new Error('version_conflict: a conta mudou em outro dispositivo');
    error.code = 'version_conflict';
    throw error;
  },
};
state.S.tasks.push({ id: 'task-local', title: 'Editada neste aparelho', done: false, createdAt: 4 });
Persist.offlineQueuedSlices.add('tasks');
Persist.save('tasks');
await Persist.inFlight;
assert.deepEqual(state.S.tasks, [], 'Conflito de versão mantém os dados da nuvem');
assert.ok(ui.offlineConflict, 'Conflito de versão deve guardar a cópia local em ui.offlineConflict');
assert.deepEqual(ui.offlineConflict.slices, ['tasks']);
assert.equal(ui.offlineConflict.snapshot.tasks[0].title, 'Editada neste aparelho');
assert.equal(await readOfflinePending('user-persist-test'), null, 'Fila offline é limpa no conflito de versão');

await Persist.wipe();
state.toastController.clear();
assert.equal(ui.offlineConflict, null);
assert.equal(await readOfflinePending('user-persist-test'), null);

console.log('offline-queue-check: ok');
