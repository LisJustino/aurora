import assert from 'node:assert/strict';
import { sampleAccount } from '../src/js/app/sample-account.js';
import { moveToTrash } from '../src/js/features/trash/move.js';
import { dropExpiredTrash, emptyTrash, restoreFromTrash, trashItems } from '../src/js/features/trash/restore.js';

const NOW = new Date('2026-12-23T10:00:00');
const DAY = 86_400_000;
const { account } = sampleAccount('2026-12-23');
const entry = (id, collection, value, index = 0, deletedAt = NOW.getTime()) => ({
  id,
  label: 'Tarefa: Uma coisa',
  deletedAt,
  records: [{ collection, key: value.id, index, value }],
});

// A tarefa volta para o mesmo lugar da lista.
const before = structuredClone(account.tasks);
const [task] = account.tasks.splice(1, 1);
account.settings.prefs.trash = [entry('um', 'tasks', task, 1)];
assert.equal(restoreFromTrash(account, 'um'), true);
assert.deepEqual(account.tasks, before);
assert.equal(account.settings.prefs.trash.length, 0);

// Já existe um igual: nada muda e o item continua na lixeira.
account.settings.prefs.trash = [entry('dois', 'tasks', task)];
assert.equal(restoreFromTrash(account, 'dois'), false);
assert.deepEqual([account.tasks.length, account.settings.prefs.trash.length], [before.length, 1]);

// Apagado, criado de novo e apagado outra vez: fica uma vez só, com o prazo do último.
account.tasks = [{ id: 'a' }];
account.settings.prefs.trash = [
  {
    ...entry('antes', 'tasks', { id: 'a' }, 0, NOW.getTime() - 20 * DAY),
    records: ['a', 'b'].map((key, index) => ({ collection: 'tasks', key, index, value: { id: key } })),
  },
  entry('so-ele', 'tasks', { id: 'a' }, 0, NOW.getTime() - 10 * DAY),
];
moveToTrash(account, { label: 'Tarefa: Uma coisa', collection: 'tasks', ids: ['a'], now: NOW });
assert.deepEqual(
  account.settings.prefs.trash.map(({ deletedAt, records }) => [deletedAt, records.map(({ key }) => key).join()]),
  [
    [NOW.getTime() - 20 * DAY, 'b'],
    [NOW.getTime(), 'a'],
  ],
);
account.tasks = before;

// 30 dias depois, sai. Um dia antes, ainda dá para trazer.
account.settings.prefs.trash = [
  entry('velho', 'tasks', { id: 'a' }, 0, NOW.getTime() - 30 * DAY),
  entry('quase', 'tasks', { id: 'b' }, 0, NOW.getTime() - 29 * DAY),
];
assert.deepEqual(
  trashItems(account, { now: NOW, hasCycle: true }).map(({ id, daysLeft }) => [id, daysLeft]),
  [['quase', 1]],
);
assert.equal(dropExpiredTrash(account, NOW), true);
assert.equal(dropExpiredTrash(account, NOW), false);

// Sem a autorização do Ciclo, o que é dele não aparece nem é apagado junto.
account.settings.prefs.trash = [entry('ciclo', 'cycleLog', { id: '2026-12-01' }), entry('outra', 'tasks', { id: 'c' })];
assert.deepEqual(
  trashItems(account, { now: NOW, hasCycle: false }).map(({ id }) => id),
  ['outra'],
);
emptyTrash(account, false);
assert.deepEqual(
  account.settings.prefs.trash.map(({ id }) => id),
  ['ciclo'],
);
console.log('Lixeira: volta no lugar, não duplica e respeita os 30 dias.');
