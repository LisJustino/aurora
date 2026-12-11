import assert from 'node:assert/strict';

// Concluir tarefa com repetição cria a próxima ocorrência na data certa, e o
// desfazer do aviso remove a próxima e reabre a original. O caminho do toggle
// é o mais enrolado do app (animação, aviso, repetição), então o teste trava
// o comportamento sem tocar na animação: a linha não existe aqui, o teste
// roda com a rota fora do Início e sem movimento reduzido.
globalThis.window = {
  location: { pathname: '/planejar', search: '', hash: '', href: 'http://localhost/planejar' },
  scrollY: 0,
  scrollX: 0,
  innerWidth: 1280,
  addEventListener() {},
  removeEventListener() {},
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
};
globalThis.location = globalThis.window.location;
globalThis.history = { replaceState() {}, pushState() {} };
const makeEl = () => ({
  id: '',
  className: '',
  style: {},
  dataset: {},
  classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
  setAttribute() {},
  removeAttribute() {},
  hasAttribute: () => false,
  addEventListener() {},
  removeEventListener() {},
  appendChild() {},
  remove() {},
  querySelector: () => ({ hidden: false, style: {}, addEventListener() {}, classList: { add() {}, remove() {} } }),
  querySelectorAll: () => [],
});
globalThis.document = {
  documentElement: makeEl(),
  body: makeEl(),
  activeElement: null,
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: () => makeEl(),
  addEventListener() {},
};
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
globalThis.requestAnimationFrame = () => 0;
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });

const { PLANNING_ACTIONS } = await import('../src/js/app/actions-planning.js');
const state = await import('../src/js/app/state.js');
const { setS, defaults, ui } = state;
const { today } = await import('../src/js/utils/dates.js');
const { nextDue } = await import('../src/js/features/planning/recurrence.js');

setS(JSON.parse(JSON.stringify(defaults())));
ui.preview = true; // não grava de verdade, só valida o caminho
ui.route = 'planejar';

// Semanal, vencendo hoje: concluir cria a próxima para daqui a 7 dias.
const due = today();
state.S.tasks.push({
  id: 'task-weekly',
  title: 'Regar as plantas',
  done: false,
  dueDate: due,
  repeat: 'week',
  priority: 'normal',
  createdAt: Date.now(),
});
PLANNING_ACTIONS.toggle({ dataset: { id: 'task-weekly' } });

const original = state.S.tasks.find((task) => task.id === 'task-weekly');
assert.ok(original.done, 'A tarefa original deve ficar concluída');
assert.ok(original.doneAt, 'A tarefa original deve guardar quando foi concluída');
const next = state.S.tasks.filter((task) => task.id !== 'task-weekly');
assert.equal(next.length, 1, 'Concluir deve criar só a próxima ocorrência');
assert.equal(next[0].done, false);
assert.equal(next[0].dueDate, nextDue(due, 'week'), 'A próxima ocorrência é daqui a 7 dias');
assert.equal(next[0].title, 'Regar as plantas');
assert.ok(ui.toast?.undo, 'O aviso deve oferecer o desfazer');

// Desfazer: remove a próxima e reabre a original.
ui.toast.undo();
assert.equal(state.S.tasks.length, 1, 'Desfazer deve remover a próxima ocorrência');
assert.equal(state.S.tasks[0].done, false, 'Desfazer deve reabrir a original');
assert.equal(state.S.tasks[0].doneAt, undefined);

// Sem repetição: concluir não cria próxima ocorrência.
state.S.tasks.push({
  id: 'task-once',
  title: 'Ligar para a dentista',
  done: false,
  dueDate: due,
  repeat: 'none',
  priority: 'normal',
  createdAt: Date.now(),
});
PLANNING_ACTIONS.toggle({ dataset: { id: 'task-once' } });
assert.equal(state.S.tasks.length, 2, 'Sem repetição não nasce próxima ocorrência');
assert.equal(state.S.tasks.find((task) => task.id === 'task-once').done, true);

state.toastController.clear(); // cancela o temporizador do aviso
console.log('toggle-repeat-check: ok');
