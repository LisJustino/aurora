// Ações do "Meu dia" (foco único do Hoje + timer, rotinas) e dos botões de agenda do formulário da tarefa.
import { today } from '../utils/dates.js';
import { newId } from '../utils/ids.js';
import { downloadFile } from '../utils/download.js';
import { shareCardBlob, shareCardModel } from '../features/planning/share-card.js';
import { toMinutes } from '../features/planning/day-blocks.js';
import { setSingleFocus } from '../features/planning/day-focus.js';
import {
  normalizeRoutineLog,
  normalizeRoutines,
  parseRoutineSteps,
  ROUTINE_LIMITS,
  ROUTINE_TEMPLATES,
  toggleRoutineStep,
} from '../features/planning/routines.js';
import {
  deviceEnvironment,
  googleCalendarTemplateUrl,
  outsideAppUrl,
  taskIcs,
} from '../features/planning/calendar-link.js';
import { shiftPeriod } from '../features/planning/period-review.js';
import { defaultReviewKey, REVIEW_KINDS } from './review-period.js';
import { dlgClose, dlgOpen, requestActionConfirmation } from './dialogs.js';
import { saveSlicesWithRollback, snapshotSlices } from './persistence.js';
import { render } from './render.js';
import { findTask, toast } from './samples-backup.js';
import { vibrateFeedback } from './shell.js';
import { S, ui } from './state.js';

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
  // Imagem do resumo do mês/ano: compartilha pelo celular ou baixa o arquivo.
  'review-share': async (el) => {
    let model;
    try {
      model = shareCardModel(JSON.parse(el.dataset.card || '{}'));
    } catch {
      return;
    }
    if (!model.rows.length) return;
    const blob = await shareCardBlob(model);
    if (!blob) return toast('Não deu para gerar a imagem agora.', 'info');
    const file = new File([blob], 'resumo-aurora.png', { type: 'image/png' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Meu resumo no Aurora' });
        return;
      }
    } catch (error) {
      if (error?.name === 'AbortError') return;
    }
    try {
      if (await downloadFile('resumo-aurora.png', blob, 'image/png')) toast('Imagem salva.');
    } catch (error) {
      console.error('Aurora: não foi possível salvar a imagem.', error);
      toast('Não deu para salvar a imagem agora.', 'error');
    }
  },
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
  // Foco único do dia: abre o seletor com os candidatos do dia.
  'plan-focus-pick': () => {
    ui.planFocusPicking = !ui.planFocusPicking;
    render();
    if (ui.planFocusPicking)
      requestAnimationFrame(() => document.querySelector('.plan-focus-pick')?.focus({ preventScroll: true }));
  },
  // Grava o foco único do dia. Trocar o foco zera o timer livre (era do foco antigo).
  'plan-focus-set': (el) => {
    const day = ui.planDay || today();
    const task = findTask(el.dataset.id);
    if (!task) return;
    ui.planFocusPicking = false;
    savePrefs((p) => {
      p.dayFocus = setSingleFocus(p.dayFocus, day, task.id).focus;
    }, 'o foco de hoje');
    toast(`Foco de hoje: “${task.title}”.`, 'success');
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
  'task-ics': async () => {
    const d = ui.dlg?.d;
    const task = d?.id ? findTask(d.id) : null;
    if (!task?.dueDate) return;
    const name =
      (task.title || 'tarefa')
        .replace(/[\\/:*?"<>|]+/g, ' ')
        .trim()
        .slice(0, 60) || 'tarefa';
    try {
      if (await downloadFile(`${name}.ics`, taskIcs(task), 'text/calendar;charset=utf-8'))
        toast('Arquivo de agenda baixado. Abra para adicionar ao seu calendário.', 'info');
    } catch (error) {
      console.error('Aurora: não foi possível salvar o arquivo de agenda.', error);
      toast('Não foi possível montar o arquivo. Tente de novo.', 'error');
    }
  },
};

// Abre um link fora do Aurora. No app instalado no iPhone vai para o Safari (ver outsideAppUrl); se o iPhone não
// souber abrir assim (iOS antigo), o Aurora continua na tela e, depois de um instante, abre do jeito de sempre.
function openOutsideApp(url) {
  const target = outsideAppUrl(url, deviceEnvironment());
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
