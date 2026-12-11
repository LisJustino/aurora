// Ações do "Meu dia" (as 3 do dia, dia em blocos, rotinas) e dos botões de agenda do formulário da tarefa.
import { addDays, today } from '../utils/dates.js';
import { newId } from '../utils/ids.js';
import { downloadFile } from '../utils/download.js';
import { DEFAULT_DURATION, fitSlot, normalizeDuration, toMinutes, toTime } from '../features/planning/day-blocks.js';
import { normalizeDayFocus, toggleFocus } from '../features/planning/day-focus.js';
import {
  normalizeRoutineLog,
  normalizeRoutines,
  parseRoutineSteps,
  ROUTINE_LIMITS,
  ROUTINE_TEMPLATES,
  toggleRoutineStep,
} from '../features/planning/routines.js';
import { googleCalendarTemplateUrl, outsideAppUrl, taskIcs } from '../features/planning/calendar-link.js';
import { pushEnvironment } from '../services/task-reminders.js';
import { shiftPeriod } from '../features/planning/period-review.js';
import { defaultReviewKey, REVIEW_KINDS } from './review-period.js';
import { dlgClose, dlgOpen, requestActionConfirmation } from './dialogs.js';
import { dayModel } from './my-day.js';
import { saveSlicesWithRollback, snapshotSlices } from './persistence.js';
import { render } from './render.js';
import { findTask, toast } from './samples-backup.js';
import { vibrateFeedback } from './shell.js';
import { S, ui } from './state.js';
import { moveTasksToTomorrow } from './actions-planning.js';
import { rescheduleTask } from './task-reschedule.js';
import { disableTaskPush } from './task-reminders.js';

const prefs = () => S.settings.prefs;
function savePrefs(change, label) {
  const snapshot = snapshotSlices(['settings']);
  change(prefs());
  if (!saveSlicesWithRollback(['settings'], snapshot, false, label)) {
    render();
    return false;
  }
  render();
  return true;
}

// Coloca a tarefa num horário de hoje, com "Desfazer".
export function placeTask(id, minutes) {
  const task = findTask(id);
  if (!task || task.done) return false;
  const previous = { dueDate: task.dueDate, time: task.time };
  const day = today();
  const snapshot = snapshotSlices(['tasks']);
  task.dueDate = day;
  task.time = toTime(minutes);
  ui.blockPick = '';
  if (!saveSlicesWithRollback(['tasks'], snapshot, true, 'o horário da tarefa')) return false;
  vibrateFeedback('light');
  toast(`“${task.title}” ficou para as ${task.time}.`, 'action', () => {
    const current = findTask(id);
    if (!current || current.time !== toTime(minutes)) return;
    const undo = snapshotSlices(['tasks']);
    if (previous.dueDate) current.dueDate = previous.dueDate;
    else delete current.dueDate;
    if (previous.time) current.time = previous.time;
    else delete current.time;
    saveSlicesWithRollback(['tasks'], undo, true, 'a volta do horário da tarefa');
  });
  return true;
}

function routineDraft(routine) {
  return {
    id: routine?.id || '',
    name: routine?.name || '',
    stepsText: (routine?.steps || []).map((step) => (typeof step === 'string' ? step : step.title)).join('\n'),
    days: [...(routine?.days || [1, 2, 3, 4, 5])],
    time: routine?.time || '',
  };
}

