// Listas divididas: o que aparece na hora, o que volta atrás quando o banco recusa e o que se diz à pessoa.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createListSharing } from '../src/js/app/list-sharing.js';

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const LIST = uuid(1);
const MINE = uuid(9);

function open(answers = {}) {
  const calls = [];
  const problems = [];
  let changes = 0;
  const data = {
    member_of: [
      {
        list_id: LIST,
        name: 'Festa',
        role: 'edit',
        owner_name: 'Bia',
        items: [{ id: uuid(2), title: 'Bolo', done: false }],
      },
    ],
    owned: [{ list_id: MINE, name: 'Mercado', members: [{ member_id: uuid(5), role: 'edit', name: 'Ana' }] }],
  };
  const service = new Proxy(
    { load: async () => structuredClone(data) },
    {
      get:
        (target, name) =>
        async (...args) => {
          calls.push([name, ...args].join(' '));
          if (answers[name]) return answers[name](...args);
          return target[name]?.(...args);
        },
    },
  );
  const sharing = createListSharing({
    service,
    onChange: () => (changes += 1),
    onProblem: (message) => problems.push(message),
  });
  const items = () => sharing.get().theirs[0]?.items.map(({ title, done }) => `${title}${done ? ' ✓' : ''}`);
  return { sharing, calls, problems, items, changes: () => changes, data };
}

test('lê uma vez e só de novo depois de um tempo ou quando pedem', async () => {
  const { sharing, calls, items } = open();
  await sharing.load();
  await sharing.load();
  assert.deepEqual(calls, ['load']);
  assert.deepEqual(items(), ['Bolo']);
  assert.equal(sharing.hasPeople(), true);
  await sharing.load({ again: true });
  assert.equal(calls.length, 2);
});

test('marcar vale na hora e vai para o banco', async () => {
  const { sharing, items, calls } = open();
  await sharing.load();
  const sent = sharing.setItem(LIST, uuid(2), true);
  assert.deepEqual(items(), ['Bolo ✓']);
  assert.equal(sharing.get().theirs[0].done, 1);
  await sent;
  assert.equal(calls.at(-1), `setItem ${uuid(2)} true`);
});

test('recusado, a tela volta ao que o banco tem e diz o motivo', async () => {
  const refuse = async () => {
    throw Object.assign(new Error('Você não pode mudar este item.'), { code: '42501' });
  };
  const { sharing, items, problems, calls } = open({ setItem: refuse });
  await sharing.load();
  await sharing.setItem(LIST, uuid(2), true);
  assert.deepEqual(items(), ['Bolo']);
  assert.deepEqual(problems, ['Você não pode mudar este item.']);
  assert.equal(calls.at(-1), 'load');
  const other = open({ leave: async () => Promise.reject(new Error('FetchError: detalhe técnico')) });
  await other.sharing.load();
  await other.sharing.leave(LIST);
  assert.deepEqual(other.problems, ['Não deu agora. Tente de novo em instantes.']);
  assert.equal(other.sharing.get().theirs.length, 1);
});

test('vários itens entram na ordem, cada um com o id do banco', async () => {
  let next = 20;
  const { sharing, items, calls } = open({ addItem: async () => uuid(next++) });
  await sharing.load();
  await sharing.addItems(LIST, ['Vela', 'Balão']);
  assert.deepEqual(items(), ['Bolo', 'Vela', 'Balão']);
  assert.deepEqual(
    sharing.get().theirs[0].items.map(({ id }) => id),
    [uuid(2), uuid(20), uuid(21)],
  );
  assert.deepEqual(calls.slice(1), [`addItem ${LIST} Vela`, `addItem ${LIST} Balão`]);
});

test('sair, tirar alguém e aceitar um convite', async () => {
  const { sharing, calls } = open({ accept: async () => ({ list_id: LIST, name: 'Festa' }) });
  await sharing.load();
  await sharing.removePerson(MINE, uuid(5));
  assert.deepEqual(sharing.get().people.get(MINE), []);
  await sharing.leave(LIST);
  assert.deepEqual(sharing.get().theirs, []);
  assert.equal(await sharing.accept('codigo'), LIST);
  assert.equal(sharing.get().theirs.length, 1, 'a lista nova já aparece');
  assert.deepEqual(calls.slice(1), [`removePerson ${MINE} ${uuid(5)}`, `leave ${LIST}`, 'accept codigo', 'load']);
});

test('sem conta ligada, nada é lido', async () => {
  const sharing = createListSharing({ service: null, onChange() {}, onProblem() {} });
  await sharing.load();
  assert.deepEqual(sharing.get().theirs, []);
  await assert.rejects(sharing.invite(MINE));
});
