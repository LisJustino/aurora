import { today } from '../utils/dates.js';
import { newId } from '../utils/ids.js';
import {
  applyWeightToWaterHabits,
  HABIT_COLORS,
  HABIT_ENTRY_TYPES,
  HABIT_ICON_KEYS,
  habitEntryOptions,
  habitEntryType,
  isWaterHabit,
} from '../features/habits/model.js';
import {
  estimateWaterGoal,
  isValidWaterGoalMl,
  parseWaterMl,
  parseWaterWeightKg,
  waterGoalForHabit,
} from '../features/habits/water-goal.js';
import { weightChange } from '../features/habits/weight-tracking.js';
import { focusQuickActionsTrigger, recordWaterEntry } from './actions.js';
import { norm } from './core.js';
import { dlgClose } from './dialogs.js';
import { restoreSliceSnapshot, saveSlices, saveSlicesWithRollback, snapshotSlices } from './persistence.js';
import { render } from './render.js';
import { toast } from './samples-backup.js';
import { areaOn, fieldError, setAreaEnabled } from './shell.js';
import { currentProfileAge, S, ui } from './state.js';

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
    const tracksWater = Boolean(
      draft?.tracking === 'water' || draft?.waterSuggestion || isWaterHabit(habit) || isWaterHabit({ name }),
    );
    if (!habit && tracksWater) {
      const existingWater = S.habits.find(isWaterHabit);
      if (existingWater) {
        return fieldError(
          existingWater.status === 'archived'
            ? 'Você já tem um hábito de água arquivado. Restaure-o na aba Gerenciar.'
            : 'Você já tem um hábito de água. Edite o existente na aba Gerenciar.',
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
      if (weeklyGoal) habit.weeklyGoal = weeklyGoal;
      else delete habit.weeklyGoal;
    } else {
      habit = {
        id: newId(),
        name: name.slice(0, 60),
        days,
        completions: [],
        entries: [],
        createdAt: Date.now(),
        status: 'active',
        entryType: configuredEntryType,
        ...(configuredEntryType === 'select' ? { entryOptions: configuredEntryOptions } : {}),
        ...look,
        ...(tracksWater ? { tracking: 'water', waterGoalMl } : {}),
        ...(weeklyGoal ? { weeklyGoal } : {}),
      };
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
    render();
    if (saved) toast(isEdit ? 'Hábito atualizado.' : 'Hábito adicionado.', 'success');
  },
};
