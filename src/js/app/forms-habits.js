import { habitCreatedOn } from '../features/habits/dates.js';
import { isDay, pk, today } from '../utils/dates.js';
import { newId } from '../utils/ids.js';
import {
  applyWeightToWaterHabits,
  DEFAULT_HABIT_ICON,
  HABIT_COLORS,
  HABIT_ENTRY_TYPES,
  HABIT_ICON_KEYS,
  HABIT_KINDS,
  HABIT_MOMENT_KEYS,
  habitEntryOptions,
  habitEntryType,
  habitKind,
  isHabitReminderTime,
  isWaterHabit,
  pauseHabitRecord,
  resumeHabitRecord,
} from '../features/habits/model.js';
import {
  estimateWaterGoal,
  isValidWaterGoalMl,
  parseWaterMl,
  parseWaterWeightKg,
  waterGoalForHabit,
} from '../features/habits/water-goal.js';
import {
  HABIT_CHALLENGE_MAX_DAYS,
  HABIT_NOTE_MAX,
  HABIT_NOTES_MAX,
  habitNoteFor,
  newHabitChallenge,
  withHabitNote,
} from '../features/habits/extras.js';
import { weightChange } from '../features/habits/weight-tracking.js';
import { focusQuickActionsTrigger, recordWaterEntry } from './actions.js';
import { norm } from './core.js';
import { dlgClose } from './dialogs.js';
import { restoreSliceSnapshot, saveSlices, saveSlicesWithRollback, snapshotSlices } from './persistence.js';
import { render } from './render.js';
import { toast } from './samples-backup.js';
import { areaOn, fieldError, setAreaEnabled } from './shell.js';
import { currentProfileAge, S, ui, updateSettingsDraft } from './state.js';

