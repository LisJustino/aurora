// As funções de lista dividida do banco, com as mesmas recusas de 20261211120000_shared_lists.sql.
import { randomBytes, randomUUID } from 'node:crypto';

const WEEK = 7 * 24 * 60 * 60_000;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const refusal = (code, message) => Object.assign(new Error(message), { code });

/** @param {any[]} users contas do servidor de mentira, cada uma com o seu `database` */
export function fakeSharedLists(users) {
  const invites = new Map();
  /** @type {{ list: string, member: string, role: string }[]} */
  let members = [];

  const isAlive = (row) => row && !row.deleted_at;
  const nameOf = (user, fallback) => user?.database.rows('profiles')[0].preferred_name || fallback;
  const ownerOf = (listId) =>
    users.find((user) => user.database.rows('task_lists').some((row) => row.id === listId && isAlive(row)));
  const listOf = (listId) =>
    ownerOf(listId)
      ?.database.rows('task_lists')
      .find((row) => row.id === listId);
  const itemsOf = (listId) =>
    ownerOf(listId)
      .database.rows('tasks')
      .filter((task) => task.list_id === listId && isAlive(task))
      .sort((a, b) => Number(a.is_completed) - Number(b.is_completed) || a.sort_order - b.sort_order);
  const roleOf = (listId, user) =>
    ownerOf(listId) === user
      ? 'owner'
      : listOf(listId) && members.find(({ list, member }) => list === listId && member === user.id)?.role;
  const listOfItem = (taskId) => {
    for (const { database } of users) {
      const task = database.rows('tasks').find(({ id }) => id === taskId);
      if (isAlive(task)) return task.list_id;
    }
    return null;
  };

  const functions = {
    create_list_invite({ p_list_id: listId, p_role: role }, caller) {
      if (!UUID.test(listId)) throw refusal('22P02', `invalid input syntax for type uuid: "${listId}"`);
      if (!['edit', 'view'].includes(role)) throw refusal('22023', 'Papel de convite inválido.');
      if (ownerOf(listId) !== caller) throw refusal('P0002', 'Lista não encontrada. Espere ela ser salva na nuvem.');
      const code = randomBytes(32).toString('hex');
      invites.set(code, { listId, role, expires: Date.now() + WEEK, used: false });
      return code;
    },
    accept_list_invite({ p_code: code }, caller) {
      if (!/^[0-9a-f]{64}$/.test(code)) throw refusal('22023', 'Convite inválido.');
      const invite = invites.get(code);
      if (!invite || invite.used || invite.expires <= Date.now())
        throw refusal('P0002', 'Este convite já foi usado ou expirou. Peça um novo.');
      if (ownerOf(invite.listId) === caller) throw refusal('P0001', 'Esta lista já é sua.');
      if (!listOf(invite.listId)) throw refusal('P0002', 'Esta lista não existe mais.');
      members = members.filter(({ list, member }) => list !== invite.listId || member !== caller.id);
      members.push({ list: invite.listId, member: caller.id, role: invite.role });
      invite.used = true;
      return { list_id: invite.listId, name: listOf(invite.listId).name, role: invite.role };
    },
    load_shared_lists(_args, caller) {
      const mine = members.filter(({ list, member }) => member === caller.id && listOf(list));
      const owned = caller.database.rows('task_lists').filter(isAlive);
      return {
        member_of: mine.map(({ list, role }) => ({
          list_id: list,
          name: listOf(list).name,
          color: listOf(list).color,
          role,
          owner_name: nameOf(ownerOf(list), 'Alguém'),
          items: itemsOf(list).map((task) => ({ id: task.id, title: task.title, done: task.is_completed })),
        })),
        owned: owned
          .filter(({ id }) => members.some(({ list }) => list === id))
          .map(({ id, name }) => ({
            list_id: id,
            name,
            members: members
              .filter(({ list }) => list === id)
              .map(({ member, role }) => ({
                member_id: member,
                role,
                name: nameOf(
                  users.find((user) => user.id === member),
                  'Pessoa convidada',
                ),
              })),
          })),
      };
    },
    shared_list_add_item({ p_list_id: listId, p_title: title }, caller) {
      if (roleOf(listId, caller) !== 'edit') throw refusal('42501', 'Você não pode mudar esta lista.');
      const id = randomUUID();
      const last = Math.max(-1, ...itemsOf(listId).map((task) => task.sort_order));
      const task_created_at = new Date().toISOString();
      ownerOf(listId).database.write('tasks', {
        id,
        title: title.trim(),
        list_id: listId,
        sort_order: last + 1,
        task_created_at,
      });
      return id;
    },
    shared_list_set_item({ p_task_id: taskId, p_done: done }, caller) {
      const listId = listOfItem(taskId);
      if (!listId || roleOf(listId, caller) !== 'edit') throw refusal('42501', 'Você não pode mudar este item.');
      const { database } = ownerOf(listId);
      const task = database.rows('tasks').find(({ id }) => id === taskId);
      database.write('tasks', { ...task, is_completed: done, completed_at: done ? new Date().toISOString() : null });
      return null;
    },
    leave_shared_list({ p_list_id: listId }, caller) {
      members = members.filter(({ list, member }) => list !== listId || member !== caller.id);
      return null;
    },
    remove_list_member({ p_list_id: listId, p_member_id: memberId }, caller) {
      const before = members.length;
      if (ownerOf(listId) === caller)
        members = members.filter(({ list, member }) => list !== listId || member !== memberId);
      if (members.length === before) throw refusal('P0002', 'Pessoa não encontrada nesta lista.');
      return null;
    },
  };

  return {
    has: (name) => name in functions,
    /** @returns {{ data: any, error: { code: string, message: string } | null }} */
    call(name, args, caller) {
      try {
        return { data: functions[name](args, caller), error: null };
      } catch (error) {
        if (!error.code) throw error;
        return { data: null, error: { code: error.code, message: error.message } };
      }
    },
  };
}
