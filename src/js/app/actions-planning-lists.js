import { today } from '../utils/dates.js';
import {
  formatSimpleListForCopy,
  isSimpleListItem,
  SIMPLE_LIST_COLORS,
  SIMPLE_LIST_FOLDERS,
  SIMPLE_LIST_LIMITS,
  SIMPLE_LIST_TEMPLATES,
  simpleListNameKey,
} from '../features/planning/simple-lists.js';
import { plural } from './core.js';
import { requestActionConfirmation } from './dialogs.js';
import { deleteListItem, findSimpleList } from './list-actions.js';
import {
  createTrashRecord,
  moveRecordsToTrash,
  restoreTrashEntry,
  saveSlicesWithRollback,
  snapshotSlices,
} from './persistence.js';
import { render } from './render.js';
import { findTask, mkTask, toast } from './samples-backup.js';
import { vibrateFeedback } from './shell.js';
import { S, ui } from './state.js';

export const PLANNING_LIST_ACTIONS = {
  'planning-list-select': (el) => {
    const name = findSimpleList(el.dataset.name)?.name;
    if (!name) return;
    ui.taskListName = name;
    ui.taskListOpen = true;
    ui.creatingTaskList = false;
    ui.listQuery = '';
    ui.listFilter = 'all';
    render();
    requestAnimationFrame(() => {
      const view = document.querySelector('.lists-view');
      if (view && view.getBoundingClientRect().top < 0) view.scrollIntoView({ block: 'start' });
      if (window.matchMedia('(width > 900px)').matches)
        document.querySelector('#planning-list-item-title')?.focus({ preventScroll: true });
    });
  },
  'planning-list-folder-filter': (el) => {
    const folder = String(el.dataset.folder || 'all');
    ui.listFolder = folder;
    if (folder !== 'all') {
      const firstInFolder = S.settings.lists?.find((item) => item.folder === folder);
      if (firstInFolder && findSimpleList(ui.taskListName)?.folder !== folder) {
        ui.taskListName = firstInFolder.name;
        ui.listQuery = '';
        ui.listFilter = 'all';
      }
    }
    render();
  },
  'planning-list-set-folder': (el) => {
    const list = findSimpleList(el.dataset.name);
    if (!list) return;
    const rawFolder = String(el.dataset.folder || '').trim();
    const folder = SIMPLE_LIST_FOLDERS.includes(rawFolder) ? rawFolder : '';
    if ((list.folder || '') === folder) return;
    const snapshot = snapshotSlices(['settings']);
    S.settings.lists = S.settings.lists.map((item) => {
      if (item !== list) return item;
      const next = { ...item };
      if (folder) next.folder = folder;
      else delete next.folder;
      return next;
    });
    if (!saveSlicesWithRollback(['settings'], snapshot, true, 'a pasta da lista')) return;
    document.querySelector('.list-detail-menu')?.removeAttribute('open');
    render();
  },
  'planning-list-pin': (el) => {
    const list = findSimpleList(el.dataset.name);
    if (!list) return;
    const index = S.settings.lists.indexOf(list);
    if (index <= 0) return;
    const snapshot = snapshotSlices(['settings']);
    S.settings.lists = [list, ...S.settings.lists.filter((item) => item !== list)];
    if (!saveSlicesWithRollback(['settings'], snapshot, true, 'a fixação da lista')) return;
    document.querySelector('.list-detail-menu')?.removeAttribute('open');
    render();
    toast(`Lista “${list.name}” fixada no topo.`, 'success');
  },
  'planning-list-duplicate': (el) => {
    const list = findSimpleList(el.dataset.name);
    if (!list) return;
    if ((S.settings.lists || []).length >= SIMPLE_LIST_LIMITS.lists) {
      return toast(`Você já atingiu o limite de ${SIMPLE_LIST_LIMITS.lists} listas.`, 'info');
    }
    const base = list.name
      .replace(/\s*\(\d+\)$/, '')
      .slice(0, 24)
      .trim();
    let copyName = `${base} (2)`.slice(0, SIMPLE_LIST_LIMITS.name);
    let n = 2;
    while (findSimpleList(copyName) && n < 99) {
      n += 1;
      copyName = `${base} (${n})`.slice(0, SIMPLE_LIST_LIMITS.name);
    }
    if (findSimpleList(copyName)) return toast('Não foi possível criar uma cópia agora.', 'info');
    const sourceItems = S.tasks
      .filter((task) => task.list === list.name)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const snapshot = snapshotSlices(['settings', 'tasks']);
    const nextList = { name: copyName, color: list.color, ...(list.folder ? { folder: list.folder } : {}) };
    S.settings.lists = [...S.settings.lists, nextList];
    sourceItems.forEach((item, idx) => {
      S.tasks.push(
        mkTask({
          title: item.title,
          dueDate: null,
          priority: item.priority || 'normal',
          list: copyName,
          order: idx,
          ...(item.notes ? { notes: item.notes } : {}),
        }),
      );
    });
    if (!saveSlicesWithRollback(['settings', 'tasks'], snapshot, true, 'a duplicação da lista')) return;
    ui.taskListName = copyName;
    ui.listQuery = '';
    ui.listFilter = 'all';
    document.querySelector('.list-detail-menu')?.removeAttribute('open');
    render();
    toast(`Lista duplicada como “${copyName}”.`, 'success');
  },
  'planning-lists-tab': (el) => {
    ui.listsTab = ['modelos', 'compartilhadas'].includes(el.dataset.tab) ? el.dataset.tab : 'minhas';
    if (ui.listsTab === 'modelos') ui.creatingTaskList = false;
    render();
  },
  'planning-list-templates-open': () => {
    ui.listsTab = 'modelos';
    ui.creatingTaskList = false;
    render();
  },
  'planning-list-template-category': (el) => {
    ui.listTemplateCategory = String(el.dataset.category || 'all');
    ui.listTemplateOpen = '';
    render();
  },
  'planning-list-template-preview': (el) => {
    const id = String(el.dataset.template || '');
    ui.listTemplateOpen = ui.listTemplateOpen === id ? '' : id;
    render();
  },
  'planning-list-filter': (el) => {
    ui.listFilter = el.dataset.filter === 'starred' ? 'starred' : 'all';
    render();
  },
  'planning-list-search-clear': () => {
    ui.listQuery = '';
    ui.listFilter = 'all';
    render();
  },
  'planning-list-item-star': (el) => {
    const task = findTask(el.dataset.id);
    if (!task || !isSimpleListItem(task)) return;
    const snapshot = snapshotSlices(['tasks']);
    task.priority = task.priority === 'alta' ? 'normal' : 'alta';
    if (!saveSlicesWithRollback(['tasks'], snapshot, true, 'o destaque do item')) return;
    vibrateFeedback('light');
    render();
  },
  'planning-list-item-to-task': (el) => {
    const task = findTask(el.dataset.id);
    if (!task || !isSimpleListItem(task)) return;
    const previousList = task.list;
    const previousDue = task.dueDate;
    const snapshot = snapshotSlices(['tasks']);
    delete task.list;
    task.dueDate = today();
    if (!saveSlicesWithRollback(['tasks'], snapshot, true, 'o envio para tarefas')) return;
    render();
    toast('Item enviado para Tarefas de hoje.', 'action', () => {
      const current = findTask(task.id);
      if (!current) return;
      const undoSnapshot = snapshotSlices(['tasks']);
      current.list = previousList;
      current.dueDate = previousDue;
      if (saveSlicesWithRollback(['tasks'], undoSnapshot, true, 'a volta do item para a lista')) render();
    });
  },
  'planning-list-color': (el) => {
    const list = findSimpleList(el.dataset.name);
    const color = SIMPLE_LIST_COLORS.find((option) => option.value === el.dataset.color)?.value;
    if (!list || !color || list.color === color) return;
    const snapshot = snapshotSlices(['settings']);
    S.settings.lists = S.settings.lists.map((item) => (item === list ? { ...item, color } : item));
    if (!saveSlicesWithRollback(['settings'], snapshot, true, 'a cor da lista')) return;
    render();
  },
  'planning-list-back': () => {
    ui.taskListOpen = false;
    render();
  },
  'planning-list-create-mode': () => {
    ui.listsTab = 'minhas';
    ui.creatingTaskList = true;
    render();
    requestAnimationFrame(() => document.querySelector('#planning-new-list')?.focus({ preventScroll: true }));
  },
  'planning-list-create-open': () => {
    ui.listsTab = 'minhas';
    ui.creatingTaskList = true;
    render();
    requestAnimationFrame(() => {
      const input = document.querySelector('#planning-new-list');
      input?.scrollIntoView({ block: 'nearest' });
      input?.focus({ preventScroll: true });
    });
  },
  'planning-list-create-cancel': () => {
    ui.creatingTaskList = false;
    render();
  },
  'planning-list-template': (el) => {
    const tpl = SIMPLE_LIST_TEMPLATES.find((item) => item.id === el.dataset.template);
    if (!tpl) return;
    const existing = findSimpleList(tpl.name);
    if (existing) {
      ui.listsTab = 'minhas';
      ui.taskListName = existing.name;
      ui.taskListOpen = true;
      ui.creatingTaskList = false;
      render();
      toast(`Lista “${existing.name}” aberta.`, 'info');
      return;
    }
    if ((S.settings.lists || []).length >= SIMPLE_LIST_LIMITS.lists) {
      return toast(`Você já atingiu o limite de ${SIMPLE_LIST_LIMITS.lists} listas.`, 'info');
    }
    const snapshot = snapshotSlices(['settings', 'tasks']);
    S.settings.lists = [
      ...(S.settings.lists || []),
      { name: tpl.name, color: tpl.color, ...(tpl.folder ? { folder: tpl.folder } : {}) },
    ];
    tpl.items.forEach((title, index) => {
      S.tasks.push(
        mkTask({
          title,
          dueDate: null,
          priority: 'normal',
          list: tpl.name,
          order: index,
        }),
      );
    });
    ui.listsTab = 'minhas';
    ui.taskListName = tpl.name;
    ui.taskListOpen = true;
    ui.creatingTaskList = false;
    if (!saveSlicesWithRollback(['settings', 'tasks'], snapshot, true, 'a criação da lista por modelo')) return;
    render();
    toast(`Lista “${tpl.name}” criada com ${tpl.items.length} itens.`, 'success');
  },
  'planning-list-suggest-add': (el) => {
    const list = findSimpleList(el.dataset.list);
    const title = String(el.dataset.item || '').trim();
    if (!list || !title) return;
    const snapshot = snapshotSlices(['tasks']);
    const order = S.tasks.filter((task) => task.list === list.name).length;
    S.tasks.push(
      mkTask({
        title,
        dueDate: null,
        priority: 'normal',
        list: list.name,
        order,
      }),
    );
    if (!saveSlicesWithRollback(['tasks'], snapshot, true, 'a adição da sugestão')) return;
    vibrateFeedback('light');
    render();
  },
  'planning-list-copy': async (el) => {
    const list = findSimpleList(el.dataset.name);
    if (!list) return;
    document.querySelector('.list-detail-menu')?.removeAttribute('open');
    const items = S.tasks.filter((task) => task.list === list.name).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    if (!items.length) return toast('A lista está vazia.', 'info');
    const text = formatSimpleListForCopy(list.name, items);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const helper = document.createElement('textarea');
        helper.value = text;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.append(helper);
        helper.select();
        document.execCommand('copy');
        helper.remove();
      }
      toast('Lista copiada para compartilhar.', 'success');
    } catch {
      toast('Não foi possível copiar a lista agora.', 'info');
    }
  },
  'planning-list-item-delete': (el) => {
    const task = findTask(el.dataset.id);
    if (task) deleteListItem(task);
  },
  'planning-list-item-move': (el) => {
    const task = findTask(el.dataset.id);
    const target = findSimpleList(el.dataset.list);
    if (!task || !isSimpleListItem(task) || !target || target.name === task.list) return;
    const from = task.list;
    const previousOrder = task.order;
    const snapshot = snapshotSlices(['tasks']);
    task.list = target.name;
    task.order = S.tasks.filter((item) => item.list === target.name && item !== task).length;
    if (!saveSlicesWithRollback(['tasks'], snapshot, true, 'a mudança de lista do item')) return;
    render();
    toast(`Item movido para “${target.name}”.`, 'action', () => {
      const current = findTask(task.id);
      if (!current || !findSimpleList(from)) return;
      const undoSnapshot = snapshotSlices(['tasks']);
      current.list = from;
      current.order = previousOrder;
      if (saveSlicesWithRollback(['tasks'], undoSnapshot, true, 'a volta do item para a lista')) render();
    });
  },
  'planning-list-clear-completed': (el) => {
    const list = findSimpleList(el.dataset.name);
    if (!list) return;
    const completed = S.tasks.filter((task) => task.done && task.list === list.name);
    if (!completed.length) return;
    const ids = new Set(completed.map((task) => task.id));
    const records = completed.map((task) => createTrashRecord('tasks', task.id, S.tasks.indexOf(task), task));
    const entry = moveRecordsToTrash(`Itens marcados de ${list.name} (${completed.length})`, records, ['tasks'], () => {
      S.tasks = S.tasks.filter((task) => !ids.has(task.id));
    });
    if (!entry) return;
    render();
    toast(`${completed.length} ${plural(completed.length, 'item apagado', 'itens apagados')}.`, 'action', () =>
      restoreTrashEntry(entry.id),
    );
  },
  'planning-list-reopen-completed': (el) => {
    const list = S.settings.lists?.find((item) => simpleListNameKey(item.name) === simpleListNameKey(el.dataset.name));
    if (!list) return;
    const completed = S.tasks.filter(
      (task) => task.done && simpleListNameKey(task.list) === simpleListNameKey(list.name),
    );
    if (!completed.length) return;

    const previousState = completed.map((task) => ({ id: task.id, doneAt: task.doneAt }));
    const snapshot = snapshotSlices(['tasks']);
    completed.forEach((task) => {
      task.done = false;
      task.doneAt = undefined;
    });
    if (!saveSlicesWithRollback(['tasks'], snapshot, true, 'a reabertura dos itens da lista')) return;
    render();
    toast(`${completed.length} ${plural(completed.length, 'item reaberto', 'itens reabertos')}.`, 'action', () => {
      const undoSnapshot = snapshotSlices(['tasks']);
      previousState.forEach(({ id, doneAt }) => {
        const task = findTask(id);
        if (!task) return;
        task.done = true;
        if (doneAt === undefined) delete task.doneAt;
        else task.doneAt = doneAt;
      });
      if (saveSlicesWithRollback(['tasks'], undoSnapshot, true, 'a restauração dos itens concluídos')) {
        render();
      }
    });
  },
  'planning-list-rename-focus': () => {
    document.querySelector('.list-detail-menu')?.removeAttribute('open');
    const input = document.querySelector('[data-list-title-input]');
    input?.focus();
    input?.select();
  },
  'planning-list-delete': (el) => {
    const list = findSimpleList(el.dataset.name);
    if (!list) return;
    const items = S.tasks.filter((task) => task.list === list.name);
    if (ui.confirmedAction !== 'planning-list-delete') {
      return requestActionConfirmation(
        'planning-list-delete',
        { name: list.name },
        'Excluir lista?',
        items.length
          ? `A lista “${list.name}” e ${plural(items.length, 'o item dela', `os ${items.length} itens dela`)} ` +
              'serão apagados.'
          : `A lista “${list.name}” será apagada.`,
        'Excluir lista',
      );
    }
    const position = S.settings.lists.indexOf(list);
    const removed = items.map((task) => ({ task, index: S.tasks.indexOf(task) }));
    const snapshot = snapshotSlices(['settings', 'tasks']);
    S.settings.lists = S.settings.lists.filter((item) => item !== list);
    S.tasks = S.tasks.filter((task) => task.list !== list.name);
    ui.taskListName = S.settings.lists[Math.max(0, position - 1)]?.name || '';
    ui.taskListOpen = false;
    if (!saveSlicesWithRollback(['settings', 'tasks'], snapshot, true, 'a exclusão da lista')) return;
    render();
    toast(`Lista “${list.name}” excluída.`, 'action', () => {
      if (findSimpleList(list.name)) return;
      const undoSnapshot = snapshotSlices(['settings', 'tasks']);
      S.settings.lists.splice(Math.min(position, S.settings.lists.length), 0, list);
      removed.forEach(({ task, index }) => S.tasks.splice(Math.min(index, S.tasks.length), 0, task));
      ui.taskListName = list.name;
      ui.taskListOpen = true;
      if (saveSlicesWithRollback(['settings', 'tasks'], undoSnapshot, true, 'a restauração da lista')) render();
    });
  },
};
