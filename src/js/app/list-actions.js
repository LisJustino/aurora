import { joinListQuantity, splitListQuantity } from '../features/planning/list-sections.js';
import {
  isSimpleListItem,
  normalizeSimpleListName,
  SIMPLE_LIST_LIMITS,
  simpleListNameKey,
} from '../features/planning/simple-lists.js';

import {
  createTrashRecord,
  moveRecordsToTrash,
  restoreTrashEntry,
  saveSlicesWithRollback,
  snapshotSlices,
} from './persistence.js';
import { render } from './render.js';
import { findTask, toast } from './samples-backup.js';
import { S, ui } from './state.js';

export const findSimpleList = (name) =>
  S.settings.lists?.find((list) => simpleListNameKey(list.name) === simpleListNameKey(name));

// Apaga um item de lista mandando para a lixeira, com opção de desfazer.
export function deleteListItem(task) {
  const index = S.tasks.indexOf(task);
  if (index < 0) return;
  const entry = moveRecordsToTrash(
    `Item de lista: ${task.title}`,
    [createTrashRecord('tasks', task.id, index, task)],
    ['tasks'],
    () => {
      S.tasks.splice(index, 1);
    },
  );
  if (!entry) return;
  render();
  toast('Item apagado.', 'action', () => restoreTrashEntry(entry.id));
}

// Edição direta do item (nome ou observação), salva quando o campo perde o foco.
export function saveListItemField(input) {
  const task = findTask(input.dataset.id);
  if (!task || !isSimpleListItem(task)) return;
  const field = input.dataset.listItemField;
  let value = input.value.trim().replace(/\s+/g, ' ');
  // O texto e a quantidade aparecem em campos separados, mas ficam juntos no título do item.
  if (field === 'qty') {
    const { name, qty } = splitListQuantity(task.title);
    if (value === qty) return;
    const snapshot = snapshotSlices(['tasks']);
    task.title = joinListQuantity(name, value).slice(0, SIMPLE_LIST_LIMITS.item);
    saveSlicesWithRollback(['tasks'], snapshot, true, 'a quantidade do item');
    return;
  }
  if (field === 'title' && value) value = joinListQuantity(value, splitListQuantity(task.title).qty);
  if (field === 'title') {
    const shownName = splitListQuantity(task.title).name;
    if (!value) {
      // Título apagado sem querer: volta o antigo. Apagar é só pelo botão de excluir.
      input.value = shownName;
      return;
    }
    if (value.length > SIMPLE_LIST_LIMITS.item) {
      input.value = shownName;
      return toast(`O item pode ter até ${SIMPLE_LIST_LIMITS.item} caracteres.`, 'info');
    }
    if (value === task.title) {
      input.value = shownName;
      return;
    }
    const snapshot = snapshotSlices(['tasks']);
    task.title = value;
    if (!saveSlicesWithRollback(['tasks'], snapshot, true, 'a edição do item')) return;
  } else if (field === 'notes') {
    const notes = value.slice(0, 80);
    if (notes === (task.notes || '')) {
      input.value = notes;
      return;
    }
    const snapshot = snapshotSlices(['tasks']);
    if (notes) task.notes = notes;
    else delete task.notes;
    if (!saveSlicesWithRollback(['tasks'], snapshot, true, 'a observação do item')) return;
  } else return;
  render();
}

export function revertListField(input) {
  if (input.matches('[data-list-title-input]')) input.value = input.dataset.name || '';
  else {
    const task = findTask(input.dataset.id);
    if (task) input.value = input.dataset.listItemField === 'notes' ? task.notes || '' : task.title;
  }
}

// Renomeia a lista direto pelo título; devolve false (e restaura o nome) se não der.
export function renameSimpleList(input) {
  const oldName = String(input.dataset.name || '');
  const rawName = input.value;
  const name = normalizeSimpleListName(rawName);
  const restore = (message) => {
    input.value = oldName;
    if (message) toast(message, 'info');
    return false;
  };
  if (!name)
    return restore(rawName.trim() ? 'O nome da lista deve ter até 30 caracteres.' : 'A lista precisa de um nome.');
  if (name === oldName) return restore('');
  if (!findSimpleList(oldName)) return restore('Esta lista não está mais disponível.');
  if (
    S.settings.lists.some(
      (list) =>
        simpleListNameKey(list.name) === simpleListNameKey(name) &&
        simpleListNameKey(list.name) !== simpleListNameKey(oldName),
    )
  ) {
    return restore('Já existe uma lista com esse nome.');
  }
  const snapshot = snapshotSlices(['settings', 'tasks']);
  S.settings.lists = S.settings.lists.map((list) =>
    simpleListNameKey(list.name) === simpleListNameKey(oldName) ? { ...list, name } : list,
  );
  S.tasks.forEach((task) => {
    if (simpleListNameKey(task.list) === simpleListNameKey(oldName)) task.list = name;
  });
  ui.taskListName = name;
  if (!saveSlicesWithRollback(['settings', 'tasks'], snapshot, true, 'a renomeação da lista')) return restore('');
  render();
  return true;
}

// Salva a nova ordem dos itens não marcados de uma lista, na ordem dos ids recebidos.
export function saveListOrder(listName, ids) {
  const list = findSimpleList(listName);
  if (!list) return;
  const items = S.tasks.filter((task) => task.list === list.name);
  const open = ids.map((id) => items.find((task) => task.id === id && !task.done)).filter(Boolean);
  const rest = items.filter((task) => !open.includes(task)).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const ordered = [...open, ...rest];
  if (ordered.every((task, index) => task.order === index)) return render();
  const snapshot = snapshotSlices(['tasks']);
  ordered.forEach((task, index) => {
    task.order = index;
  });
  if (!saveSlicesWithRollback(['tasks'], snapshot, true, 'a nova ordem dos itens')) return;
  render();
}
