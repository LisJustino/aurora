// @ts-check
// Listas da conta. O item é uma tarefa que diz o nome da lista. A lista tem identidade própria: ela muda de nome sem
// deixar de ser a mesma no banco, e quem foi convidado continua dentro.
// As funções que mudam alteram a conta recebida; quem chama passa uma cópia.
import { isDay } from '../../utils/dates.js';
import { newId } from '../../utils/ids.js';
import { moveToTrash } from '../trash/move.js';

export const LIST_LIMITS = Object.freeze({ lists: 60, name: 30, item: 120, atOnce: 100 });
// Cor de antes. O banco exige uma, e o app anterior ainda mostra.
const COLOR = '#c97994';

/** Sugestões da tela vazia, com o que costuma entrar em cada uma. */
export const LIST_STARTERS = Object.freeze({
  Mercado: ['Arroz', 'Feijão', 'Café', 'Ovos', 'Banana'],
  Viagem: ['Comprar as passagens', 'Reservar o hotel', 'Separar os documentos'],
  Livros: [],
  Presentes: [],
  Farmácia: ['Protetor solar', 'Escova de dentes', 'Remédio de dor de cabeça'],
  Casa: ['Trocar a lâmpada', 'Lavar as cortinas', 'Revisar o chuveiro'],
});

export const LIST_ICONS = Object.freeze([
  ['basket', 'Cesta'],
  ['house-door', 'Casa'],
  ['airplane', 'Avião'],
  ['book', 'Livro'],
  ['gift', 'Presente'],
  ['cup-hot', 'Xícara'],
  ['heart', 'Coração'],
  ['capsule', 'Remédio'],
  ['briefcase', 'Maleta'],
  ['wallet', 'Carteira'],
  ['car-front', 'Carro'],
  ['lightbulb', 'Lâmpada'],
]);
export const STARTER_ICONS = Object.freeze({
  Mercado: 'basket',
  Viagem: 'airplane',
  Livros: 'book',
  Presentes: 'gift',
  Farmácia: 'capsule',
  Casa: 'house-door',
});

/**
 * @typedef {{ id: string, title: string, done: boolean, date?: string, icon?: string }} ListItem
 * @typedef {{ id: string, name: string, icon?: string, items: ListItem[], done: number }} List
 */

const tidy = (text) =>
  String(text || '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();
const capitalize = (text) => text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1);
const nameKey = (name) => tidy(name).toLocaleLowerCase('pt-BR');
const isListIcon = (value) => LIST_ICONS.some(([key]) => key === value);
const recordsOf = (account) => account.settings?.lists || [];
const recordOf = (account, id) => recordsOf(account).find((list) => list.id === id);
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.createdAt ?? 0) - (b.createdAt ?? 0);
const itemsOf = (account, name) => account.tasks.filter((task) => task.list === name).sort(byOrder);

/** @returns {List[]} */
export function listsOf(account) {
  const { listIcons = {}, itemIcons = {} } = account.settings?.prefs || {};
  const itemOf = ({ id, title, done, dueDate }) => ({
    id,
    title,
    done: done === true,
    ...(dueDate && { date: dueDate }),
    ...(isListIcon(itemIcons[id]) && { icon: itemIcons[id] }),
  });
  return recordsOf(account).map(({ id, name }) => {
    const items = itemsOf(account, name).map(itemOf);
    const icon = isListIcon(listIcons[id]) ? listIcons[id] : '';
    return { id, name, ...(icon && { icon }), items, done: items.filter((item) => item.done).length };
  });
}

const listNamed = (account, name) => recordsOf(account).find((list) => nameKey(list.name) === nameKey(name));

/**
 * O que impede o nome de valer. Vazio quando está tudo certo.
 * @param {any} account
 * @param {string} name
 * @param {string} [id] a lista que já tem esse nome não atrapalha a si mesma
 */
export function listNameProblem(account, name, id = '') {
  if (!tidy(name)) return 'A lista precisa de um nome.';
  if (tidy(name).length > LIST_LIMITS.name) return `O nome cabe em ${LIST_LIMITS.name} letras.`;
  const other = listNamed(account, name);
  if (other && other.id !== id) return `Você já tem a lista ${other.name}.`;
  return !id && recordsOf(account).length >= LIST_LIMITS.lists ? `São até ${LIST_LIMITS.lists} listas.` : '';
}

