// Listas compartilhadas por convite: regras puras e travas de segurança da migração.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { addList, addListItems } from '../src/js/features/planning/lists.js';
import {
  inviteLink,
  isInviteCode,
  readSharing,
  shownLists,
  splitInvite,
  withItems,
} from '../src/js/features/planning/shared-lists.js';

const code = 'a'.repeat(32) + '0123456789abcdef0123456789abcdef';
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

test('o convite vai no endereço de Planejar e sai dele ao abrir', () => {
  assert.deepEqual([code, 'abc', `${code}x`, null].map(isInviteCode), [true, false, false, false]);
  const link = inviteLink('https://aurora.app', code);
  assert.equal(link, `https://aurora.app/planejar?convite=${code}`);
  assert.deepEqual(splitInvite(link), { hasInvite: true, code, path: '/planejar' });
  assert.deepEqual(splitInvite(`https://aurora.app/planejar?tela=ano&convite=${code.toUpperCase()}`), {
    hasInvite: true,
    code,
    path: '/planejar?tela=ano',
  });
  assert.deepEqual(splitInvite('https://aurora.app/planejar?convite=<script>'), {
    hasInvite: true,
    code: '',
    path: '/planejar',
  });
  assert.equal(splitInvite('https://aurora.app/inicio').hasInvite, false);
});

test('o que vem do banco é conferido antes de chegar à tela', () => {
  const { theirs, people } = readSharing({
    member_of: [
      {
        list_id: uuid(1),
        name: '  Mercado da casa  ',
        role: 'admin',
        owner_name: '',
        items: [
          { id: uuid(2), title: 'Leite', done: true },
          { id: 'não-é-id', title: 'Fora' },
          { id: uuid(3), title: '', done: 'sim' },
        ],
      },
      { list_id: uuid(6), name: 'Só olhar', role: 'view', owner_name: 'Bia' },
      { list_id: 'x', name: 'Sem id' },
    ],
    owned: [{ list_id: uuid(4), name: 'Viagem', members: [{ member_id: uuid(5), role: 'view', name: 'Ana' }] }],
  });
  assert.deepEqual(theirs, [
    {
      id: uuid(1),
      name: 'Mercado da casa',
      owner: 'Alguém',
      canEdit: true,
      people: [],
      done: 1,
      items: [
        { id: uuid(2), title: 'Leite', done: true },
        { id: uuid(3), title: 'Sem nome', done: false },
      ],
    },
    { id: uuid(6), name: 'Só olhar', owner: 'Bia', canEdit: false, people: [], done: 0, items: [] },
  ]);
  assert.deepEqual([...people], [[uuid(4), [{ id: uuid(5), name: 'Ana', canEdit: false }]]]);
  assert.deepEqual(readSharing(null), { theirs: [], people: new Map() });
});

test('as suas vêm antes, com quem está nelas, e as dos outros depois', () => {
  const account = { tasks: [], settings: { lists: [], prefs: {} } };
  const { id } = addList(account, 'Mercado');
  addListItems(account, id, 'Café', new Date());
  addList(account, 'Viagem');
  const sharing = {
    people: new Map([[id, [{ id: uuid(5), name: 'Ana', canEdit: true }]]]),
    theirs: [{ id: uuid(1), name: 'Festa', items: [], done: 0, owner: 'Bia', canEdit: true, people: [] }],
  };
  assert.deepEqual(
    shownLists(account, sharing).map(({ name, owner, people }) => [name, owner, people.length]),
    [
      ['Mercado', '', 1],
      ['Viagem', '', 0],
      ['Festa', 'Bia', 0],
    ],
  );
  const [changed, same] = withItems([sharing.theirs[0], { id: 'outra' }], uuid(1), () => [
    { id: 'a', title: 'Bolo', done: true },
  ]);
  assert.deepEqual([changed.done, changed.items.length, same], [1, 1, { id: 'outra' }]);
});

test('migração: membros só acessam por funções que conferem a participação', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261211120000_shared_lists.sql', import.meta.url), 'utf8');
  // As regras de leitura de task_lists e tasks não podem ser abertas para membros (o carregamento da conta
  // lê tudo o que o RLS deixa ver e regravaria a lista de outra pessoa como desta conta).
  assert.doesNotMatch(sql, /create policy [^;]*on public\.(task_lists|tasks)\b/i);
  // Toda função security definer fixa o search_path.
  const definers = sql
    .split(/create or replace function/i)
    .slice(1)
    .filter((body) => /security definer/i.test(body));
  assert.ok(definers.length >= 8);
  for (const body of definers) assert.match(body, /set search_path = ''/);
  // Papel ausente nunca libera escrita (comparação com nulo).
  assert.doesNotMatch(sql, /if public\.shared_list_role\(/);
  assert.match(sql, /coalesce\(public\.shared_list_role\(p_list_id, caller\), ''\) <> 'edit'/);
  // O código do convite nunca fica guardado, só o hash.
  assert.doesNotMatch(sql, /insert into public\.list_invites \([^)]*\bcode\b(?!_hash)/);
  // Ninguém sem sessão chama as funções; membros não escrevem direto nas tabelas novas.
  assert.match(sql, /revoke all on function %s from public, anon/);
  assert.match(sql, /revoke insert, update, delete on public\.list_members from authenticated/);
  assert.match(sql, /revoke insert, update, delete on public\.list_invites from authenticated/);
  // O perfil se liga à pessoa por user_id (profiles.id é outra coisa).
  assert.doesNotMatch(sql, /profiles p on p\.id\b/);
  assert.match(sql, /profiles p on p\.user_id = l\.user_id/);
  assert.match(sql, /profiles p on p\.user_id = m\.member_id/);
  // A marca que mantém a dona como dona do item só vale dentro da transação.
  assert.match(sql, /set_config\('aurora\.shared_list_write', 'on', true\)/);
});
