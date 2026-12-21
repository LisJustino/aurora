import { $ } from '../utils/dom.js';
import { isDay, shortDate, today } from '../utils/dates.js';
import { newId } from '../utils/ids.js';
import { taskIconKey } from '../features/planning/task-icons.js';
import { baseRepeatOf, normalizeRepeatRule, REPEATS, simplifyRepeatRule } from '../features/planning/recurrence.js';
import { normalizeRemind } from '../features/planning/reminders.js';
import { normalizeDuration } from '../features/planning/day-blocks.js';
import { CAPTURE_SOMEDAY, normalizePlanCapture } from '../features/planning/day-items.js';
import { saveRoutineDialog } from './actions-my-day.js';
import {
  SIMPLE_LIST_COLORS,
  SIMPLE_LIST_LIMITS,
  normalizeSimpleListName,
  parseSimpleListItems,
  simpleListNameKey,
} from '../features/planning/simple-lists.js';
import { mergeCycleLogSymptoms } from '../features/cycle/period.js';
import { readCapture } from './capture-read.js';
import { isTime, norm, parseTags } from './core.js';
import { dlgClose } from './dialogs.js';
import { homeFirstTaskSlices } from './home.js';
import { commit, saveSlices, saveSlicesWithRollback, snapshotSlices } from './persistence.js';
import { render } from './render.js';
import { findTask, mkTask, toast } from './samples-backup.js';
import { fieldError } from './shell.js';
import { S, ui } from './state.js';

let homeQuickFinanceHandler = null;
export function registerHomeQuickFinance(handler) {
  homeQuickFinanceHandler = handler;
}
let homeQuickWaterHandler = null;
export function registerHomeQuickWater(handler) {
  homeQuickWaterHandler = handler;
}

// Salva um item lido por readCapture e devolve a frase do que entrou; '' quando nada foi salvo.
// Com onSaved, quem chama recebe o desfazer e mostra um aviso só para tudo.
function saveCaptureItem(item, { onSaved = null, focusSelector = '' } = {}) {
  if (item.kind === 'water')
    return homeQuickWaterHandler?.(item.ml, { onSaved })
      ? `Água: ${item.ml.toLocaleString('pt-BR')} mL registrados.`
      : '';
  // Parecia gasto e não validou: o motivo aparece no aviso, não vira tarefa.
  if (item.kind === 'finance') return homeQuickFinanceHandler?.(item.text, { focusSelector, onSaved }) || '';
  const notify = (message, undo) => (onSaved ? onSaved(undo) : toast(message, 'success', undo));
  if (item.kind === 'cycle') return saveCaptureSymptoms(item, notify);
  return saveCaptureTask(item, notify);
}

function saveCaptureSymptoms({ day, selections, note, labels, dateLabel }, notify) {
  const previous = S.cycleLog[day] ? structuredClone(S.cycleLog[day]) : null;
  const snapshot = snapshotSlices(['cycleLog']);
  const log = mergeCycleLogSymptoms(S.cycleLog[day], selections);
  if (note) log.note = [log.note, note].filter(Boolean).join('\n').slice(0, 500);
  S.cycleLog[day] = log;
  if (!saveSlicesWithRollback(['cycleLog'], snapshot, false, 'o registro do Ciclo')) return '';
  const message = `Ciclo de ${dateLabel}: ${labels.join(', ')}.`;
  notify(message, () => {
    if (previous) S.cycleLog[day] = previous;
    else delete S.cycleLog[day];
    if (saveSlices('cycleLog')) render();
  });
  return message;
}

