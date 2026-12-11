import { $ } from '../utils/dom.js';
import { isDay, shortDate, today } from '../utils/dates.js';
import { newId } from '../utils/ids.js';
import { taskIconKey } from '../features/planning/task-icons.js';
import { REPEATS } from '../features/planning/recurrence.js';
import {
  SIMPLE_LIST_COLORS,
  SIMPLE_LIST_LIMITS,
  normalizeSimpleListName,
  parseSimpleListItems,
  simpleListNameKey,
} from '../features/planning/simple-lists.js';
import { isLikelyQuickFinanceCapture } from '../features/finance/quick-entry.js';
import { parseQuickWaterCapture } from '../features/habits/water-goal.js';
import { parseQuickDate } from '../features/planning/quick-date.js';
import { parseQuickRepeat, repeatLabel } from '../features/planning/recurrence.js';
import { isTime, norm, parseTags } from './core.js';
import { dlgClose } from './dialogs.js';
import { homeFirstTaskSlices } from './home.js';
import { commit, saveSlices, saveSlicesWithRollback, snapshotSlices } from './persistence.js';
import { render } from './render.js';
import { findTask, mkTask, toast } from './samples-backup.js';
import { areaOn, fieldError } from './shell.js';
import { S, ui } from './state.js';
import { parseQuickPriority } from './forms-parse.js';

let homeQuickFinanceHandler = null;
export function registerHomeQuickFinance(handler) {
  homeQuickFinanceHandler = handler;
}
let homeQuickWaterHandler = null;
export function registerHomeQuickWater(handler) {
  homeQuickWaterHandler = handler;
}

