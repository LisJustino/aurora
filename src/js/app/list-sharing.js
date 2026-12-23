// @ts-check
// Quem está em cada lista sua e as listas que outras pessoas dividiram com você. As de outras pessoas nunca entram na
// conta: cada mudança vai direto para o banco.
import { readSharing, withItems } from '../features/planning/shared-lists.js';
import { isOffline } from '../services/account-errors.js';

const FRESH_FOR = 60_000;
// O banco escreve o motivo em frases prontas para a pessoa quando a recusa tem um destes códigos.
const EXPLAINED = new Set(['P0001', 'P0002', '22023', '42501']);

/** @typedef {ReturnType<typeof import('../services/shared-lists.js').sharedListsService>} Service */
/** @typedef {import('../features/planning/shared-lists.js').Sharing} Sharing */
/** @typedef {ReturnType<typeof createListSharing>} ListSharing */

/** @param {any} error */
export function sharingProblem(error) {
  if (isOffline()) return 'Sem internet. Listas divididas precisam dela.';
  return EXPLAINED.has(error?.code) ? error.message : 'Não deu agora. Tente de novo em instantes.';
}

/**
 * @param {{ service: Service | null, onChange: () => void, onProblem: (message: string) => void }} options
 */
export function createListSharing({ service, onChange, onProblem }) {
  /** @type {Sharing} */
  let current = { people: new Map(), theirs: [] };
  /** @type {Promise<void> | null} */
  let loading = null;
  let readAt = 0;

  function show(next) {
    current = next;
    onChange();
  }

  /** @param {{ again?: boolean }} [options] `again` lê mesmo que seja recente */
  async function load({ again = false } = {}) {
    if (!service || loading || (!again && Date.now() - readAt < FRESH_FOR)) return loading;
    loading = service
      .load()
      .then(
        (data) => {
          readAt = Date.now();
          show(readSharing(data));
        },
        (error) => console.warn('aurora: as listas divididas não abriram.', error),
      )
      .finally(() => {
        loading = null;
      });
    return loading;
  }

  /**
   * Vale na tela na hora. Se o banco recusar, a tela volta a mostrar o que ele tem.
   * @returns {Promise<{ ok: boolean, value?: any }>}
   */
  async function send(next, request) {
    const before = current;
    show(next);
    try {
      return { ok: true, value: await request() };
    } catch (error) {
      show(before);
      onProblem(sharingProblem(error));
      load({ again: true });
      return { ok: false };
    }
  }

  const changeItems = (listId, change) => ({ ...current, theirs: withItems(current.theirs, listId, change) });

  return {
    get: () => current,
    load,
    hasPeople: () => [...current.people.values()].some((people) => people.length),

    /** @param {string} listId @param {string} itemId @param {boolean} done */
    setItem: (listId, itemId, done) =>
      send(
        changeItems(listId, (items) => items.map((item) => (item.id === itemId ? { ...item, done } : item))),
        () => service?.setItem(itemId, done),
      ),

    /** @param {string} listId @param {string[]} titles */
    async addItems(listId, titles) {
      for (const title of titles) {
        const waiting = `novo:${title}`;
        const next = changeItems(listId, (items) => [...items, { id: waiting, title, done: false }]);
        const { ok, value: id } = await send(next, () => service?.addItem(listId, title));
        if (!ok) return;
        show(changeItems(listId, (items) => items.map((item) => (item.id === waiting ? { ...item, id } : item))));
      }
    },

    /** @param {string} listId @returns {Promise<boolean>} */
    async leave(listId) {
      const theirs = current.theirs.filter(({ id }) => id !== listId);
      return (await send({ ...current, theirs }, () => service?.leave(listId))).ok;
    },

    removePerson(listId, personId) {
      const others = (current.people.get(listId) || []).filter(({ id }) => id !== personId);
      const people = new Map(current.people).set(listId, others);
      return send({ ...current, people }, () => service?.removePerson(listId, personId));
    },

    /** @returns {Promise<string>} o código do convite */
    async invite(listId) {
      if (!service) throw new Error('Sem conta, não há convite.');
      return service.invite(listId);
    },

    /** @param {string} code @returns {Promise<string>} o id da lista em que a pessoa entrou */
    async accept(code) {
      if (!service) throw new Error('Sem conta, não há convite.');
      const { list_id: listId } = await service.accept(code);
      await load({ again: true });
      return listId;
    },
  };
}
