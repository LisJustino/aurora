import { addDays, isDay, isoDay, pk, shortDate, today } from '../utils/dates.js';
import { newId } from '../utils/ids.js';
import {
  DEFAULT_HABIT_COLOR,
  DEFAULT_HABIT_ICON,
  HABIT_COLORS,
  HABIT_GRID_WEEK_MAX,
  HABIT_GRID_WEEK_MIN,
  habitEntryForDay,
  habitEntryOptions,
  habitEntryType,
  habitAmountFor,
  habitCountStep,
  habitIsRestDay,
  habitIsSkipped,
  habitKind,
  isWaterHabit,
  addHabitAmount,
  HABIT_TABS,
  isWeightHabit,
  pauseAllActiveHabits,
  HABIT_PAUSE_REASONS,
  pauseHabitRecord,
  resumeAllPausedHabits,
  resumeHabitRecord,
  SUGGESTED_HABITS,
} from '../features/habits/model.js';
import { habitStartedOnOrBefore } from '../features/habits/dates.js';
import { HABIT_SLIPS_MAX, toggleHabitSlip } from '../features/habits/extras.js';
import { parseWaterMl, waterGoalForHabit, waterGoalReached, waterMlForDay } from '../features/habits/water-goal.js';
import { ACTIONS, focusQuickActionsTrigger, recordWaterEntry } from './actions.js';
import { plural } from './core.js';
import { applyBulkHabits, askDiscardDialog, dlgOpen, requestActionConfirmation } from './dialogs.js';
import { shiftMonth } from './finance-view.js';
import { OTHER_DAY_SPAN } from './habit-other-day.js';
import { requestHabitsTemplate, undoLastWaterEntry, updateHabitIdeaFilters } from './habits.js';
import { habitCompletedFor } from './home.js';
import {
  commit,
  createTrashRecord,
  moveRecordsToTrash,
  restoreSliceSnapshot,
  restoreTrashEntry,
  saveSlicesWithRollback,
  snapshotSlices,
} from './persistence.js';
import { nav, render } from './render.js';
import { toast } from './samples-backup.js';
import { areaOn, completionFeedback, vibrateFeedback } from './shell.js';
import { S, ui } from './state.js';

// Semana no céu: registra água num dia da semana mostrada na grade (não só hoje).
function recordWaterEntryForDay(amount, habit, day) {
  const target = waterGoalForHabit(habit, S.settings.prefs.waterGoalMl);
  const total = waterMlForDay(S.water, day) + amount;
  const completing = Boolean(
    habit &&
    waterGoalReached(total, target) &&
    habit.days.includes(pk(day).getDay()) &&
    !habitIsSkipped(habit, day, day) &&
    !habit.completions.includes(day),
  );
  const slices = ['water', ...(completing ? ['habits'] : [])];
  const snapshot = snapshotSlices(slices);
  const at = pk(day);
  at.setHours(12, 0, 0, 0);
  const entryId = newId();
  S.water.push({ id: entryId, ml: amount, at: at.toISOString() });
  if (completing) habit.completions.push(day);
  if (!saveSlicesWithRollback(slices, snapshot, false, 'o registro de água')) return false;
  render();
  vibrateFeedback(completing ? 'success' : 'light');
  toast(
    completing
      ? `Meta diária atingida! ${amount.toLocaleString('pt-BR')} mL registrados.`
      : `${amount.toLocaleString('pt-BR')} mL registrados.`,
    'success',
    () => {
      const undoSnapshot = snapshotSlices(slices);
      S.water = S.water.filter((entry) => entry.id !== entryId);
      if (completing) habit.completions = habit.completions.filter((item) => item !== day);
      if (saveSlicesWithRollback(slices, undoSnapshot, false, 'o registro de água')) render();
    },
  );
  return true;
}

// Semana no céu: tira o último registro de água de um dia (modo Corrigir da grade).
function removeLastWaterEntryForDay(day, habit) {
  const entries = S.water
    .filter(
      (entry) => typeof entry?.at === 'string' && Number.isFinite(Date.parse(entry.at)) && isoDay(entry.at) === day,
    )
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const last = entries.at(-1);
  if (!last) return false;
  const target = waterGoalForHabit(habit, S.settings.prefs.waterGoalMl);
  const totalAfter = waterMlForDay(S.water, day) - Math.round(last.ml);
  const uncompleting = Boolean(habit && habit.completions.includes(day) && !waterGoalReached(totalAfter, target));
  const slices = ['water', ...(uncompleting ? ['habits'] : [])];
  const snapshot = snapshotSlices(slices);
  S.water = S.water.filter((entry) => entry.id !== last.id);
  if (uncompleting) habit.completions = habit.completions.filter((completed) => completed !== day);
  if (!saveSlicesWithRollback(slices, snapshot, false, 'a remoção do registro de água')) return false;
  render();
  toast(`${Math.round(last.ml).toLocaleString('pt-BR')} mL removidos do dia.`, 'success');
  return true;
}

