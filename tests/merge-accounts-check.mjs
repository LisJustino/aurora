// Dois aparelhos partiram da mesma conta e mudaram coisas diferentes. Nada pode sumir na junção.
import assert from 'node:assert/strict';
import test from 'node:test';
import { isSame, mergeAccounts } from '../src/js/data/merge-accounts.js';

const task = (id, extra) => ({ id, title: id, done: false, dueDate: '2026-12-22', ...extra });
const account = (extra) => ({
  settings: { profile: { name: 'Marina' }, areas: { habits: true }, prefs: { trash: [] } },
  tasks: [task('a'), task('b')],
  habits: [{ id: 'ler', name: 'Ler', completions: ['2026-12-20'] }],
  water: [],
  finance: { accounts: [], tx: [], budgets: {}, goals: [], recurring: [] },
  cycle: [],
  cycleLog: {},
  ...extra,
});
const change = (original, mutate) => {
  const copy = structuredClone(original);
  mutate(copy);
  return copy;
};
const ids = (list) => list.map(({ id }) => id);

test('quem não mudou nada fica com a versão do outro, sem cópia', () => {
  const base = account();
  const other = change(base, (next) => next.tasks.push(task('c')));
  assert.equal(mergeAccounts(base, base, other), other);
  assert.equal(mergeAccounts(base, other, base), other);
  assert.equal(mergeAccounts(base, other, structuredClone(base)), other);
});

test('itens diferentes entram juntos', () => {
  const base = account();
  const mine = change(base, (next) => {
    next.tasks[0].done = true;
    next.tasks.push(task('daqui'));
  });
  const theirs = change(base, (next) => {
    next.tasks[1].title = 'b novo';
    next.tasks.push(task('de lá'));
  });
  const merged = mergeAccounts(base, mine, theirs);
  assert.deepEqual(ids(merged.tasks), ['a', 'b', 'de lá', 'daqui']);
  assert.equal(merged.tasks[0].done, true);
  assert.equal(merged.tasks[1].title, 'b novo');
});

test('no mesmo item, cada campo segue quem mexeu nele, e no mesmo campo vale o daqui', () => {
  const base = account();
  const mine = change(base, (next) => Object.assign(next.tasks[0], { done: true, dueDate: '2026-12-23' }));
  const theirs = change(base, (next) => Object.assign(next.tasks[0], { title: 'nome de lá', dueDate: '2026-12-30' }));
  assert.deepEqual(mergeAccounts(base, mine, theirs).tasks[0], {
    id: 'a',
    title: 'nome de lá',
    done: true,
    dueDate: '2026-12-23',
  });
});

test('campo tirado aqui continua tirado', () => {
  const base = account({ tasks: [task('a', { time: '18:00' })] });
  const mine = change(base, (next) => delete next.tasks[0].time);
  const theirs = change(base, (next) => Object.assign(next.tasks[0], { title: 'outro nome', time: '19:00' }));
  const [merged] = mergeAccounts(base, mine, theirs).tasks;
  assert.deepEqual(merged, { id: 'a', title: 'outro nome', done: false, dueDate: '2026-12-22' });
});

test('apagado de um lado some, a não ser que o outro lado tenha mexido nele', () => {
  const base = account();
  const without = (id) =>
    change(base, (next) => {
      next.tasks = next.tasks.filter((item) => item.id !== id);
    });
  const finish = (id) => (next) => {
    next.tasks.find((item) => item.id === id).done = true;
  };
  assert.deepEqual(ids(mergeAccounts(base, change(base, finish('b')), without('a')).tasks), ['b']);
  assert.deepEqual(ids(mergeAccounts(base, without('a'), change(base, finish('b'))).tasks), ['b']);
  assert.deepEqual(ids(mergeAccounts(base, change(base, finish('a')), without('a')).tasks), ['b', 'a']);
  assert.deepEqual(ids(mergeAccounts(base, without('a'), change(base, finish('a'))).tasks), ['a', 'b']);
});

