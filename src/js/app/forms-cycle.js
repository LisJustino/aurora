import { isDay, today } from '../utils/dates.js';
import {
  applyCycleGoal,
  MAX_QUESTIONS,
  normalizeCycleGoal,
  pregnancyProgress,
  withHotFlash,
  withQuestion,
} from '../features/cycle/goal.js';
import {
  createCyclePeriod,
  cycleLogDays,
  MAX_CYCLE_LOG_RANGE_DAYS,
  MAX_CYCLE_PERIOD_DAYS,
  mergeCycleLogSymptoms,
} from '../features/cycle/period.js';
import { parseWaterWeightKg } from '../features/habits/water-goal.js';
import { plural } from './core.js';
import {
  cycleLogDraft,
  cyclePeriodKey,
  cycleReportDialogHtml,
  dayLog,
  hasAnyLog,
  syncLatestCycleWeight,
} from './cycle.js';
import { saveSlices, saveSlicesWithRollback, snapshotSlices } from './persistence.js';
import { render } from './render.js';
import { toast } from './samples-backup.js';
import { fieldError } from './shell.js';
import { isValidCycleLog, S, ui } from './state.js';

// Formulários
import { CHANGES } from './forms-changes.js';
export { CHANGES };

export const CYCLE_FORMS = {
  'cycle-log': () => {
    const { day, log: draft } = ui.dlg.d;
    const log = cycleLogDraft(draft);
    if (typeof log.orgasmCount === 'string') {
      if (!log.orgasmCount.trim()) delete log.orgasmCount;
      else if (/^\d{1,2}$/.test(log.orgasmCount)) log.orgasmCount = Number(log.orgasmCount);
    }
    if (typeof log.weightKg === 'string') {
      const value = log.weightKg.trim();
      if (!value) delete log.weightKg;
      else {
        const weightKg = parseWaterWeightKg(value);
        if (weightKg === null) return fieldError('O peso deve estar entre 20 e 400 kg.', '[data-dlg="log.weightKg"]');
        log.weightKg = weightKg;
      }
    }
    if (!isDay(day) || day > today() || !isValidCycleLog(log)) return toast('Revise o registro do ciclo.', 'info');
    if (typeof log.note === 'string') {
      log.note = log.note.trim().slice(0, 500);
      if (!log.note) delete log.note;
    }
    if (log.sexualActivity !== true) {
      delete log.contraceptionMethods;
    } else if (!log.contraceptionMethods?.length) {
      delete log.contraceptionMethods;
    }
    if (!log.masturbationActivity) delete log.masturbationActivity;
    if (!log.sexToysUsed) delete log.sexToysUsed;
    const previousWeight = dayLog(day).weightKg;
    const weightChanged = previousWeight !== log.weightKg;
    const slices = weightChanged ? ['cycleLog', 'settings', 'habits'] : ['cycleLog'];
    const snapshot = snapshotSlices(slices);
    if (hasAnyLog(log)) S.cycleLog[day] = log;
    else delete S.cycleLog[day];
    if (weightChanged && Object.values(S.cycleLog).some((entry) => Number.isFinite(entry?.weightKg))) {
      syncLatestCycleWeight();
    }
    if (!saveSlicesWithRollback(slices, snapshot, false, 'registro do ciclo')) return;
    ui.cycDay = day;
    ui.dlg = null;
    render();
    toast('Registro do dia atualizado.', 'success');
  },
  'cycle-period': (f, d) => {
    const period = createCyclePeriod(String(d.get('start') || ''), String(d.get('end') || ''), today());
    if (!period)
      return toast(`Informe um intervalo válido, de até ${MAX_CYCLE_PERIOD_DAYS} dias, que termine até hoje.`, 'error');
    const draft = ui.dlg.d;
    const index = Number.isInteger(draft.index) ? draft.index : -1;
    const current = index >= 0 ? S.cycle[index] : null;
    if (
      index >= 0 &&
      (!current || current.start !== draft.originalStart || (current.end || '') !== draft.originalEnd)
    ) {
      return toast('Este período mudou desde que você abriu a edição. Feche e tente novamente.', 'info');
    }
    if (S.cycle.some((item, itemIndex) => itemIndex !== index && cyclePeriodKey(item) === cyclePeriodKey(period))) {
      return toast('Esse período já está registrado.', 'info');
    }
    if (current) S.cycle[index] = { ...current, ...period };
    else S.cycle.push(period);
    ui.cycDay = period.start;
    ui.calMonth = period.start.slice(0, 7);
    ui.dlg = null;
    const saved = saveSlices('cycle');
    render();
    if (saved) toast(current ? 'Período atualizado.' : 'Período registrado.', 'success');
  },
  'cycle-batch': (f, d) => {
    const days = cycleLogDays(String(d.get('start') || ''), String(d.get('end') || ''), today());
    if (!days)
      return toast(
        `Informe um intervalo válido de até ${MAX_CYCLE_LOG_RANGE_DAYS} dias, que termine até hoje.`,
        'error',
      );
    const symptoms = ui.dlg.d.symptoms;
    const selections = Object.fromEntries(
      Object.entries(symptoms).map(([category, values]) => [category, [...new Set(values)]]),
    );
    if (!Object.values(selections).some((values) => values.length))
      return toast('Selecione pelo menos um sintoma.', 'error');
    for (const day of days) {
      S.cycleLog[day] = mergeCycleLogSymptoms(dayLog(day), selections);
    }
    ui.cycDay = days[days.length - 1];
    ui.calMonth = ui.cycDay.slice(0, 7);
    ui.dlg = null;
    const saved = saveSlices('cycleLog');
    render();
    if (saved) toast(`Sintomas adicionados a ${days.length} ${plural(days.length, 'dia', 'dias')}.`, 'success');
  },
};