function saveCaptureTask(item, notify) {
  const refuse = (message) => {
    toast(message, 'info');
    return '';
  };
  if (item.error) return refuse(item.error);
  if (!item.title) return refuse('Escreva o título da tarefa além da data.');
  // Compromisso é a etiqueta #compromisso; a prioridade vem do texto: “!” ou “!alta”, “!baixa”.
  const appointment = item.taskKind === 'appointment';
  if (appointment && (!item.recognized || !item.time))
    return refuse('Para registrar um compromisso, informe o dia e a hora, como “amanhã 14h”.');
  const parsed = parseTags(item.title);
  const tags = appointment
    ? ['Compromisso', ...parsed.tags.filter((tag) => norm(tag) !== norm('Compromisso')).slice(0, 11)]
    : parsed.tags;
  const slices = homeFirstTaskSlices();
  const newTask = mkTask({
    title: parsed.title,
    // Sem data reconhecida, vai para a caixa de entrada, igual ao lote.
    dueDate: item.recognized ? item.date : null,
    priority: item.priority,
    ...(item.time ? { time: item.time } : {}),
    ...(tags.length ? { tags } : {}),
    ...(item.repeatInfo ? { repeat: item.repeatInfo.repeat } : {}),
    ...(item.repeatInfo?.repeatRule ? { repeatRule: item.repeatInfo.repeatRule } : {}),
  });
  S.tasks.push(newTask);
  if (!saveSlices(...slices)) {
    render();
    return '';
  }
  let message = 'Tarefa adicionada em Algum dia.';
  if (item.repeat) message = `Tarefa adicionada: ↻ ${item.repeat}.`;
  else if (item.recognized) {
    const deadline = item.date === today() ? 'hoje' : shortDate(item.date);
    message = `${appointment ? 'Compromisso registrado' : 'Tarefa adicionada'} para ${deadline}${item.time ? ` às ${item.time}` : ''}.`;
  }
  // Desfazer tira a tarefa que acabou de entrar.
  notify(message, () => {
    S.tasks = S.tasks.filter((task) => task.id !== newTask.id);
    if (saveSlices('tasks')) render();
  });
  return `${message.replace(/\.$/, '')}: ${parsed.title}.`;
}

