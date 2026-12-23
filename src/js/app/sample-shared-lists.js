// @ts-check
// Quem divide listas na conta de exemplo. Responde como o banco, só na memória.
import { newId } from '../utils/ids.js';
import { SAMPLE_MARKET } from './sample-account.js';

const ONLY_REAL = 'Isto é um exemplo. O convite funciona na sua conta.';

/** @returns {import('./list-sharing.js').Service} */
export function sampleSharedLists() {
  const party = {
    list_id: newId(),
    name: 'Festa da Bia',
    role: 'edit',
    owner_name: 'Bia',
    items: ['Bolo', 'Velas', 'Copos'].map((title, index) => ({ id: newId(), title, done: index === 0 })),
  };
  let memberOf = [party];
  let members = [{ member_id: newId(), role: 'edit', name: 'Ana' }];
  const refuse = async () => {
    throw Object.assign(new Error(ONLY_REAL), { code: 'P0001' });
  };

  return {
    load: async () => ({ member_of: memberOf, owned: [{ list_id: SAMPLE_MARKET, name: 'Mercado', members }] }),
    invite: refuse,
    accept: refuse,
    async addItem(_listId, title) {
      const id = newId();
      party.items.push({ id, title, done: false });
      return id;
    },
    async setItem(itemId, done) {
      party.items = party.items.map((item) => (item.id === itemId ? { ...item, done } : item));
    },
    async leave() {
      memberOf = [];
    },
    async removePerson(_listId, personId) {
      members = members.filter(({ member_id: id }) => id !== personId);
    },
  };
}