// Objetivo do Ciclo: data prevista, consultas, horário de onda de calor e cartela.
const cycleGoal = () => S.settings?.prefs?.cycleGoal || { kind: 'track' };
function saveCycleGoal(next, message = '', flashDay = '') {
  const snapshot = snapshotSlices(['settings', 'cycleLog']);
  const slices = applyCycleGoal(S, next, { flashDay });
  if (!saveSlicesWithRollback(slices, snapshot, false, 'objetivo do Ciclo')) return false;
  render();
  if (message) toast(message, 'success');
  return true;
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

Object.assign(CYCLE_FORMS, {
  'cycle-due-date': (f, d) => {
    const dueDate = String(d.get('dueDate') || '');
    if (!pregnancyProgress(dueDate, today()))
      return fieldError('Informe uma data prevista dentro das próximas 40 semanas.', '[name="dueDate"]');
    saveCycleGoal({ ...cycleGoal(), kind: 'pregnant', dueDate }, 'Data prevista salva.');
  },
  'cycle-appointment': (f, d) => {
    const date = String(d.get('date') || ''),
      time = String(d.get('time') || ''),
      title = String(d.get('title') || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fieldError('Informe o dia da consulta.', '[name="date"]');
    if (time && !TIME.test(time)) return fieldError('Informe a hora no formato 14:30.', '[name="time"]');
    const goal = cycleGoal();
    const appointment = {
      id: `${Date.now().toString(36)}`,
      date,
      ...(time ? { time } : {}),
      title: title || 'Consulta',
    };
    if (saveCycleGoal({ ...goal, appointments: [...(goal.appointments || []), appointment] }, 'Consulta salva.'))
      f.reset();
  },
  'cycle-flash-time': (f, d) => {
    const time = String(d.get('time') || '');
    if (!TIME.test(time)) return fieldError('Informe a hora no formato 14:30.', '[name="time"]');
    const day = today();
    saveCycleGoal(withHotFlash(cycleGoal(), day, time), `Onda de calor anotada às ${time}.`, day);
  },
  'cycle-question': (f, d) => {
    const text = String(d.get('text') || '').trim();
    if (!text) return fieldError('Escreva a pergunta que quer levar.', '[name="text"]');
    if ((cycleGoal().questions || []).length >= MAX_QUESTIONS)
      return fieldError(
        `Dá para guardar até ${MAX_QUESTIONS} perguntas. Remova uma para anotar outra.`,
        '[name="text"]',
      );
    if (!saveCycleGoal(withQuestion(cycleGoal(), text), 'Pergunta anotada.')) return;
    f.reset();
    if (ui.dlg?.type === 'cycle-report') {
      ui.dlg.d.html = cycleReportDialogHtml(ui.dlg.d);
      render();
    }
  },
  'cycle-pill': (f, d) => {
    const start = String(d.get('start') || ''),
      active = Number(d.get('active')),
      pause = Number(d.get('pause'));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || start > today())
      return fieldError('Informe o dia em que a cartela atual começou.', '[name="start"]');
    const goal = normalizeCycleGoal({ ...cycleGoal(), pill: { start, active, pause } });
    if (!goal?.pill) return fieldError('Revise os dados da cartela.', '[name="start"]');
    saveCycleGoal(goal, 'Cartela salva.');
  },
});