test('dia do Ciclo apagado aqui some, a não ser que lá tenham mexido nele', () => {
  const base = account({ cycleLog: { '2026-12-20': { flow: 'light' }, '2026-12-21': { flow: 'light' } } });
  const mine = change(base, (next) => {
    next.cycleLog = {};
  });
  const theirs = change(base, (next) => {
    next.cycleLog['2026-12-20'].note = 'cólica';
  });
  assert.deepEqual(mergeAccounts(base, mine, theirs).cycleLog, { '2026-12-20': { flow: 'light', note: 'cólica' } });
});

test('o que foi para a lixeira fica na lixeira', () => {
  const base = account({ cycleLog: { '2026-12-20': { flow: 'light' } } });
  const theirs = change(base, (next) => {
    const [removed] = next.tasks.splice(0, 1);
    const day = next.cycleLog['2026-12-20'];
    delete next.cycleLog['2026-12-20'];
    next.settings.prefs.trash.push({
      id: 'lixo',
      label: 'Tarefa: a',
      records: [
        { collection: 'tasks', key: 'a', index: 0, value: removed },
        { collection: 'cycleLog', key: '2026-12-20', index: 0, value: day },
      ],
    });
  });
  const mine = change(base, (next) => {
    next.tasks[0].done = true;
    next.cycleLog['2026-12-20'].note = 'cólica';
  });
  const merged = mergeAccounts(base, mine, theirs);
  assert.deepEqual(ids(merged.tasks), ['b']);
  assert.deepEqual(merged.cycleLog, {});
  assert.equal(merged.settings.prefs.trash.length, 1);
});

test('dias marcados nos dois aparelhos se somam, em ordem', () => {
  const base = account();
  const mark = (...days) =>
    change(base, (next) => {
      next.habits[0].completions = days;
    });
  assert.deepEqual(
    mergeAccounts(base, mark('2026-12-18', '2026-12-20', '2026-12-22'), mark('2026-12-19', '2026-12-20', '2026-12-21'))
      .habits[0].completions,
    ['2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22'],
  );
  assert.deepEqual(mergeAccounts(base, mark(), mark('2026-12-20', '2026-12-21')).habits[0].completions, ['2026-12-21']);
});

test('lista sem identidade não é misturada: vale a daqui', () => {
  const withRules = (rules) => account({ settings: { prefs: { trash: [], rules } } });
  const merged = mergeAccounts(
    withRules([{ match: 'uber' }]),
    withRules([{ match: 'uber' }, { match: 'mercado' }]),
    withRules([{ match: 'uber' }, { match: 'luz' }]),
  );
  assert.deepEqual(merged.settings.prefs.rules, [{ match: 'uber' }, { match: 'mercado' }]);
});

test('valores e limites de categoria mudados em lugares diferentes ficam os dois', () => {
  const base = account({ finance: { accounts: [], tx: [], budgets: { Mercado: { cents: 80000 } }, goals: [] } });
  const mine = change(base, (next) => {
    next.finance.budgets.Lazer = { cents: 20000 };
  });
  const theirs = change(base, (next) => {
    next.finance.budgets.Mercado.cents = 90000;
  });
  assert.deepEqual(mergeAccounts(base, mine, theirs).finance.budgets, {
    Mercado: { cents: 90000 },
    Lazer: { cents: 20000 },
  });
});

test('a junção não altera nenhuma das três versões', () => {
  const base = account();
  const mine = change(base, (next) => next.tasks.push(task('daqui')));
  const theirs = change(base, (next) => next.tasks.push(task('de lá')));
  const before = structuredClone([base, mine, theirs]);
  mergeAccounts(base, mine, theirs).tasks.push(task('depois'));
  assert.deepEqual([base, mine, theirs], before);
});

test('igualdade olha o conteúdo, não a ordem das chaves, e ausente é igual a indefinido', () => {
  assert.equal(isSame({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 }), true);
  assert.equal(isSame({ a: 1, sample: undefined }, { a: 1 }), true);
  assert.equal(isSame([1, 2], [2, 1]), false);
  assert.equal(isSame({ a: null }, {}), false);
});