export const TASK_FORMS = {
  'planning-list-create': (form, data) => {
    if ((S.settings.lists || []).length >= SIMPLE_LIST_LIMITS.lists) {
      return toast(`Você já atingiu o limite de ${SIMPLE_LIST_LIMITS.lists} listas.`, 'info');
    }
    const rawName = String(data.get('name') || '');
    const name = normalizeSimpleListName(rawName);
    if (!name) {
      return fieldError(
        rawName.trim() ? 'O nome da lista deve ter até 30 caracteres.' : 'Escreva o nome da lista.',
        '[name="name"]',
      );
    }
    if (S.settings.lists?.some((list) => simpleListNameKey(list.name) === simpleListNameKey(name))) {
      return toast('Já existe uma lista com esse nome.', 'info');
    }
    const snapshot = snapshotSlices(['settings']);
    const color = SIMPLE_LIST_COLORS[(S.settings.lists || []).length % SIMPLE_LIST_COLORS.length].value;
    const rawFolder = String(data.get('folder') || '')
      .trim()
      .slice(0, 30);
    S.settings.lists = [...(S.settings.lists || []), { name, color, ...(rawFolder ? { folder: rawFolder } : {}) }];
    ui.taskListName = name;
    ui.taskListOpen = true;
    ui.creatingTaskList = false;
    ui.listQuery = '';
    ui.listFilter = 'all';
    if (!saveSlicesWithRollback(['settings'], snapshot, true, 'a criação da lista')) return;
    render();
    requestAnimationFrame(() => document.querySelector('#planning-list-item-title')?.focus());
  },
  'planning-list-item': (form, data) => {
    const list = String(form.dataset.list || '').trim();
    if (!S.settings.lists?.some((item) => item.name === list)) return toast('Escolha uma lista disponível.', 'info');
    const parsed = parseSimpleListItems(String(data.get('items') || ''));
    if (parsed.error) return fieldError(parsed.error, '[name="items"]');
    const snapshot = snapshotSlices(['tasks']);
    const firstOrder =
      S.tasks.reduce((max, task) => (task.list === list ? Math.max(max, task.order ?? 0) : max), -1) + 1;
    parsed.items.forEach((title, index) =>
      S.tasks.push(
        mkTask({
          title,
          dueDate: null,
          priority: 'normal',
          list,
          order: firstOrder + index,
        }),
      ),
    );
    if (!saveSlicesWithRollback(['tasks'], snapshot, true, 'a adição do item')) return;
    form.reset();
    render();
    if (parsed.items.length > 1) toast(`${parsed.items.length} itens adicionados.`, 'success');
    requestAnimationFrame(() => {
      const input = document.querySelector('#planning-list-item-title');
      if (!input) return;
      input.value = '';
      input.style.height = '';
      input.focus();
    });
  },
  'home-quick-task': (f, d) => {
    // O mesmo formulário existe no Início e na folha do "+"; na folha, salvar fecha a folha.
    const inCapture = ui.dlg?.type === 'capture' && Boolean(f.closest?.('dialog, .dlg'));
    const inputSelector = inCapture ? '#capture-input' : '#home-quick-title-input';
    const closeCapture = () => {
      if (!inCapture) return false;
      ui.dlg = null;
      render();
      return true;
    };
    const rawTitle = String(d.get('title') || '').trim();
    // “tarefa:” no começo força uma tarefa, mesmo que o texto pareça gasto ou água.
    const forceTask = /^tarefa:\s*/i.test(rawTitle);
    const title = forceTask ? rawTitle.replace(/^tarefa:\s*/i, '') : rawTitle;
    if (!title) return toast('Escreva uma tarefa.', 'info');
    const waterMl = !forceTask && areaOn('habits') ? parseQuickWaterCapture(title) : null;
    if (waterMl && homeQuickWaterHandler?.(waterMl)) {
      if (!closeCapture()) requestAnimationFrame(() => $(inputSelector)?.focus({ preventScroll: true }));
      return;
    }
    if (!forceTask && areaOn('finances') && S.finance.accounts.length > 0 && isLikelyQuickFinanceCapture(title)) {
      const savedFinance = homeQuickFinanceHandler?.(title, { focusSelector: inputSelector });
      if (savedFinance) {
        closeCapture();
        return;
      }
      // Parecia gasto e não validou: o motivo já apareceu no aviso, não vira tarefa.
      if (homeQuickFinanceHandler) return;
    }
    // Prioridade vem do texto: “!” ou “!alta”, “!baixa”. Compromisso é a etiqueta #compromisso.
    const quick = parseQuickPriority(title);
    const priority = quick.priority;
    const kind = /(^|\s)#compromisso\b/i.test(quick.title) ? 'appointment' : 'task';
    // Repetir escrevendo ("todo dia 5", "toda segunda"): a expressão sai do título e marca o primeiro dia.
    const repeatInfo = kind === 'task' ? parseQuickRepeat(quick.title, today()) : null;
    const parsedDate = parseQuickDate(repeatInfo ? repeatInfo.title : quick.title, today());
    const date =
      repeatInfo && !parsedDate.recognized && !parsedDate.error
        ? { ...parsedDate, date: repeatInfo.date, time: repeatInfo.time, recognized: true }
        : parsedDate;
    if (date.error) return toast(date.error, 'info');
    if (!date.title) return toast('Escreva o título da tarefa além da data.', 'info');
    if (kind === 'appointment' && (!date.recognized || !date.time)) {
      return toast('Para registrar um compromisso, informe o dia e a hora, como “amanhã 14h”.', 'info');
    }
    const parsed = parseTags(date.title);
    const tags =
      kind === 'appointment'
        ? ['Compromisso', ...parsed.tags.filter((tag) => norm(tag) !== norm('Compromisso')).slice(0, 11)]
        : parsed.tags;
    const slices = homeFirstTaskSlices();
    S.tasks.push(
      mkTask({
        title: parsed.title,
        // Sem data reconhecida, vai para a caixa de entrada, igual ao lote.
        dueDate: date.recognized ? date.date : null,
        priority,
        ...(date.time ? { time: date.time } : {}),
        ...(tags.length ? { tags } : {}),
        ...(repeatInfo ? { repeat: repeatInfo.repeat } : {}),
      }),
    );
    const saved = saveSlices(...slices);
    if (saved && inCapture) ui.dlg = null;
    render();
    if (saved) {
      if (repeatInfo) {
        toast(`Tarefa adicionada: ↻ ${repeatLabel(repeatInfo.repeat, date.date)}.`, 'success');
      } else if (!date.recognized) {
        toast('Tarefa adicionada em Algum dia.', 'success');
      } else {
        const deadline = date.date === today() ? 'hoje' : shortDate(date.date);
        toast(
          `${kind === 'appointment' ? 'Compromisso registrado' : 'Tarefa adicionada'} para ${deadline}${date.time ? ` às ${date.time}` : ''}.`,
          'success',
        );
      }
      if (!inCapture) requestAnimationFrame(() => $(inputSelector)?.focus());
    }
  },
  'tg-add': (f, d) => {
    const v = String(d.get('tg') || '')
      .trim()
      .replace(/^#/, '')
      .toLowerCase()
      .replace(/[^\p{L}\d_-]/gu, '')
      .slice(0, 24);
    if (!v) return;
    const a = (ui.dlg.d.tags = ui.dlg.d.tags || []);
    if (!a.includes(v)) a.push(v);
    render();
    const i = $('#tgn');
    if (i) i.focus();
  },
  'st-add': (f, d) => {
    const v = String(d.get('st') || '')
      .trim()
      .slice(0, 100);
    if (!v) return;
    (ui.dlg.d.subs = ui.dlg.d.subs || []).push({ id: newId(), title: v, done: false });
    render();
    const i = $('#stn');
    if (i) i.focus();
  },
  'dlg-task': () => {
    const d = ui.dlg.d;
    const domDue = document.querySelector('#dlg [data-dlg="due"]');
    const domTime = document.querySelector('#dlg [data-dlg="time"]');
    const domTitle = document.querySelector('#dlg [data-dlg="title"]');
    const domPriority = document.querySelector('#dlg [data-dlg="priority"]');
    const domRepeat = document.querySelector('#dlg [data-dlg="repeat"]');
    if (domDue instanceof HTMLInputElement) d.due = domDue.value;
    if (domTime instanceof HTMLInputElement) d.time = domTime.value;
    if (domTitle instanceof HTMLInputElement) d.title = domTitle.value;
    if (domPriority instanceof HTMLSelectElement) d.priority = domPriority.value;
    if (domRepeat instanceof HTMLSelectElement) d.repeat = domRepeat.value;
    const title = String(d.title || '').trim();
    if (!title) return fieldError('Escreva um título.', '[data-dlg="title"]');
    const parsed = parseTags(title),
      repeat = REPEATS[d.repeat] && d.repeat !== 'none' ? d.repeat : null;
    if (domTime?.validity.badInput || (d.time && !isTime(d.time)))
      return fieldError('Informe uma hora válida.', '[data-dlg="time"]');
    const time = isTime(d.time) ? d.time : null;
    if ((repeat || time) && !isDay(d.due))
      return fieldError('Defina um prazo para repetir ou ter horário.', '[data-dlg="due"]');
    if (d.due && !isDay(d.due)) return fieldError('Informe um prazo válido.', '[data-dlg="due"]');
    const dueDate = isDay(d.due) ? d.due : null;
    const priority = ['high', 'normal', 'low'].includes(d.priority) ? d.priority : 'normal';
    if (d.create) {
      const tags = [...new Set([...(Array.isArray(d.tags) ? d.tags : []), ...parsed.tags])];
      const slices = homeFirstTaskSlices();
      S.tasks.push(
        mkTask({
          title: parsed.title,
          dueDate,
          priority,
          ...(repeat ? { repeat } : {}),
          ...(time ? { time } : {}),
          ...(tags.length ? { tags } : {}),
          ...(taskIconKey(d.icon) ? { icon: taskIconKey(d.icon) } : {}),
          ...(Array.isArray(d.subs) && d.subs.length ? { subtasks: d.subs.map((item) => ({ ...item })) } : {}),
          ...(String(d.notes || '').trim() ? { notes: String(d.notes).trim().slice(0, 2000) } : {}),
        }),
      );
      ui.dlg = null;
      const saved = saveSlices(...slices);
      render();
      if (saved) toast('Tarefa adicionada.', 'success');
      return;
    }
    const t = findTask(d.id);
    if (!t) return dlgClose();
    Object.assign(t, {
      title,
      dueDate,
      priority,
      repeat: repeat || undefined,
      time: time || undefined,
      subtasks: (d.subs || []).length ? d.subs : undefined,
      tags: (d.tags || []).length ? d.tags : undefined,
      notes: (d.notes || '').trim().slice(0, 2000) || undefined,
    });
    delete t.remind;
    if (taskIconKey(d.icon)) t.icon = taskIconKey(d.icon);
    else delete t.icon;
    ui.dlg = null;
    commit('tasks');
  },
};