export const HABIT_ACTIONS = {
  'quick-action-water': (el) => {
    const habit = S.habits.find((item) => isWaterHabit(item) && item.status === 'active');
    ui.quickActionsOpen = false;
    if (!habit && !S.habits.some(isWaterHabit)) {
      dlgOpen('habit-edit', {
        name: 'Beber água',
        days: [0, 1, 2, 3, 4, 5, 6],
        weeklyGoal: '',
        icon: 'droplet',
        color: HABIT_COLORS[S.habits.length % HABIT_COLORS.length],
        tracking: 'water',
        waterGoalMl: S.settings.prefs.waterGoalMl,
        enableHabits: !areaOn('habits'),
        recordWaterAfterSave: true,
      });
      return;
    }
    const fromQuickMenu = Boolean(el?.closest?.('#quick-actions-menu'));
    render();
    const amount = parseWaterMl('250');
    if (amount === null) return toast('Não foi possível registrar um copo de água.', 'error');
    recordWaterEntry(amount, habit);
    if (fromQuickMenu) focusQuickActionsTrigger();
  },
  // Primeiros passos: criar o hábito de água já com a meta; se ele existir, abre Hábitos.
  'first-steps-water': () => {
    if (S.habits.some(isWaterHabit)) return nav('/habitos');
    dlgOpen('habit-edit', {
      name: 'Beber água',
      days: [0, 1, 2, 3, 4, 5, 6],
      weeklyGoal: '',
      icon: 'droplet',
      color: HABIT_COLORS[S.habits.length % HABIT_COLORS.length],
      tracking: 'water',
      waterGoalMl: S.settings.prefs.waterGoalMl,
      enableHabits: !areaOn('habits'),
    });
  },
  'habit-bulk': () => dlgOpen('habitbulk', { step: 'edit', text: '', rows: [] }),
  'habitbulk-back': () => {
    if (ui.dlg?.type === 'habitbulk') {
      ui.dlg.d.step = 'edit';
      render();
    }
  },
  'habitbulk-apply': () => applyBulkHabits(),
  'water-other': () => {
    ui.waterOther = !ui.waterOther;
    render();
    if (ui.waterOther) requestAnimationFrame(() => document.querySelector('.water-card-other input')?.focus());
  },
  'water-quick': (el) => {
    // Sem id: registro solto de água (quem não tem o hábito de água).
    const habit = el.dataset.id ? S.habits.find((item) => item.id === el.dataset.id) : null;
    if (el.dataset.id && (!habit || !isWaterHabit(habit) || habit.status !== 'active')) {
      return toast('Este hábito de água não está disponível para registro.', 'info');
    }
    const amount = parseWaterMl(el.dataset.ml);
    if (amount === null) return toast('Não foi possível registrar essa quantidade.', 'error');
    recordWaterEntry(amount, habit);
  },
  'water-undo': (el) => {
    const habit = el.dataset.id ? S.habits.find((item) => item.id === el.dataset.id) : null;
    if (el.dataset.id && (!habit || !isWaterHabit(habit))) return;
    undoLastWaterEntry(habit);
  },
  'habit-idea': (el) => {
    const idea = SUGGESTED_HABITS.find((item) => item.id === el.dataset.id);
    if (!idea) return;
    dlgOpen('habit-edit', {
      name: idea.name,
      suggestionDescription: idea.description,
      days: [0, 1, 2, 3, 4, 5, 6],
      weeklyGoal: '',
      icon: idea.icon,
      color: idea.color,
      ...(idea.id === 'water'
        ? {
            waterSuggestion: true,
            waterWeightKg: '',
            waterGoalMl: S.settings.prefs.waterGoalMl,
            waterGoalEdited: false,
          }
        : {}),
      ...(idea.id === 'weight' ? { tracking: 'weight', weightEntry: true, weightKg: '' } : {}),
    });
  },
  'habit-idea-preview': (el) => {
    const id = String(el.dataset.id || '');
    ui.habitIdeaOpen = ui.habitIdeaOpen === id ? '' : id;
    render();
  },
  'habit-ideas-clear': () => {
    ui.habitIdeaCategory = 'all';
    ui.habitIdeaTag = 'all';
    ui.habitIdeaQuery = '';
    const search = document.querySelector('[data-input="habit-ideas-search"]');
    if (search) search.value = '';
    document.querySelectorAll('select[data-change^="habit-idea-"]').forEach((select) => {
      select.value = 'all';
    });
    updateHabitIdeaFilters();
  },
  'habit-ideas-expand': () => {
    ui.habitIdeasExpanded = !ui.habitIdeasExpanded;
    updateHabitIdeaFilters();
  },
  // Hábito de quantidade: soma 1 no dia; ao chegar na meta, o dia fica feito.
  'habit-count-add': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    const day = today();
    if (!habit || (habit.status || 'active') !== 'active' || !habit.days.includes(pk(day).getDay())) return;
    if (habitIsSkipped(habit, day, day)) return;
    const snapshot = snapshotSlices(['habits']);
    const wasDone = habit.completions.includes(day);
    if (!addHabitAmount(habit, day, 1)) return;
    if (!saveSlicesWithRollback(['habits'], snapshot, true, 'a quantidade do hábito')) return;
    vibrateFeedback('light');
    if (!wasDone && habit.completions.includes(day)) {
      completionFeedback(`[data-habit-id="${habit.id}"] .habit-mark`);
      toast('Meta do dia atingida', 'success');
    }
  },
  'habit-check': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    if (!habit || (habit.status || 'active') !== 'active' || !habit.days.includes(pk(today()).getDay())) return;
    const day = today();
    if (isWeightHabit(habit)) {
      const todayEntry = S.weight.find((entry) => entry.date === day);
      dlgOpen('habit-edit', {
        id: habit.id,
        name: habit.name,
        days: [...habit.days],
        weeklyGoal: habit.weeklyGoal || '',
        tracking: 'weight',
        weightEntry: true,
        weightKg: todayEntry ? String(todayEntry.kg).replace('.', ',') : '',
        icon: habit.icon || DEFAULT_HABIT_ICON,
        color: habit.color || DEFAULT_HABIT_COLOR,
      });
      return;
    }
    const entryType = habitEntryType(habit);
    if (entryType !== 'check' && !habit.completions.includes(day)) {
      dlgOpen('habit-edit', {
        id: habit.id,
        name: habit.name,
        days: [...habit.days],
        weeklyGoal: habit.weeklyGoal || '',
        entryType,
        entryOptions: habitEntryOptions(habit),
        entryValue: habitEntryForDay(habit, day),
        entryPrompt: entryType === 'text' ? 'Registro de hoje' : 'Escolha o registro de hoje',
        icon: habit.icon || DEFAULT_HABIT_ICON,
        color: habit.color || DEFAULT_HABIT_COLOR,
      });
      return;
    }
    if (habitIsSkipped(habit, day, day)) return;
    // Quantidade: desmarcar zera o dia (o "+1" é que soma).
    if (habitKind(habit) === 'count' && habit.completions.includes(day)) {
      const countSnapshot = snapshotSlices(['habits']);
      addHabitAmount(habit, day, -habitAmountFor(habit, day));
      habit.completions = habit.completions.filter((completed) => completed !== day);
      saveSlicesWithRollback(['habits'], countSnapshot, true, 'a quantidade do hábito');
      return;
    }
    const completing = !habit.completions.includes(day);
    const previousCelebrationDay = ui.habitCelebrationDay;
    const snapshot = snapshotSlices(['habits']);
    habit.completions = habit.completions.includes(day)
      ? habit.completions.filter((completed) => completed !== day)
      : [...habit.completions, day];
    const scheduledToday = S.habits.filter(
      (item) =>
        (item.status || 'active') === 'active' &&
        item.days.includes(pk(day).getDay()) &&
        !habitIsSkipped(item, day, day),
    );
    ui.habitCelebrationDay =
      completing && scheduledToday.length > 0 && scheduledToday.every((item) => habitCompletedFor(item, day))
        ? day
        : '';
    if (!saveSlicesWithRollback(['habits'], snapshot, true, 'a marcação do hábito')) {
      ui.habitCelebrationDay = previousCelebrationDay;
      return;
    }
    if (completing) {
      vibrateFeedback(ui.habitCelebrationDay === day ? 'success' : 'light');
      completionFeedback(`[data-habit-id="${habit.id}"] .habit-circle`);
      toast('Hábito marcado como concluído.', 'action', () => {
        const currentHabit = S.habits.find((item) => item.id === habit.id);
        if (!currentHabit || !currentHabit.completions.includes(day)) return;
        const undoSnapshot = snapshotSlices(['habits']);
        currentHabit.completions = currentHabit.completions.filter((completed) => completed !== day);
        ui.habitCelebrationDay = '';
        saveSlicesWithRollback(['habits'], undoSnapshot, true, 'a marcação do hábito');
      });
    }
  },
  'habit-skip': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    const day = today();
    if (
      !habit ||
      (habit.status || 'active') !== 'active' ||
      !habit.days.includes(pk(day).getDay()) ||
      habit.completions.includes(day)
    )
      return;
    const skipped = new Set(habit.skipped || []);
    const undoSkip = skipped.has(day);
    if (undoSkip) skipped.delete(day);
    else {
      if (skipped.size >= 10000)
        return toast('O histórico de dias pulados chegou ao limite de 10.000 registros.', 'warning');
      skipped.add(day);
    }
    const snapshot = snapshotSlices(['habits']);
    habit.skipped = [...skipped].sort();
    if (!saveSlicesWithRollback(['habits'], snapshot, true, 'a alteração do dia pulado')) return;
    toast(
      undoSkip ? 'Pulo removido.' : 'Hoje foi marcado como dia pulado.',
      undoSkip ? 'success' : 'action',
      undoSkip
        ? null
        : () => {
            const currentHabit = S.habits.find((item) => item.id === habit.id);
            if (!currentHabit || !(currentHabit.skipped || []).includes(day)) return;
            const undoSnapshot = snapshotSlices(['habits']);
            currentHabit.skipped = currentHabit.skipped.filter((skippedDay) => skippedDay !== day);
            saveSlicesWithRollback(['habits'], undoSnapshot, true, 'a marcação do dia pulado');
          },
    );
  },
  'habit-day': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    const day = el.dataset.d;
    if (
      !habit ||
      (habit.status || 'active') !== 'active' ||
      !isDay(day) ||
      day > today() ||
      !habit.days.includes(pk(day).getDay())
    )
      return;
    const had = habit.completions.includes(day);
    const hadSkip = (habit.skipped || []).includes(day);
    habit.completions = had ? habit.completions.filter((item) => item !== day) : [...habit.completions, day].sort();
    if (hadSkip && !had) habit.skipped = habit.skipped.filter((item) => item !== day);
    commit('habits');
    if (!had) {
      vibrateFeedback('light');
      completionFeedback(`.habit-dot[data-id="${habit.id}"][data-d="${day}"]`);
    }
    toast(
      had ? `Marcação de ${shortDate(day)} removida.` : `${habit.name} marcado · ${shortDate(day)}`,
      'action',
      () => {
        habit.completions = had ? [...habit.completions, day].sort() : habit.completions.filter((item) => item !== day);
        if (hadSkip) habit.skipped = [...new Set([...(habit.skipped || []), day])].sort();
        commit('habits');
      },
    );
  },
  'habit-tab': (el) => {
    if (!HABIT_TABS.some(([key]) => key === el.dataset.t)) return;
    ui.habitTab = el.dataset.t;
    render();
    // O botão de sugestões fica no fim da lista: sem voltar ao topo, as ideias abririam pela metade.
    if (ui.habitTab === 'explorar') window.scrollTo(0, 0);
    requestAnimationFrame(() => {
      const selected = document.querySelector(`.habit-tab[data-t="${ui.habitTab}"]`);
      selected?.focus({ preventScroll: true });
      selected?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  },
  // Semana no céu: modo de toque da grade (Marcar / "Hoje não" / Corrigir).
  'habit-grid-mode': (el) => {
    const mode = el.dataset.m;
    if (!['mark', 'skip', 'correct'].includes(mode)) return;
    ui.habitGridMode = mode;
    render();
  },
  // Semana no céu: anda pelas semanas (−3 a +1).
  'habit-week-nav': (el) => {
    const current = Number.isInteger(ui.habitWeekOffset) ? ui.habitWeekOffset : 0;
    const next = Math.min(
      HABIT_GRID_WEEK_MAX,
      Math.max(HABIT_GRID_WEEK_MIN, current + (Number(el.dataset.n) < 0 ? -1 : 1)),
    );
    if (next === current) return;
    ui.habitWeekOffset = next;
    render();
    requestAnimationFrame(() =>
      document.querySelector(`.habit-grid-nav[data-n="${el.dataset.n}"]`)?.focus({ preventScroll: true }),
    );
  },
  // Semana no céu: a meta semanal cicla 3–7 (limitada aos dias do hábito).
  'habit-meta-cycle': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    if (!habit || (habit.status || 'active') !== 'active') return;
    const max = Math.min(7, habit.days.length);
    if (max < 3) return;
    const current = Number.isInteger(habit.weeklyGoal) ? habit.weeklyGoal : 0;
    const next = current >= max ? 3 : Math.max(3, current + 1);
    const snapshot = snapshotSlices(['habits']);
    habit.weeklyGoal = next;
    if (!saveSlicesWithRollback(['habits'], snapshot, true, 'a meta semanal do hábito')) return;
    toast(`Meta semanal de ${habit.name}: ${next}× por semana.`, 'success');
  },
  'body-weight-open': () => dlgOpen('body-weight', {}),
  // Semana no céu: tocar numa célula da grade — o comportamento depende do modo de toque.
  'habit-grid-cell': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    const day = el.dataset.d;
    if (!habit || (habit.status || 'active') !== 'active' || !isDay(day)) return;
    if (!habitStartedOnOrBefore(habit, day) || !habit.days.includes(pk(day).getDay())) return;
    const mode = ui.habitGridMode === 'skip' || ui.habitGridMode === 'correct' ? ui.habitGridMode : 'mark';
    const future = day > today();
    if (habitIsRestDay(habit, day)) return;
    if (mode === 'skip') {
      if (habitCompletedFor(habit, day)) return;
      const skipped = new Set(habit.skipped || []);
      const undoSkip = skipped.has(day);
      if (undoSkip) skipped.delete(day);
      else {
        if (skipped.size >= 10000)
          return toast('O histórico de dias pulados chegou ao limite de 10.000 registros.', 'warning');
        skipped.add(day);
      }
      const snapshot = snapshotSlices(['habits']);
      habit.skipped = [...skipped].sort();
      if (!saveSlicesWithRollback(['habits'], snapshot, true, 'a alteração do dia pulado')) return;
      toast(
        undoSkip ? 'Pulo removido.' : `${shortDate(day)} marcado como dia pulado.`,
        undoSkip ? 'success' : 'action',
        undoSkip
          ? null
          : () => {
              const currentHabit = S.habits.find((item) => item.id === habit.id);
              if (!currentHabit || !(currentHabit.skipped || []).includes(day)) return;
              const undoSnapshot = snapshotSlices(['habits']);
              currentHabit.skipped = currentHabit.skipped.filter((skippedDay) => skippedDay !== day);
              saveSlicesWithRollback(['habits'], undoSnapshot, true, 'a marcação do dia pulado');
            },
      );
      return;
    }
    if (future) return;
    if (mode === 'correct') {
      if (isWaterHabit(habit)) {
        removeLastWaterEntryForDay(day, habit);
        return;
      }
      if (habitKind(habit) === 'count') {
        if (habitAmountFor(habit, day) <= 0) return;
        const snapshot = snapshotSlices(['habits']);
        addHabitAmount(habit, day, -habitCountStep(habit));
        if (!saveSlicesWithRollback(['habits'], snapshot, true, 'a correção da quantidade')) return;
        toast('Quantidade corrigida.', 'success');
        return;
      }
      if (habitKind(habit) === 'avoid') {
        if (!(habit.slips || []).includes(day)) return;
        const snapshot = snapshotSlices(['habits']);
        toggleHabitSlip(habit, day);
        saveSlicesWithRollback(['habits'], snapshot, true, 'a recaída');
        toast('Recaída removida.', 'success');
        return;
      }
      if (isWeightHabit(habit)) return;
      if (!habit.completions.includes(day)) return;
      const snapshot = snapshotSlices(['habits']);
      habit.completions = habit.completions.filter((item) => item !== day);
      saveSlicesWithRollback(['habits'], snapshot, true, 'a marcação do hábito');
      return;
    }
    if (isWeightHabit(habit)) {
      if (day === today()) dlgOpen('body-weight', {});
      return;
    }
    if (isWaterHabit(habit)) {
      recordWaterEntryForDay(250, habit, day);
      return;
    }
    if (habitKind(habit) === 'count') {
      const snapshot = snapshotSlices(['habits']);
      const wasDone = habit.completions.includes(day);
      if (!addHabitAmount(habit, day, habitCountStep(habit))) return;
      if (!saveSlicesWithRollback(['habits'], snapshot, true, 'a quantidade do hábito')) return;
      vibrateFeedback('light');
      if (!wasDone && habit.completions.includes(day)) {
        completionFeedback(`[data-habit-id="${habit.id}"] .habit-grid-cell[data-d="${day}"]`);
        toast('Meta do dia atingida', 'success');
      }
      return;
    }
    if (habitKind(habit) === 'avoid') {
      const snapshot = snapshotSlices(['habits']);
      const had = (habit.slips || []).includes(day);
      if (!had && (habit.slips || []).length >= HABIT_SLIPS_MAX)
        return toast('O histórico de recaídas chegou ao limite.', 'warning');
      toggleHabitSlip(habit, day);
      if (!saveSlicesWithRollback(['habits'], snapshot, true, 'a recaída')) return;
      toast(
        had ? 'Recaída removida.' : 'Recaída anotada. A contagem recomeça hoje, e o histórico continua.',
        had ? 'success' : 'info',
      );
      return;
    }
    const had = habit.completions.includes(day);
    const hadSkip = (habit.skipped || []).includes(day);
    const snapshot = snapshotSlices(['habits']);
    habit.completions = had ? habit.completions.filter((item) => item !== day) : [...habit.completions, day].sort();
    if (hadSkip && !had) habit.skipped = habit.skipped.filter((item) => item !== day);
    if (!saveSlicesWithRollback(['habits'], snapshot, true, 'a marcação do hábito')) return;
    if (!had) {
      vibrateFeedback('light');
      completionFeedback(`.habit-grid-cell[data-id="${habit.id}"][data-d="${day}"]`);
    }
    toast(
      had ? `Marcação de ${shortDate(day)} removida.` : `${habit.name} marcado · ${shortDate(day)}`,
      'action',
      () => {
        const currentHabit = S.habits.find((item) => item.id === habit.id);
        if (!currentHabit) return;
        currentHabit.completions = had
          ? [...currentHabit.completions, day].sort()
          : currentHabit.completions.filter((item) => item !== day);
        if (hadSkip) currentHabit.skipped = [...new Set([...(currentHabit.skipped || []), day])].sort();
        commit('habits');
      },
    );
  },
  // Empilhar hábitos: marcar o próximo da pilha (ou abrir o registro dele).
  'habit-stack-mark': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    const day = today();
    if (!habit || (habit.status || 'active') !== 'active' || !habit.days.includes(pk(day).getDay())) return;
    if (habitCompletedFor(habit, day) || habitIsSkipped(habit, day, day)) return;
    ui.habitStackDismissed = { ...(ui.habitStackDismissed || {}), [habit.id]: day };
    if (isWaterHabit(habit)) {
      recordWaterEntry(250, habit);
      return;
    }
    if (habitKind(habit) === 'count') {
      const snapshot = snapshotSlices(['habits']);
      const wasDone = habit.completions.includes(day);
      if (!addHabitAmount(habit, day, habitCountStep(habit))) return;
      if (!saveSlicesWithRollback(['habits'], snapshot, true, 'a quantidade do hábito')) return;
      if (!wasDone && habit.completions.includes(day)) toast('Meta do dia atingida', 'success');
      else render();
      return;
    }
    if (habitEntryType(habit) !== 'check') {
      ACTIONS['habit-check']?.(el);
      return;
    }
    const snapshot = snapshotSlices(['habits']);
    habit.completions = [...habit.completions, day].sort();
    if (!saveSlicesWithRollback(['habits'], snapshot, true, 'a marcação do hábito')) return;
    vibrateFeedback('light');
    toast('Hábito marcado como concluído.', 'success');
  },
  // Empilhar hábitos: deixar a sugestão para depois (some só hoje).
  'habit-stack-later': (el) => {
    ui.habitStackDismissed = { ...(ui.habitStackDismissed || {}), [el.dataset.id]: today() };
    render();
  },
  'habit-detail-open': (el) => {
    if (!S.habits.some((habit) => habit.id === el.dataset.id)) return;
    dlgOpen('habit-detail', { id: el.dataset.id });
  },
  'habit-history-open': (el) => {
    if (!S.habits.some((habit) => habit.id === el.dataset.id)) return;
    if (ui.dlg?.type === 'habit-detail') ui.dlg = null;
    ui.habitHistoryId = el.dataset.id;
    ui.habitTab = 'constancia';
    render();
    requestAnimationFrame(() => {
      const section = document.getElementById('habit-history-title');
      section?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      document.querySelector(`.habit-history-chip[data-id="${ui.habitHistoryId}"]`)?.focus({ preventScroll: true });
    });
  },
  'habit-week-toggle': (el) => {
    const id = el.dataset.id;
    if (!S.habits.some((habit) => habit.id === id)) return;
    ui.habitWeekOpen[id] = !ui.habitWeekOpen[id];
    render();
    requestAnimationFrame(() =>
      document.querySelector(`.habit-week-toggle[data-id="${id}"]`)?.focus({ preventScroll: true }),
    );
  },
  'habit-history-pick': (el) => {
    if (!S.habits.some((habit) => habit.id === el.dataset.id)) return;
    ui.habitHistoryId = el.dataset.id;
    render();
    requestAnimationFrame(() =>
      document.querySelector(`.habit-history-chip[data-id="${ui.habitHistoryId}"]`)?.focus({ preventScroll: true }),
    );
  },
  'habit-other-open': () => {
    const current = today();
    dlgOpen('habit-other-day', { day: addDays(current, -1), end: current });
  },
  'habit-other-pick': (el) => {
    if (ui.dlg?.type !== 'habit-other-day' || !isDay(el.dataset.d) || el.dataset.d > today()) return;
    ui.dlg.d.day = el.dataset.d;
    render();
    requestAnimationFrame(() =>
      document.querySelector(`.habit-day-option[data-d="${ui.dlg?.d.day}"]`)?.focus({ preventScroll: true }),
    );
  },
  'habit-other-shift': (el) => {
    const d = ui.dlg?.type === 'habit-other-day' ? ui.dlg.d : null;
    if (!d) return;
    const end = addDays(d.end, Number(el.dataset.n) < 0 ? -OTHER_DAY_SPAN : OTHER_DAY_SPAN);
    d.end = end > today() ? today() : end;
    const first = addDays(d.end, 1 - OTHER_DAY_SPAN);
    if (d.day > d.end) d.day = d.end;
    if (d.day < first) d.day = first;
    render();
  },
  'habit-other-toggle': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    const day = el.dataset.d;
    if (
      !habit ||
      (habit.status || 'active') !== 'active' ||
      !isDay(day) ||
      day > today() ||
      !habit.days.includes(pk(day).getDay())
    )
      return;
    const had = habit.completions.includes(day);
    habit.completions = had ? habit.completions.filter((item) => item !== day) : [...habit.completions, day].sort();
    if (!had && (habit.skipped || []).includes(day)) habit.skipped = habit.skipped.filter((item) => item !== day);
    commit('habits');
    if (!had) vibrateFeedback('light');
    requestAnimationFrame(() =>
      document
        .querySelector(`.habit-other-item[data-id="${habit.id}"][data-d="${day}"]`)
        ?.focus({ preventScroll: true }),
    );
  },
  // "Registrar outro dia": pula (ou desfaz o pulo de) um hábito no dia escolhido, não só hoje.
  'habit-other-skip': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    const day = el.dataset.d;
    if (
      !habit ||
      (habit.status || 'active') !== 'active' ||
      !isDay(day) ||
      day > today() ||
      !habit.days.includes(pk(day).getDay()) ||
      habit.completions.includes(day)
    )
      return;
    const skipped = new Set(habit.skipped || []);
    const undoSkip = skipped.has(day);
    if (undoSkip) skipped.delete(day);
    else {
      if (skipped.size >= 10000)
        return toast('O histórico de dias pulados chegou ao limite de 10.000 registros.', 'warning');
      skipped.add(day);
    }
    const snapshot = snapshotSlices(['habits']);
    habit.skipped = [...skipped].sort();
    if (!saveSlicesWithRollback(['habits'], snapshot, true, 'a alteração do dia pulado')) return;
    requestAnimationFrame(() =>
      document
        .querySelector(`.habit-other-skip[data-id="${habit.id}"][data-d="${day}"]`)
        ?.focus({ preventScroll: true }),
    );
  },
  'habit-new': () =>
    dlgOpen('habit-edit', {
      name: '',
      days: [0, 1, 2, 3, 4, 5, 6],
      weeklyGoal: '',
      icon: DEFAULT_HABIT_ICON,
      color: HABIT_COLORS[S.habits.length % HABIT_COLORS.length],
    }),
  'habit-delete': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    if (!habit) return;
    if (ui.confirmedAction !== 'habit-delete')
      return requestActionConfirmation(
        'habit-delete',
        { id: habit.id },
        'Excluir hábito?',
        `O hábito "${habit.name}" e o histórico associado irão para a lixeira por 30 dias.`,
        'Excluir hábito',
      );
    const index = S.habits.findIndex((item) => item.id === habit.id);
    if (index < 0) return;
    const entry = moveRecordsToTrash(
      `Hábito: ${habit.name}`,
      [createTrashRecord('habits', habit.id, index, habit)],
      ['habits'],
      () => {
        S.habits.splice(index, 1);
      },
    );
    if (entry) toast('Hábito movido para a lixeira.', 'action', () => restoreTrashEntry(entry.id));
  },
  'habit-delete-dialog': () => {
    const id = ui.dlg?.d?.id;
    if (!id) return;
    if (ui.dlg.dirty) {
      askDiscardDialog(null, () =>
        requestActionConfirmation(
          'habit-delete',
          { id },
          'Excluir hábito?',
          `O hábito "${S.habits.find((item) => item.id === id)?.name || 'selecionado'}" e o histórico associado irão para a lixeira por 30 dias.`,
          'Excluir hábito',
        ),
      );
      return;
    }
    requestActionConfirmation(
      'habit-delete',
      { id },
      'Excluir hábito?',
      `O hábito "${S.habits.find((item) => item.id === id)?.name || 'selecionado'}" e o histórico associado irão para a lixeira por 30 dias.`,
      'Excluir hábito',
    );
  },
  'habit-edit-open': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    if (habit && !isWaterHabit(habit) && !isWeightHabit(habit)) {
      const entryType = habitEntryType(habit);
      dlgOpen('habit-edit', {
        id: habit.id,
        name: habit.name,
        days: [...habit.days],
        weeklyGoal: habit.weeklyGoal || '',
        entryType,
        entryOptions: habitEntryOptions(habit),
        entryValue: habitEntryForDay(habit, today()),
        icon: habit.icon || DEFAULT_HABIT_ICON,
        color: habit.color || DEFAULT_HABIT_COLOR,
      });
      return;
    }
    if (habit && isWeightHabit(habit)) {
      const todayEntry = S.weight.find((entry) => entry.date === today());
      dlgOpen('habit-edit', {
        id: habit.id,
        name: habit.name,
        days: [...habit.days],
        weeklyGoal: habit.weeklyGoal || '',
        tracking: 'weight',
        weightEntry: true,
        weightKg: todayEntry ? String(todayEntry.kg).replace('.', ',') : '',
        icon: habit.icon || DEFAULT_HABIT_ICON,
        color: habit.color || DEFAULT_HABIT_COLOR,
      });
      return;
    }
    if (habit)
      dlgOpen('habit-edit', {
        id: habit.id,
        name: habit.name,
        days: [...habit.days],
        weeklyGoal: habit.weeklyGoal || '',
        ...(isWaterHabit(habit)
          ? {
              waterSuggestion: true,
              waterWeightPersistent: true,
              waterWeightKg: S.settings.profile.weightKg ? String(S.settings.profile.weightKg).replace('.', ',') : '',
              waterGoalMl: waterGoalForHabit(habit, S.settings.prefs.waterGoalMl),
              waterGoalEdited: false,
            }
          : {}),
        icon: habit.icon || DEFAULT_HABIT_ICON,
        color: habit.color || DEFAULT_HABIT_COLOR,
      });
  },
  'habit-toggle-pause': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    if (!habit || habit.status === 'archived') return;
    if (ui.dlg?.d?.id === habit.id && ui.dlg.dirty) {
      const id = habit.id;
      askDiscardDialog(null, () => ACTIONS['habit-toggle-pause']({ dataset: { id } }));
      return;
    }
    if ((habit.status || 'active') === 'active') pauseHabitRecord(habit, today());
    else resumeHabitRecord(habit, today());
    if (ui.dlg?.d?.id === habit.id) ui.dlg = null;
    commit('habits');
    toast(habit.status === 'paused' ? 'Hábito pausado.' : 'Hábito retomado.', 'info');
  },
  // "Pausar todos" pergunta até quando (e o motivo, se quiser) antes de pausar.
  'habits-pause-all': () => dlgOpen('habits-pause', { until: addDays(today(), 7), reason: '' }),
  'habits-pause-until': (el) => {
    if (ui.dlg?.type !== 'habits-pause') return;
    ui.dlg.d = { ...ui.dlg.d, until: addDays(today(), Number(el.dataset.days) || 7) };
    render();
  },
  'habits-pause-reason': (el) => {
    if (ui.dlg?.type !== 'habits-pause') return;
    ui.dlg.d = { ...ui.dlg.d, reason: ui.dlg.d.reason === el.dataset.v ? '' : el.dataset.v };
    render();
  },
  'habits-pause-confirm': () => {
    const input = document.getElementById('habits-pause-date');
    const until = input?.value || ui.dlg?.d?.until;
    if (!isDay(until) || until < today()) return toast('Escolha um dia a partir de hoje.', 'info');
    const reason = HABIT_PAUSE_REASONS.includes(ui.dlg?.d?.reason) ? ui.dlg.d.reason : '';
    const snapshot = snapshotSlices(['habits', 'settings']);
    const count = pauseAllActiveHabits(S.habits, today());
    if (!count) {
      ui.dlg = null;
      render();
      return;
    }
    S.settings.prefs.habitPause = { until, reason };
    ui.dlg = null;
    if (!saveSlicesWithRollback(['habits', 'settings'], snapshot, true, 'a pausa dos hábitos')) return;
    vibrateFeedback('light');
    toast(
      `Modo pausa ativado (${count} ${plural(count, 'hábito pausado', 'hábitos pausados')}). Suas sequências estão protegidas.`,
      'action',
      () => {
        const undoSnapshot = snapshotSlices(['habits', 'settings']);
        restoreSliceSnapshot(snapshot);
        saveSlicesWithRollback(['habits', 'settings'], undoSnapshot, true, 'a restauração dos hábitos');
      },
    );
  },
  'habits-resume-all': () => {
    const snapshot = snapshotSlices(['habits', 'settings']);
    const count = resumeAllPausedHabits(S.habits, today());
    S.settings.prefs.habitPause = null;
    if (!count) {
      saveSlicesWithRollback(['settings'], snapshot, true, 'a retomada dos hábitos');
      return;
    }
    if (!saveSlicesWithRollback(['habits', 'settings'], snapshot, true, 'a retomada dos hábitos')) return;
    vibrateFeedback('success');
    toast(`${count} ${plural(count, 'hábito retomado', 'hábitos retomados')}.`, 'action', () => {
      const undoSnapshot = snapshotSlices(['habits', 'settings']);
      restoreSliceSnapshot(snapshot);
      saveSlicesWithRollback(['habits', 'settings'], undoSnapshot, true, 'a restauração da pausa');
    });
  },
  // Hábito de Evitar: marca ou desfaz uma recaída no dia, sem apagar o histórico.
  'habit-slip': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    const day = el.dataset.d || today();
    if (
      !habit ||
      (habit.status || 'active') !== 'active' ||
      habitKind(habit) !== 'avoid' ||
      !isDay(day) ||
      day > today()
    )
      return;
    const snapshot = snapshotSlices(['habits']);
    const had = (habit.slips || []).includes(day);
    if (!had && (habit.slips || []).length >= HABIT_SLIPS_MAX)
      return toast('O histórico de recaídas chegou ao limite.', 'warning');
    toggleHabitSlip(habit, day);
    if (!saveSlicesWithRollback(['habits'], snapshot, true, 'a recaída')) return;
    toast(
      had ? 'Recaída removida.' : 'Recaída anotada. A contagem recomeça hoje, e o histórico continua.',
      had ? 'success' : 'info',
    );
  },
  // Desafio que acabou: continua o hábito sem data para terminar.
  'habit-challenge-continue': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    if (!habit?.challenge) return;
    const snapshot = snapshotSlices(['habits']);
    delete habit.challenge;
    if (!saveSlicesWithRollback(['habits'], snapshot, true, 'o desafio')) return;
    toast('O hábito continua, agora sem data para acabar.', 'success');
  },
  'habit-archive': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    if (!habit || habit.status === 'archived') return;
    if (ui.dlg?.d?.id === habit.id && ui.dlg.dirty) {
      const id = habit.id;
      askDiscardDialog(null, () => ACTIONS['habit-archive']({ dataset: { id } }));
      return;
    }
    const previousStatus = habit.status || 'active';
    habit.status = 'archived';
    if (ui.dlg?.d?.id === habit.id) ui.dlg = null;
    commit('habits');
    toast('Hábito encerrado. Ele foi para Levados adiante; nada foi apagado.', 'action', () => {
      habit.status = previousStatus;
      commit('habits');
    });
  },
  'habit-restore': (el) => {
    const habit = S.habits.find((item) => item.id === el.dataset.id);
    if (!habit || habit.status !== 'archived') return;
    if (
      isWaterHabit(habit) &&
      S.habits.some((item) => item.id !== habit.id && item.status !== 'archived' && isWaterHabit(item))
    ) {
      toast('Você já tem um hábito de água ativo. Exclua ou arquive o atual antes de restaurar este.', 'info');
      return;
    }
    if (ui.dlg?.d?.id === habit.id && ui.dlg.dirty) {
      const id = habit.id;
      askDiscardDialog(null, () => ACTIONS['habit-restore']({ dataset: { id } }));
      return;
    }
    habit.status = 'active';
    if (ui.dlg?.d?.id === habit.id) ui.dlg = null;
    commit('habits');
    toast('Hábito restaurado.', 'success');
  },
  // Últimos 12 meses: tocar num mês abre aquele mês no calendário logo abaixo.
  'habit-month-pick': (el) => {
    const month = String(el.dataset.ym || '');
    if (!/^\d{4}-\d{2}$/.test(month) || month > today().slice(0, 7)) return;
    ui.habitMonth = month;
    render();
    requestAnimationFrame(() => {
      const section = document.getElementById('habit-month-cal');
      section?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      section?.focus({ preventScroll: true });
    });
  },
  'habit-month': (el) => {
    const next = shiftMonth(ui.habitMonth, Number(el.dataset.n));
    if (next > today().slice(0, 7)) return;
    ui.habitMonth = next;
    render();
  },
  'retry-habits-template': () => {
    requestHabitsTemplate();
    render();
  },
};
