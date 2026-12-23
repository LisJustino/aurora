// @ts-check
// Listas divididas por convite, pelas funções do banco. São elas que conferem quem participa de cada lista.

/** @param {any} client */
export function sharedListsService(client) {
  async function call(name, params = {}) {
    const { data, error } = await client.rpc(name, params);
    if (error) throw error;
    return data;
  }

  return {
    load: () => call('load_shared_lists'),
    /** O código aparece só desta vez: o banco guarda o hash. @returns {Promise<string>} */
    invite: (listId) => call('create_list_invite', { p_list_id: listId, p_role: 'edit' }),
    /** @returns {Promise<{ list_id: string, name: string }>} */
    accept: (code) => call('accept_list_invite', { p_code: code }),
    /** @returns {Promise<string>} o id do item */
    addItem: (listId, title) => call('shared_list_add_item', { p_list_id: listId, p_title: title }),
    setItem: (itemId, done) => call('shared_list_set_item', { p_task_id: itemId, p_done: done }),
    leave: (listId) => call('leave_shared_list', { p_list_id: listId }),
    removePerson: (listId, personId) => call('remove_list_member', { p_list_id: listId, p_member_id: personId }),
  };
}