export const MY_DAY_ACTIONS = {
  'review-kind': (el) => {
    if (!REVIEW_KINDS.some(([value]) => value === el.dataset.v)) return;
    ui.reviewKind = el.dataset.v;
    ui.reviewKey = el.dataset.v === 'semana' ? '' : defaultReviewKey(el.dataset.v);
    render();
  },
  'review-shift': (el) => {
    const kind = ui.reviewKind;
    if (kind !== 'month' && kind !== 'year') return;
    const next = shiftPeriod(kind, ui.reviewKey || defaultReviewKey(kind), Number(el.dataset.v) < 0 ? -1 : 1);
    if (next > defaultReviewKey(kind)) return;
    ui.reviewKey = next;
    render();
  },
  'day-focus-toggle': (el) => {
    const day = today();
    const { focus, full } = toggleFocus(prefs().dayFocus, day, el.dataset.id);
    if (full) {
      toast('Já tem 3 escolhidas. Desmarque uma para trocar.', 'info');
      return;
    }
    savePrefs((p) => {
      p.dayFocus = focus;
    }, 'as 3 do dia');
  },
  'day-focus-done': () => {
    ui.focusPicking = false;
    render();
  },
  'day-focus-edit': () => {
    ui.focusPicking = true;
    render();
  },
  'day-focus-close': () => {
    const day = today();
    savePrefs((p) => {
      const all = normalizeDayFocus(p.dayFocus);
      all[day] = { ...(all[day] || { ids: [] }), closed: true };
      p.dayFocus = all;
    }, 'o fechamento do dia');
    vibrateFeedback('success');
    toast('Dia fechado. Bom descanso.', 'success');
  },
  'day-focus-reopen': () => {
    const day = today();
    savePrefs((p) => {
      const all = normalizeDayFocus(p.dayFocus);
      if (all[day]) delete all[day].closed;
      p.dayFocus = all;
    }, 'a reabertura do dia');
  },
  'day-focus-defer': (el) => {
    rescheduleTask(el.dataset.id, addDays(today(), 1), 'Tarefa passada para amanhã.');
    render();
  },
  'day-focus-defer-all': () => {
    const day = today();
    moveTasksToTomorrow(
      S.tasks.filter(
        (task) =>
          !task.done &&
          task.dueDate &&
          task.dueDate <= day &&
          !String(task.groupId || '').startsWith('google-calendar:') &&
          !(typeof task.list === 'string' && task.list.trim()),
      ),
    );
    render();
  },
  'day-block-pick': (el) => {
    ui.blockPick = ui.blockPick === el.dataset.id ? '' : el.dataset.id;
    render();
  },
  'day-block-place': (el) => {
    const task = findTask(ui.blockPick);
    if (!task) return;
    const start = Number(el.dataset.start);
    const end = Number(el.dataset.end);
    const need = normalizeDuration(task.duration) || DEFAULT_DURATION;
    const begin = Math.ceil(start / 5) * 5;
    if (placeTask(task.id, begin) && end - begin < need)
      toast('A tarefa passa do horário livre. Confira o que vem depois.', 'info');
  },
  'day-block-fit': (el) => {
    const task = findTask(el.dataset.id);
    if (!task) return;
    const begin = fitSlot(dayModel().slots, task.duration);
    if (begin === null) {
      toast('Não sobrou um horário livre que caiba essa tarefa hoje.', 'info');
      return;
    }
    placeTask(task.id, begin);
  },
  'day-block-unplace': (el) => {
    const task = findTask(el.dataset.id);
    if (!task?.time) return;
    const previous = task.time;
    const snapshot = snapshotSlices(['tasks']);
    delete task.time;
    delete task.remind;
    if (!saveSlicesWithRollback(['tasks'], snapshot, true, 'o horário da tarefa')) return;
    toast(`“${task.title}” saiu do horário.`, 'action', () => {
      const current = findTask(task.id);
      if (!current || current.time) return;
      const undo = snapshotSlices(['tasks']);
      current.time = previous;
      saveSlicesWithRollback(['tasks'], undo, true, 'a volta do horário da tarefa');
    });
  },
  'routine-step': (el) => {
    const routine = normalizeRoutines(prefs().routines).find((item) => item.id === el.dataset.routine);
    if (!routine) return;
    savePrefs((p) => {
      p.routineLog = toggleRoutineStep(p.routineLog, routine, today(), el.dataset.step);
    }, 'o passo da rotina');
    vibrateFeedback('light');
  },
  'routine-all': (el) => {
    const routine = normalizeRoutines(prefs().routines).find((item) => item.id === el.dataset.routine);
    if (!routine) return;
    savePrefs((p) => {
      p.routineLog = toggleRoutineStep(p.routineLog, routine, today(), null);
    }, 'a rotina');
    vibrateFeedback('success');
  },
  'routine-new': () => dlgOpen('routine', routineDraft(null)),
  'routine-template': (el) => {
    const template = ROUTINE_TEMPLATES.find((item) => item.id === el.dataset.id);
    if (template) dlgOpen('routine', { ...routineDraft(template), id: '' });
  },
  'routine-edit': (el) => {
    const routine = normalizeRoutines(prefs().routines).find((item) => item.id === el.dataset.routine);
    if (routine) dlgOpen('routine', routineDraft(routine));
  },
  'routine-day': (el) => {
    const d = ui.dlg?.d;
    if (!d) return;
    const day = Number(el.dataset.day);
    d.days = d.days.includes(day) ? d.days.filter((item) => item !== day) : [...d.days, day].sort((a, b) => a - b);
    render();
  },
  'routine-delete': (el) => {
    const id = el.dataset.routine || ui.dlg?.d?.id;
    const routine = normalizeRoutines(prefs().routines).find((item) => item.id === id);
    if (!routine) return;
    if (ui.confirmedAction !== 'routine-delete') {
      return requestActionConfirmation(
        'routine-delete',
        { routine: routine.id },
        'Apagar rotina?',
        `“${routine.name}” e as marcações dela vão sumir.`,
        'Apagar rotina',
      );
    }
    savePrefs((p) => {
      p.routines = normalizeRoutines(p.routines).filter((item) => item.id !== id);
      const log = normalizeRoutineLog(p.routineLog);
      Object.values(log).forEach((entry) => delete entry[id]);
      p.routineLog = normalizeRoutineLog(log);
    }, 'a exclusão da rotina');
    toast('Rotina apagada.', 'info');
  },
  'task-google-event': () => {
    const d = ui.dlg?.d;
    const task = d?.id ? findTask(d.id) : null;
    if (!task?.dueDate) return;
    const url = googleCalendarTemplateUrl(task, Intl.DateTimeFormat().resolvedOptions().timeZone);
    openOutsideApp(url);
  },
  'task-push-off': () => disableTaskPush(),
  'task-ics': () => {
    const d = ui.dlg?.d;
    const task = d?.id ? findTask(d.id) : null;
    if (!task?.dueDate) return;
    const name =
      (task.title || 'tarefa')
        .replace(/[\\/:*?"<>|]+/g, ' ')
        .trim()
        .slice(0, 60) || 'tarefa';
    downloadFile(`${name}.ics`, taskIcs(task), 'text/calendar;charset=utf-8');
    toast('Arquivo de agenda baixado. Abra para adicionar ao seu calendário.', 'info');
  },
};

// Abre um link fora do Aurora. No app instalado no iPhone vai para o Safari (ver outsideAppUrl); se o iPhone não
// souber abrir assim (iOS antigo), o Aurora continua na tela e, depois de um instante, abre do jeito de sempre.
function openOutsideApp(url) {
  const target = outsideAppUrl(url, pushEnvironment());
  if (target === url) {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  let left = false;
  const onHide = () => {
    if (document.visibilityState === 'hidden') left = true;
  };
  document.addEventListener('visibilitychange', onHide);
  window.location.href = target;
  setTimeout(() => {
    document.removeEventListener('visibilitychange', onHide);
    if (!left && document.visibilityState === 'visible') window.open(url, '_blank', 'noopener,noreferrer');
  }, 1500);
}

// Formulário da rotina: nome, passos (um por linha), dias e horário opcional.
export function saveRoutineDialog() {
  const d = ui.dlg?.d;
  if (!d) return false;
  const name = String(document.getElementById('routine-name')?.value || '')
    .trim()
    .slice(0, ROUTINE_LIMITS.name);
  const lines = parseRoutineSteps(document.getElementById('routine-steps')?.value || '');
  const time = String(document.getElementById('routine-time')?.value || '');
  if (!name) {
    toast('Dê um nome para a rotina.', 'warning');
    document.getElementById('routine-name')?.focus();
    return false;
  }
  if (!lines.length) {
    toast('Escreva pelo menos um passo, um por linha.', 'warning');
    document.getElementById('routine-steps')?.focus();
    return false;
  }
  if (!d.days.length) {
    toast('Escolha pelo menos um dia da semana.', 'warning');
    return false;
  }
  const routines = normalizeRoutines(prefs().routines);
  const existing = routines.find((item) => item.id === d.id);
  if (!existing && routines.length >= ROUTINE_LIMITS.routines) {
    toast(`Dá para ter até ${ROUTINE_LIMITS.routines} rotinas.`, 'warning');
    return false;
  }
  const oldSteps = existing?.steps || [];
  const steps = lines.map((title) => ({ id: oldSteps.find((step) => step.title === title)?.id || newId(), title }));
  const routine = {
    id: existing?.id || newId(),
    name,
    steps,
    days: d.days,
    ...(toMinutes(time) !== null ? { time } : {}),
  };
  const saved = savePrefs((p) => {
    const list = normalizeRoutines(p.routines);
    p.routines = existing ? list.map((item) => (item.id === existing.id ? routine : item)) : [...list, routine];
  }, 'a rotina');
  if (!saved) return false;
  dlgClose();
  toast(existing ? 'Rotina salva.' : 'Rotina criada.', 'success');
  return true;
}
