// @ts-check
// Por onde começar, para quem ainda não escreveu nada. Cada coisa sai da lista quando é feita.

/** @typedef {'write' | 'habit' | 'account'} FirstMove */

/** @param {any} account @returns {FirstMove[]} vazio para quem já escreveu a primeira tarefa */
export function firstMoves({ tasks, habits, finance, settings: { areas } }) {
  if (tasks.length) return [];
  return [
    'write',
    ...(areas.habits === true && !habits.length ? /** @type {const} */ (['habit']) : []),
    ...(areas.finances === true && !finance.accounts.length ? /** @type {const} */ (['account']) : []),
  ];
}
