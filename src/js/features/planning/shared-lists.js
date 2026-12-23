// @ts-check
// Listas divididas por convite: o link, o código e o que vem do banco, conferido campo a campo.
import { isPlainObject } from '../../core/data-integrity.js';
import { listsOf } from './lists.js';

const INVITE_PARAM = 'convite';
const CODE = /^[0-9a-f]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MOST = { lists: 100, items: 500, people: 20 };
const LENGTH = { list: 30, item: 500, person: 60 };

/**
 * @typedef {{ id: string, name: string, canEdit: boolean }} ListPerson
 * @typedef {import('./lists.js').List & { owner: string, canEdit: boolean, people: ListPerson[] }} ShownList
 *   `owner` é o nome de quem dividiu, vazio nas suas
 * @typedef {{ people: Map<string, ListPerson[]>, theirs: ShownList[] }} Sharing `people` é pelo id das suas listas
 */

/** @param {unknown} value */
export const isInviteCode = (value) => typeof value === 'string' && CODE.test(value);

/** @param {string} origin @param {string} code */
export const inviteLink = (origin, code) => `${origin}/planejar?${INVITE_PARAM}=${code}`;

/** O endereço sem o convite e, separado, o código dele. Código que não vale vira vazio. */
export function splitInvite(href) {
  const url = new URL(href);
  const code = (url.searchParams.get(INVITE_PARAM) || '').toLowerCase();
  const hasInvite = url.searchParams.has(INVITE_PARAM);
  url.searchParams.delete(INVITE_PARAM);
  return { hasInvite, code: isInviteCode(code) ? code : '', path: `${url.pathname}${url.search}` };
}

const text = (value, max, fallback) => (typeof value === 'string' && value.trim().slice(0, max)) || fallback;
const records = (value, idField, most) =>
  (Array.isArray(value) ? value : [])
    .filter((record) => isPlainObject(record) && UUID.test(String(record[idField])))
    .slice(0, most);
const canEdit = (role) => role !== 'view';

/** @returns {ShownList} */
function readTheirs({ list_id: id, name, role, owner_name: owner, items: rows }) {
  const items = records(rows, 'id', MOST.items).map((item) => ({
    id: String(item.id),
    title: text(item.title, LENGTH.item, 'Sem nome'),
    done: item.done === true,
  }));
  return {
    id: String(id),
    name: text(name, LENGTH.list, 'Lista'),
    items,
    done: items.filter(({ done }) => done).length,
    owner: text(owner, LENGTH.person, 'Alguém'),
    canEdit: canEdit(role),
    people: [],
  };
}

/** @param {any} data o que `load_shared_lists` devolve @returns {Sharing} */
export function readSharing(data) {
  const { member_of: memberOf, owned } = isPlainObject(data) ? data : {};
  return {
    theirs: records(memberOf, 'list_id', MOST.lists).map(readTheirs),
    people: new Map(
      records(owned, 'list_id', MOST.lists).map((list) => [
        String(list.list_id),
        records(list.members, 'member_id', MOST.people).map((person) => ({
          id: String(person.member_id),
          name: text(person.name, LENGTH.person, 'Pessoa convidada'),
          canEdit: canEdit(person.role),
        })),
      ]),
    ),
  };
}

/** As suas listas e, depois, as que outras pessoas dividiram. @param {any} account @param {Sharing} sharing @returns {ShownList[]} */
export const shownLists = (account, { people, theirs }) => [
  ...listsOf(account).map((list) => ({ ...list, owner: '', canEdit: true, people: people.get(list.id) || [] })),
  ...theirs,
];

/** Troca a lista de alguém por outra versão dela, com a conta de feitos em dia. */
export const withItems = (lists, id, change) =>
  lists.map((list) => {
    if (list.id !== id) return list;
    const items = change(list.items);
    return { ...list, items, done: items.filter(({ done }) => done).length };
  });
