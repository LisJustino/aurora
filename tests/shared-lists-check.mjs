// Listas compartilhadas por convite: regras puras e travas de segurança da migração.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  isListInviteCode,
  listInviteFromSearch,
  listInviteLink,
  normalizeSharedLists,
  sharedWithLabel,
} from '../src/js/features/planning/shared-lists.js';

const code = 'a'.repeat(32) + '0123456789abcdef0123456789abcdef';
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

test('link e código do convite', () => {
  assert.equal(isListInviteCode(code), true);
  assert.equal(isListInviteCode('abc'), false);
  assert.equal(isListInviteCode(`${code}x`), false);
  assert.equal(listInviteLink('https://aurora.app/', code), `https://aurora.app/planejar?convite=${code}`);
  assert.equal(listInviteLink('https://aurora.app', 'ruim'), '');
  assert.equal(listInviteFromSearch(`?convite=${code}`), code);
  assert.equal(listInviteFromSearch(`?convite=${code.toUpperCase()}`), code);
  assert.equal(listInviteFromSearch('?convite=<script>'), '');
  assert.equal(listInviteFromSearch(''), '');
});

test('o que vem da nuvem é conferido antes de chegar à tela', () => {
  const data = normalizeSharedLists({
    member_of: [
      {
        list_id: uuid(1),
        name: '  Mercado da casa  ',
        color: 'red;background:url(x)',
        role: 'admin',
        owner_name: '',
        items: [
          { id: uuid(2), title: 'Leite', done: true },
          { id: 'não-é-id', title: 'Fora' },
          { id: uuid(3), title: '', done: 'sim' },
        ],
      },
      { list_id: 'x', name: 'Sem id' },
    ],
    owned: [{ list_id: uuid(4), name: 'Viagem', members: [{ member_id: uuid(5), role: 'view', name: 'Ana' }] }],
  });
  assert.equal(data.memberOf.length, 1);
  const [list] = data.memberOf;
  assert.equal(list.name, 'Mercado da casa');
  assert.equal(list.color, '#c97994');
  assert.equal(list.role, 'edit');
  assert.equal(list.ownerName, 'Alguém');
  assert.deepEqual(
    list.items.map((item) => [item.title, item.done]),
    [
      ['Leite', true],
      ['—', false],
    ],
  );
  assert.equal(data.owned.get('Viagem').members[0].role, 'view');
  assert.deepEqual(normalizeSharedLists(null), { memberOf: [], owned: new Map() });
});

test('frase de quem está na lista', () => {
  const people = (...names) => names.map((name) => ({ name }));
  assert.equal(sharedWithLabel([]), '');
  assert.equal(sharedWithLabel(people('Ana')), 'Com Ana');
  assert.equal(sharedWithLabel(people('Ana', 'Bia')), 'Com Ana e Bia');
  assert.equal(sharedWithLabel(people('Ana', 'Bia', 'Cris', 'Duda')), 'Com Ana, Bia e mais 2');
});

test('migração: membros só acessam por funções que conferem a participação', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261211120000_shared_lists.sql', import.meta.url), 'utf8');
  // As regras de leitura de task_lists e tasks não podem ser abertas para membros (o carregamento da conta
  // lê tudo o que o RLS deixa ver e regravaria a lista de outra pessoa como desta conta).
  assert.doesNotMatch(sql, /create policy [^;]*on public\.(task_lists|tasks)\b/i);
  // Toda função security definer fixa o search_path.
  const definers = sql.split(/create or replace function/i).slice(1).filter((body) => /security definer/i.test(body));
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