export const TASK_FORMS = {
  'dlg-routine': () => saveRoutineDialog(),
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
    // O mesmo formulário existe no Início e na folha do "+". Na folha, salvar deixa a folha aberta e vazia,
    // com a lista do que entrou agora, para anotar várias coisas seguidas.
    const inCapture = ui.dlg?.type === 'capture' && Boolean(f.closest?.('dialog, .dlg'));
    const inputSelector = inCapture ? '#capture-input' : '#home-quick-title-input';
    const wasTyping = document.activeElement?.matches?.(inputSelector);
    const keepCapture = (summary) => {
      if (!inCapture) return false;
      ui.captureAdded = [String(summary || 'Adicionado.'), ...(ui.captureAdded || [])].slice(0, 3);
      if (ui.dlg) ui.dlg.dirty = false;
      render();
      const input = $('#capture-input');
      if (input) {
        input.value = '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        // O teclado só volta se a pessoa estava escrevendo.
        if (wasTyping) input.focus({ preventScroll: true });
      }
      return true;
    };
    const rawTitle = String(d.get('title') || '').trim();
    const items = readCapture(rawTitle);
    if (!items.length || (items.length === 1 && items[0].kind === 'task' && !items[0].text))
      return toast('Escreva uma tarefa.', 'info');
    if (items.length > 1) {
      const undos = [];
      const summaries = [];
      for (const item of items) {
        const summary = saveCaptureItem(item, { onSaved: (undo) => undos.unshift(undo) });
        if (!summary) break;
        summaries.push(summary);
      }
      if (!summaries.length) return;
      const undoAll = () => undos.forEach((undo) => undo());
      if (summaries.length < items.length) {
        // Parou no meio: o texto fica no campo e o aviso diz o que entrou, com desfazer.
        toast(`Só entrou uma parte: ${summaries.join(' ')} O resto não foi salvo.`, 'info', undoAll);
        return;
      }
      toast(`${summaries.length} coisas adicionadas.`, 'success', undoAll);
      if (!keepCapture(summaries.join(' '))) render();
      return;
    }
    const [item] = items;
    const summary = saveCaptureItem(item, { focusSelector: inCapture ? '' : inputSelector });
    if (!summary) return;
    if (keepCapture(summary) || item.kind === 'finance') return;
    render();
    requestAnimationFrame(() => $(inputSelector)?.focus({ preventScroll: true }));
  },
  // Captura "Adicionar num toque" do Hoje: cria a tarefa no dia escolhido, com hora e duração,
  // e mantém o campo pronto para a próxima, com desfazer no aviso.
  'plan-capture': (f, d) => {
    const day = ui.planDay || today();
    const capture = normalizePlanCapture({ ...ui.planCapture, title: String(d.get('title') || '').trim() }, day);
    if (!capture.title) return toast('Escreva o que entra no dia.', 'info');
    const newTask = mkTask({
      title: capture.title,
      dueDate: capture.day === CAPTURE_SOMEDAY ? null : capture.day,
      // "Algum dia" não tem hora: a tarefa entra sem dia e sem hora.
      ...(capture.withTime && capture.time && capture.day !== CAPTURE_SOMEDAY ? { time: capture.time } : {}),
      duration: capture.duration,
    });
    S.tasks.push(newTask);
    const saved = saveSlices(...homeFirstTaskSlices());
    if (!saved) {
      render();
      return;
    }
    const where =
      capture.day === CAPTURE_SOMEDAY
        ? 'em Algum dia'
        : `para ${capture.day === today() ? 'hoje' : shortDate(capture.day)}`;
    const when = capture.withTime && capture.time ? ` às ${capture.time}` : '';
    toast(`Tarefa adicionada ${where}${when}.`, 'success', () => {
      S.tasks = S.tasks.filter((task) => task.id !== newTask.id);
      if (saveSlices('tasks')) render();
    });
    // O campo esvazia e o foco volta, para criar várias em sequência.
    ui.planCapture = { ...capture, title: '' };
    render();
    requestAnimationFrame(() => $('#plan-capture-title')?.focus({ preventScroll: true }));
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
    const domRemind = document.querySelector('#dlg [data-dlg="remind"]');
    const domDuration = document.querySelector('#dlg [data-dlg="duration"]');
    const domEvery = document.querySelector('#dlg [data-dlg="repeatEvery"]');
    if (domRemind instanceof HTMLSelectElement) d.remind = domRemind.value;
    if (domDuration instanceof HTMLSelectElement) d.duration = domDuration.value;
    if (domEvery instanceof HTMLInputElement) d.repeatEvery = domEvery.value;
    const title = String(d.title || '').trim();
    if (!title) return fieldError('Escreva um título.', '[data-dlg="title"]');
    let repeatRule = null;
    if (d.repeat === 'custom') {
      const every = Number(d.repeatEvery);
      const unit = d.repeatUnit || 'weeks';
      repeatRule = normalizeRepeatRule(
        unit === 'after' ? { kind: 'after', days: every } : { kind: unit, every, days: d.repeatDays || [] },
      );
      if (!repeatRule) return fieldError('Informe de quanto em quanto a tarefa repete.', '[data-dlg="repeatEvery"]');
      repeatRule = simplifyRepeatRule(repeatRule);
    }
    const parsed = parseTags(title),
      repeat =
        d.repeat === 'custom'
          ? repeatRule
            ? baseRepeatOf(repeatRule)
            : { days: 'day', weeks: 'week', months: 'month' }[d.repeatUnit] || 'week'
          : REPEATS[d.repeat] && d.repeat !== 'none'
            ? d.repeat
            : null;
    if (domTime?.validity.badInput || (d.time && !isTime(d.time)))
      return fieldError('Informe uma hora válida.', '[data-dlg="time"]');
    const time = isTime(d.time) ? d.time : null;
    if ((repeat || time) && !isDay(d.due))
      return fieldError('Defina um prazo para repetir ou ter horário.', '[data-dlg="due"]');
    if (d.due && !isDay(d.due)) return fieldError('Informe um prazo válido.', '[data-dlg="due"]');
    const dueDate = isDay(d.due) ? d.due : null;
    const priority = ['high', 'normal', 'low'].includes(d.priority) ? d.priority : 'normal';
    const remind = time ? normalizeRemind(d.remind) : null;
    const duration = normalizeDuration(d.duration);
    if (d.create) {
      const tags = [...new Set([...(Array.isArray(d.tags) ? d.tags : []), ...parsed.tags])];
      const slices = homeFirstTaskSlices();
      S.tasks.push(
        mkTask({
          title: parsed.title,
          dueDate,
          priority,
          ...(repeat ? { repeat } : {}),
          ...(repeatRule ? { repeatRule } : {}),
          ...(time ? { time } : {}),
          ...(remind !== null ? { remind } : {}),
          ...(duration ? { duration } : {}),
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
      repeatRule: repeatRule || undefined,
      time: time || undefined,
      remind: remind ?? undefined,
      duration: duration || undefined,
      subtasks: (d.subs || []).length ? d.subs : undefined,
      tags: (d.tags || []).length ? d.tags : undefined,
      notes: (d.notes || '').trim().slice(0, 2000) || undefined,
    });
    for (const key of ['repeat', 'repeatRule', 'time', 'remind', 'duration']) if (t[key] === undefined) delete t[key];
    if (taskIconKey(d.icon)) t.icon = taskIconKey(d.icon);
    else delete t.icon;
    ui.dlg = null;
    commit('tasks');
  },
};