export const HABIT_FORMS = {
  habit: (f, d) => {
    const name = String(d.get('name') || '').trim();
    const days = [...new Set(d.getAll('days').map(Number))].sort((a, b) => a - b);
    const weeklyGoal = Number(d.get('weeklyGoal') || 0);
    if (!name) return toast('Dê um nome ao hábito.', 'info');
    if (!days.length || days.some((day) => !Number.isInteger(day) || day < 0 || day > 6))
      return toast('Selecione pelo menos um dia válido.', 'error');
    if (S.habits.some((habit) => norm(habit.name) === norm(name)))
      return toast('Você já acompanha um hábito com esse nome.', 'info');
    S.habits.push({
      id: newId(),
      name: name.slice(0, 60),
      days,
      completions: [],
      createdAt: Date.now(),
      status: 'active',
      ...(weeklyGoal ? { weeklyGoal } : {}),
    });
    f.reset();
    f.querySelectorAll('input[name="days"]').forEach((input) => {
      input.checked = true;
    });
    const saved = saveSlices('habits');
    render();
    if (saved) toast('Hábito adicionado.', 'success');
  },
  // Semana no céu: novo hábito direto na grade (tipo, meta da semana, momento, descanso e lembrete).
  'habit-grid-new': (f, d) => {
    const name = String(d.get('name') || '').trim();
    const type = d.get('habitType');
    const weeklyGoal = Number(d.get('weeklyGoal') || 0);
    const moment = HABIT_MOMENT_KEYS.includes(d.get('moment')) ? d.get('moment') : '';
    const restDays = [...new Set(d.getAll('restDays').map(Number))].sort((a, b) => a - b);
    const reminder = String(d.get('reminder') || '').trim();
    if (!name) return toast('Dê um nome ao hábito.', 'info');
    if (S.habits.some((habit) => norm(habit.name) === norm(name)))
      return toast('Você já acompanha um hábito com esse nome.', 'info');
    if (![3, 5, 7].includes(weeklyGoal)) return toast('Escolha a meta da semana.', 'error');
    if (restDays.some((day) => !Number.isInteger(day) || day < 0 || day > 6))
      return toast('Escolha dias de descanso válidos.', 'error');
    if (reminder && !isHabitReminderTime(reminder)) return toast('Escolha um horário de lembrete válido.', 'error');
    const kind = type === 'tempo' || type === 'contar' ? 'count' : 'do';
    S.habits.push({
      id: newId(),
      name: name.slice(0, 60),
      days: [0, 1, 2, 3, 4, 5, 6],
      completions: [],
      createdAt: Date.now(),
      status: 'active',
      icon: DEFAULT_HABIT_ICON,
      color: HABIT_COLORS[S.habits.length % HABIT_COLORS.length],
      weeklyGoal,
      ...(kind === 'count'
        ? { kind, target: type === 'tempo' ? 10 : 1, ...(type === 'tempo' ? { unit: 'min' } : {}) }
        : {}),
      ...(moment ? { moment } : {}),
      ...(restDays.length ? { restDays } : {}),
      ...(reminder ? { reminders: [{ time: reminder }] } : {}),
    });
    const saved = saveSlices('habits');
    render();
    if (saved) toast('Hábito adicionado à grade.', 'success');
    requestAnimationFrame(() => document.querySelector('.habit-grid-new-name')?.focus());
  },
  'habit-edit': (f, d) => {
    const draft = ui.dlg?.d;
    let habit = S.habits.find((item) => item.id === draft?.id);
    if (draft?.entryPrompt) {
      const entryType = HABIT_ENTRY_TYPES.includes(d.get('entryType')) ? d.get('entryType') : habitEntryType(habit);
      const entryValue = String(d.get('entryValue') || '').trim();
      if (!entryValue)
        return fieldError(
          entryType === 'text' ? 'Escreva o registro de hoje.' : 'Escolha uma opção.',
          '[data-dlg="entryValue"]',
        );
      if (entryType === 'select' && !habitEntryOptions(habit).includes(entryValue)) {
        return fieldError('Escolha uma opção válida.', '[data-dlg="entryValue"]');
      }
      const day = today();
      const snapshot = snapshotSlices(['habits']);
      const entries = (habit.entries || []).filter((entry) => entry.day !== day);
      entries.push({ day, value: entryValue });
      habit.entries = entries.sort((a, b) => a.day.localeCompare(b.day));
      if (!habit.completions.includes(day)) habit.completions = [...habit.completions, day].sort();
      if (!saveSlicesWithRollback(['habits'], snapshot, false, 'o registro do hábito')) return;
      ui.dlg = null;
      render();
      toast(`${entryValue}`, 'success');
      return;
    }
    if (draft?.weightEntry) {
      const weightKg = parseWaterWeightKg(d.get('weightKg'));
      if (weightKg === null) return fieldError('O peso deve estar entre 20 e 400 kg.', '[data-dlg="weightKg"]');
      const day = today();
      const name = String(d.get('name') || '').trim();
      if (!name) return fieldError('Dê um nome ao hábito.', '[data-dlg="name"]');
      const days = [...new Set(d.getAll('days').map(Number))].sort((a, b) => a - b);
      if (!days.length || days.some((value) => !Number.isInteger(value) || value < 0 || value > 6)) {
        return fieldError('Selecione pelo menos um dia válido.', '[name="days"]');
      }
      if (S.habits.some((item) => item.id !== draft?.id && norm(item.name) === norm(name))) {
        return fieldError('Você já acompanha um hábito com esse nome.', '[data-dlg="name"]');
      }
      const change = weightChange(S.weight, day, weightKg);
      const snapshot = snapshotSlices(['habits', 'weight', 'settings']);
      if (habit) {
        habit.name = name.slice(0, 60);
        habit.days = days;
        habit.tracking = 'weight';
        if (!habit.completions.includes(day)) habit.completions = [...habit.completions, day].sort();
      } else {
        habit = {
          id: newId(),
          name: name.slice(0, 60),
          days,
          completions: [day],
          createdAt: Date.now(),
          status: 'active',
          tracking: 'weight',
        };
        S.habits.push(habit);
      }
      const existing = S.weight.find((entry) => entry.date === day);
      if (existing) existing.kg = weightKg;
      else S.weight.push({ id: newId(), date: day, kg: weightKg });
      S.weight.sort((a, b) => a.date.localeCompare(b.date));
      S.settings.profile.weightKg = weightKg;
      const waterGoalMl = applyWeightToWaterHabits(S.habits, weightKg, currentProfileAge(S.settings));
      if (!saveSlicesWithRollback(['habits', 'weight', 'settings'], snapshot, false, 'a pesagem')) return;
      ui.dlg = null;
      render();
      const kg = (value) => value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      const message = !change
        ? `Peso registrado: ${kg(weightKg)} kg.`
        : change.direction === 'loss'
          ? `Você perdeu ${kg(change.difference)} kg desde a última medição.`
          : change.direction === 'gain'
            ? `Você ganhou ${kg(change.difference)} kg desde a última medição.`
            : 'Seu peso permaneceu igual à última medição.';
      const waterNote = waterGoalMl ? ` A meta de água agora é ${waterGoalMl.toLocaleString('pt-BR')} mL.` : '';
      toast(message + waterNote, 'success');
      return;
    }
    const name = String(d.get('name') || '').trim();
    const days = [...new Set(d.getAll('days').map(Number))].sort((a, b) => a - b);
    const weeklyGoal = Number(d.get('weeklyGoal') || 0);
    const pickedIcon = String(d.get('icon') || '');
    const pickedColor = String(d.get('color') || '').toLowerCase();
    const look = {
      ...(HABIT_ICON_KEYS.includes(pickedIcon) ? { icon: pickedIcon } : {}),
      ...(HABIT_COLORS.includes(pickedColor) ? { color: pickedColor } : {}),
    };
    if (!name) return fieldError('Dê um nome ao hábito.', '[data-dlg="name"]');
    const waterWeightInput = String(d.get('waterWeightKg') || '').trim();
    if (
      (draft?.waterSuggestion || draft?.waterWeightPersistent) &&
      waterWeightInput &&
      parseWaterWeightKg(waterWeightInput) === null
    ) {
      return fieldError('O peso deve estar entre 20 e 400 kg.', '[data-dlg="waterWeightKg"]');
    }
    if (!days.length || days.some((day) => !Number.isInteger(day) || day < 0 || day > 6))
      return fieldError('Selecione pelo menos um dia válido.', '[name="days"]');
    if (weeklyGoal && (!Number.isInteger(weeklyGoal) || weeklyGoal < 1 || weeklyGoal > days.length))
      return toast('A meta semanal não pode passar do número de dias escolhidos.', 'error');
    if (S.habits.some((item) => item.id !== draft?.id && norm(item.name) === norm(name)))
      return fieldError('Você já acompanha um hábito com esse nome.', '[data-dlg="name"]');
    if (draft?.id && !habit) return dlgClose();
    let configuredEntryType = habit ? habitEntryType(habit) : 'check';
    let configuredEntryOptions = habit ? habitEntryOptions(habit) : [];
    if (!draft?.weightEntry && !draft?.entryPrompt) {
      const entryType = HABIT_ENTRY_TYPES.includes(d.get('entryType')) ? d.get('entryType') : 'check';
      const entryOptions =
        entryType === 'select'
          ? String(d.get('entryOptions') || '')
              .split('\n')
              .map((option) => option.trim())
              .filter(Boolean)
              .slice(0, 20)
          : [];
      if (entryType === 'select' && entryOptions.length < 2) {
        return fieldError('Informe pelo menos duas opções, uma por linha.', '[data-dlg="entryOptions"]');
      }
      configuredEntryType = entryType;
      configuredEntryOptions = entryOptions;
    }
    // Tipo, meta, momento do dia e pausa com data de volta.
    const special = Boolean(draft?.weightEntry || draft?.waterSuggestion || draft?.tracking);
    const kind = !special && HABIT_KINDS.includes(d.get('kind')) ? d.get('kind') : habit ? habitKind(habit) : 'do';
    const target = kind === 'count' ? Number(d.get('target') ?? habit?.target ?? 1) : null;
    if (kind === 'count' && (!Number.isInteger(target) || target < 1 || target > 9999)) {
      return fieldError('A meta do dia deve ser um número inteiro de 1 a 9.999.', '[data-dlg="target"]');
    }
    const unit =
      kind === 'count'
        ? String(d.get('unit') ?? habit?.unit ?? '')
            .trim()
            .slice(0, 20)
        : '';
    const moment = d.has('moment')
      ? HABIT_MOMENT_KEYS.includes(d.get('moment'))
        ? d.get('moment')
        : ''
      : habit?.moment || '';
    const pausedUntil = d.has('pausedUntil') ? String(d.get('pausedUntil') || '') : (habit?.pausedUntil ?? '');
    if (pausedUntil && (!isDay(pausedUntil) || pausedUntil < today())) {
      return fieldError('Escolha um dia a partir de hoje para a volta.', '[data-dlg="pausedUntil"]');
    }
    const startDate = String(d.get('startDate') || '');
    if (startDate && (!isDay(startDate) || startDate < today())) {
      return fieldError('Escolha um dia a partir de hoje para começar.', '[data-dlg="startDate"]');
    }
    const startsAt = startDate && startDate > today() ? pk(startDate).getTime() : Date.now();
    const challengeRaw = d.has('challengeDays') ? String(d.get('challengeDays') || '') : null;
    const challengeDays = challengeRaw === null ? (habit?.challenge?.days ?? 0) : Number(challengeRaw || 0);
    if (
      challengeDays &&
      (!Number.isInteger(challengeDays) || challengeDays < 2 || challengeDays > HABIT_CHALLENGE_MAX_DAYS)
    )
      return fieldError('Escolha quantos dias dura o desafio.', '[data-dlg="challengeDays"]');
    const tracksWater = Boolean(
      draft?.tracking === 'water' || draft?.waterSuggestion || isWaterHabit(habit) || isWaterHabit({ name }),
    );
    if (!habit && tracksWater) {
      const existingWater = S.habits.find(isWaterHabit);
      if (existingWater) {
        return fieldError(
          existingWater.status === 'archived'
            ? 'Você já tem um hábito de água arquivado. Restaure-o na aba Pausados.'
            : 'Você já tem um hábito de água. Edite o existente na grade da Semana.',
          '[data-dlg="name"]',
        );
      }
    }
    let waterGoalMl = tracksWater
      ? Number(
          d.has('waterGoalMl')
            ? d.get('waterGoalMl')
            : habit
              ? waterGoalForHabit(habit, S.settings.prefs.waterGoalMl)
              : S.settings.prefs.waterGoalMl,
        )
      : null;
    if (tracksWater && !isValidWaterGoalMl(waterGoalMl)) {
      return fieldError('A meta deve ser um valor inteiro entre 500 e 10.000 mL.', '[data-dlg="waterGoalMl"]');
    }
    const persistentWeight = draft?.waterWeightPersistent ? parseWaterWeightKg(waterWeightInput) : null;
    const weightSnapshot =
      draft?.waterWeightPersistent && waterWeightInput && persistentWeight !== null
        ? snapshotSlices(['habits', 'settings'])
        : null;
    if (draft?.waterWeightPersistent && waterWeightInput && persistentWeight !== null) {
      S.settings.profile.weightKg = persistentWeight;
      if (!draft.waterGoalEdited) {
        const estimate = estimateWaterGoal({ weightKg: persistentWeight, age: currentProfileAge(S.settings) });
        if (estimate) waterGoalMl = estimate.ml;
      }
    }
    const recordWaterAfterSave = !draft?.id && draft?.recordWaterAfterSave === true;
    const enableHabits = recordWaterAfterSave && draft.enableHabits && !areaOn('habits');
    const slices = ['habits', ...(enableHabits || draft?.waterWeightPersistent ? ['settings'] : [])];
    const snapshot = recordWaterAfterSave ? snapshotSlices(slices) : weightSnapshot;
    const isEdit = Boolean(habit);
    if (habit) {
      Object.assign(habit, {
        name: name.slice(0, 60),
        days,
        ...look,
        entryType: configuredEntryType,
        ...(configuredEntryType === 'select' ? { entryOptions: configuredEntryOptions } : { entryOptions: [] }),
        ...(tracksWater ? { tracking: 'water', waterGoalMl } : {}),
      });
      delete habit.remind;
      applyHabitShape(habit, { kind, target, unit, moment });
      if (pausedUntil && pausedUntil !== habit.pausedUntil) {
        pauseHabitRecord(habit, today());
        habit.pausedUntil = pausedUntil;
      } else if (!pausedUntil && habit.pausedUntil) {
        delete habit.pausedUntil;
        if (habit.status === 'paused') resumeHabitRecord(habit, today());
      }
      if (weeklyGoal) habit.weeklyGoal = weeklyGoal;
      else delete habit.weeklyGoal;
      applyHabitChallenge(habit, challengeDays);
      if (d.has('startDate') && habitCreatedOn(habit) > today()) habit.createdAt = startsAt;
    } else {
      habit = {
        id: newId(),
        name: name.slice(0, 60),
        days,
        completions: [],
        entries: [],
        createdAt: startsAt,
        status: 'active',
        entryType: configuredEntryType,
        ...(configuredEntryType === 'select' ? { entryOptions: configuredEntryOptions } : {}),
        ...look,
        ...(tracksWater ? { tracking: 'water', waterGoalMl } : {}),
        ...(weeklyGoal ? { weeklyGoal } : {}),
      };
      applyHabitShape(habit, { kind, target, unit, moment });
      applyHabitChallenge(habit, challengeDays);
      S.habits.push(habit);
    }
    if (recordWaterAfterSave) {
      if (enableHabits) {
        if (!setAreaEnabled(S.settings, 'habits', true)) {
          restoreSliceSnapshot(snapshot);
          return toast('Não foi possível ativar Hábitos para acompanhar a água.', 'error');
        }
      }
      if (!saveSlicesWithRollback(slices, snapshot, false, 'o acompanhamento de água')) return;
      ui.dlg = null;
      render();
      if (recordWaterEntry(parseWaterMl('250'), habit)) focusQuickActionsTrigger();
      return;
    }
    ui.dlg = null;
    const saved = snapshot
      ? saveSlicesWithRollback(slices, snapshot, false, 'o peso e a meta de água')
      : saveSlices('habits');
    // Uma meta de água só: a do hábito vale também nos Ajustes.
    if (saved && tracksWater && S.settings.prefs.waterGoalMl !== waterGoalMl)
      updateSettingsDraft((settings) => {
        settings.prefs.waterGoalMl = waterGoalMl;
      }, false);
    render();
    if (saved) toast(isEdit ? 'Hábito atualizado.' : 'Hábito adicionado.', 'success');
  },
};