/** @returns {{ id: string, name: string }} */
export function addList(account, name) {
  const list = { id: newId(), name: capitalize(tidy(name)), color: COLOR };
  account.settings.lists = [...recordsOf(account), list];
  return list;
}

/** Sem ícone, a lista mostra o sol do quanto já foi. */
export function setListIcon(account, id, icon) {
  setIcon(account, 'listIcons', id, icon);
}

function setIcon(account, key, id, icon) {
  const { prefs } = account.settings;
  const { [id]: _previous, ...others } = prefs[key] || {};
  prefs[key] = isListIcon(icon) ? { ...others, [id]: icon } : others;
}

export function setListItemIcon(account, itemId, icon) {
  setIcon(account, 'itemIcons', itemId, icon);
}

/** Dia vazio tira a data. */
export function setListItemDate(account, itemId, day) {
  const task = account.tasks.find(({ id }) => id === itemId);
  if (task && (!day || isDay(day))) task.dueDate = day || null;
}

/** O item também muda na lixeira: restaurado, ele volta para a lista com o nome de agora. */
export function renameList(account, id, name) {
  const list = recordOf(account, id);
  const next = tidy(name);
  if (!list || list.name === next) return;
  const trashed = (account.settings.prefs.trash || []).flatMap((entry) => entry.records || []);
  for (const task of [...account.tasks, ...trashed.map((record) => record.value)])
    if (task?.list === list.name) task.list = next;
  list.name = next;
}

/** Um nome livre a partir do que já existe: "Mercado 2". */
function freeName(account, name) {
  for (let number = 2; ; number++) {
    const next = `${name.slice(0, LIST_LIMITS.name - String(number).length - 1).trimEnd()} ${number}`;
    if (!listNamed(account, next)) return next;
  }
}

/**
 * Uma lista igual, com tudo por marcar. Dia marcado não vem: ele era da outra.
 * @param {any} account @param {string} id @param {Date} now
 * @returns {string} o id da nova, vazio quando já são listas demais
 */
export function duplicateList(account, id, now) {
  const list = recordOf(account, id);
  if (!list || recordsOf(account).length >= LIST_LIMITS.lists) return '';
  const { listIcons = {}, itemIcons = {} } = account.settings.prefs;
  const copy = addList(account, freeName(account, list.name.replace(/ \d+$/, '')));
  setListIcon(account, copy.id, listIcons[id]);
  itemsOf(account, list.name).forEach((task, index) => {
    const itemId = newId();
    account.tasks.push({
      id: itemId,
      title: task.title,
      done: false,
      dueDate: null,
      priority: 'normal',
      createdAt: now.getTime() + index,
      order: index,
      focusSeconds: 0,
      list: copy.name,
    });
    setListItemIcon(account, itemId, itemIcons[task.id]);
  });
  return copy.id;
}

/** Leva o item para o fim de outra lista. */
export function sendListItem(account, itemId, listId) {
  const task = account.tasks.find(({ id }) => id === itemId);
  const list = recordOf(account, listId);
  if (!task || !list || task.list === list.name) return;
  task.order = (itemsOf(account, list.name).at(-1)?.order ?? -1) + 1;
  task.list = list.name;
}

// A quantidade fica no próprio nome, "Ovos x12", para aparecer também a quem recebeu a lista por convite.
const COUNT = /\s+x(\d{1,3})$/i;
export const MOST_ITEMS = 999;

/** @param {string} title @returns {number} um, quando o nome não diz */
export const itemCount = (title) => Math.max(1, Number(COUNT.exec(title)?.[1] || 1));

export function setItemCount(account, itemId, count) {
  const task = account.tasks.find(({ id }) => id === itemId);
  if (!task) return;
  const suffix = count > 1 ? ` x${Math.min(MOST_ITEMS, count)}` : '';
  task.title = `${task.title.replace(COUNT, '').slice(0, LIST_LIMITS.item - suffix.length)}${suffix}`;
}

/** @param {any} account @param {string} id @param {Date} now */
export function removeList(account, id, now) {
  const list = recordOf(account, id);
  if (!list) return;
  const ids = itemsOf(account, list.name).map((task) => task.id);
  moveToTrash(account, { label: `Lista: ${list.name}`, collection: 'tasks', ids, now });
  account.settings.lists = recordsOf(account).filter((other) => other !== list);
  setListIcon(account, id, '');
}