// Desafio: o mesmo número de dias mantém a contagem; outro número recomeça hoje.
function applyHabitChallenge(habit, days) {
  if (!days) delete habit.challenge;
  else if (habit.challenge?.days !== days) habit.challenge = newHabitChallenge(days, today());
}

function applyHabitShape(habit, { kind, target, unit, moment }) {
  if (kind && kind !== 'do') habit.kind = kind;
  else delete habit.kind;
  if (kind === 'count') {
    habit.target = target;
    if (unit) habit.unit = unit;
    else delete habit.unit;
  } else {
    delete habit.target;
    delete habit.unit;
    delete habit.amounts;
  }
  if (moment) habit.moment = moment;
  else delete habit.moment;
}

// Folha do bloco Corpo: peso de hoje (opcional) e meta de peso (opcional).
HABIT_FORMS['body-weight'] = (f, d) => {
  const weightInput = String(d.get('weightKg') || '').trim();
  const goalInput = String(d.get('goalKg') || '').trim();
  const weightKg = weightInput ? parseWaterWeightKg(weightInput) : null;
  if (weightInput && weightKg === null) return fieldError('O peso deve estar entre 20 e 400 kg.', '[name="weightKg"]');
  const goalKg = goalInput ? parseWaterWeightKg(goalInput) : null;
  if (goalInput && goalKg === null) return fieldError('A meta deve estar entre 20 e 400 kg.', '[name="goalKg"]');
  const day = today();
  const snapshot = snapshotSlices(['weight', 'settings', 'habits']);
  if (weightKg !== null) {
    const existing = S.weight.find((entry) => entry.date === day);
    if (existing) existing.kg = weightKg;
    else S.weight.push({ id: newId(), date: day, kg: weightKg });
    S.weight.sort((a, b) => a.date.localeCompare(b.date));
    S.settings.profile.weightKg = weightKg;
    applyWeightToWaterHabits(S.habits, weightKg, currentProfileAge(S.settings));
    const weightHabit = S.habits.find((item) => item.tracking === 'weight' && (item.status || 'active') === 'active');
    if (weightHabit && !weightHabit.completions.includes(day))
      weightHabit.completions = [...weightHabit.completions, day].sort();
  }
  S.settings.prefs.weightGoalKg = goalKg;
  S.settings.weightTracking = true;
  if (!saveSlicesWithRollback(['weight', 'settings', 'habits'], snapshot, false, 'o peso')) return;
  ui.dlg = null;
  render();
  toast(weightKg !== null ? 'Peso registrado.' : 'Meta de peso salva.', 'success');
};

// Anotação do dia na ficha do hábito: uma linha curta, que aparece no calendário.
HABIT_FORMS['habit-note'] = (f, d) => {
  const habit = S.habits.find((item) => item.id === f.dataset.id);
  if (!habit) return;
  const text = String(d.get('note') || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length > HABIT_NOTE_MAX)
    return fieldError(`A anotação pode ter até ${HABIT_NOTE_MAX} caracteres.`, '[name="note"]');
  const day = today();
  const had = Boolean(habitNoteFor(habit, day));
  if (!text && !had) return toast('Escreva a anotação antes de salvar.', 'info');
  const notes = withHabitNote(habit.notes, day, text);
  if (notes.length > HABIT_NOTES_MAX) return toast('As anotações deste hábito chegaram ao limite.', 'warning');
  const snapshot = snapshotSlices(['habits']);
  if (notes.length) habit.notes = notes;
  else delete habit.notes;
  if (!saveSlicesWithRollback(['habits'], snapshot, true, 'a anotação')) return;
  toast(text ? 'Anotação salva.' : 'Anotação apagada.', 'success');
};