/**
 * O item que sai da lixeira traz a lista dele. É a mesma de antes, e quem foi convidado continua dentro.
 * @param {any} account
 * @param {{ value: any, listId?: string }} record como a lixeira guarda. O item já está de volta na conta
 */
export function returnList(account, { value: task, listId }) {
  if (!task.list || recordsOf(account).some((list) => list.name === task.list)) return;
  const renamed = recordOf(account, listId);
  if (renamed) task.list = renamed.name;
  else account.settings.lists = [...recordsOf(account), { id: listId || newId(), name: task.list, color: COLOR }];
}

/** Uma linha é um item. Marcador e número do começo saem. @param {string} text @returns {string[]} */
export const readItems = (text) =>
  String(text || '')
    .split(/\r?\n/)
    .map((line) => tidy(line).replace(/^(?:[-*•]\s+|\d+[.)]\s+)/, ''))
    .filter(Boolean)
    .slice(0, LIST_LIMITS.atOnce)
    .map((line) => capitalize(line).slice(0, LIST_LIMITS.item));

/**
 * @param {any} account
 * @param {string} id
 * @param {string} text um item, ou vários em linhas separadas
 * @param {Date} now
 * @returns {number} quantos entraram
 */
export function addListItems(account, id, text, now) {
  const list = recordOf(account, id);
  if (!list) return 0;
  const last = itemsOf(account, list.name).at(-1)?.order ?? -1;
  const lines = readItems(text);
  lines.forEach((title, index) =>
    account.tasks.push({
      id: newId(),
      title,
      done: false,
      dueDate: null,
      priority: 'normal',
      createdAt: now.getTime() + index,
      order: last + 1 + index,
      focusSeconds: 0,
      list: list.name,
    }),
  );
  return lines.length;
}

/** @param {any} account @param {string} itemId @param {Date} now */
export function toggleListItem(account, itemId, now) {
  const task = account.tasks.find(({ id }) => id === itemId);
  if (!task) return;
  task.done = !task.done;
  if (task.done) task.doneAt = now.toISOString();
  else delete task.doneAt;
}

/** Nome apagado por inteiro não vale: para tirar o item existe o botão. */
export function renameListItem(account, itemId, title) {
  const task = account.tasks.find(({ id }) => id === itemId);
  const next = tidy(title).slice(0, LIST_LIMITS.item);
  if (task && next) task.title = next;
}

/** @param {any} account @param {string} itemId @param {Date} now */
export function removeListItem(account, itemId, now) {
  const task = account.tasks.find(({ id }) => id === itemId);
  if (task) moveToTrash(account, { label: `Item de lista: ${task.title}`, collection: 'tasks', ids: [itemId], now });
}

/** Leva o item para a posição `to` da lista. */
export function moveListItem(account, id, itemId, to) {
  const list = recordOf(account, id);
  if (!list) return;
  const items = itemsOf(account, list.name);
  const from = items.findIndex((task) => task.id === itemId);
  if (from < 0) return;
  items.splice(to, 0, ...items.splice(from, 1));
  items.forEach((task, index) => {
    task.order = index;
  });
}

const isUntouched = (next, before) => next.length === before.length && next.every((item, at) => item === before[at]);

/**
 * Deixa cada item com a sua lista: nome repetido vira uma só, item com o nome antigo acompanha a lista que mudou de
 * nome, e item que ficou sem lista a traz de volta.
 * @param {any} account
 * @param {any[]} [versions] outras versões da conta, que sabem os nomes antigos
 * @returns {any} a mesma conta, se nada precisou mudar
 */
export function settleLists(account, versions = []) {
  if (!account.tasks) return account;
  const current = recordsOf(account);
  const lists = new Map();
  for (const list of current) if (!lists.has(list.name)) lists.set(list.name, list);
  const newNameOf = (name) => {
    const known = versions.flatMap(recordsOf).find((list) => list.name === name);
    return known && current.find((list) => list.id === known.id)?.name;
  };
  const tasks = account.tasks.map((task) => {
    if (!task.list || lists.has(task.list)) return task;
    const name = newNameOf(task.list);
    if (name) return { ...task, list: name };
    lists.set(task.list, { id: newId(), name: task.list, color: COLOR });
    return task;
  });
  const settled = [...lists.values()];
  if (isUntouched(settled, current) && isUntouched(tasks, account.tasks)) return account;
  return { ...account, tasks, settings: { ...account.settings, lists: settled } };
}
