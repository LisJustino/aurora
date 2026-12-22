import { pk, today } from '../utils/dates.js';
import { newId } from '../utils/ids.js';
import { habitIsSkipped } from '../features/habits/model.js';
import { waterGoalForHabit, waterGoalReached, waterMlForDay } from '../features/habits/water-goal.js';
import { saveSlicesWithRollback, snapshotSlices } from './persistence.js';
import { render } from './render.js';
import { toast } from './samples-backup.js';
import { setAreaEnabled, vibrateFeedback } from './shell.js';
import { maybeOpenReleaseNotes } from './startup.js';
import { S, ui } from './state.js';
import { CYCLE_ACTIONS } from './actions-cycle.js';
import { HABIT_ACTIONS } from './actions-habits.js';
import { PLANNING_ACTIONS } from './actions-planning.js';
import { PLANNING_LIST_ACTIONS } from './actions-planning-lists.js';
import { MY_DAY_ACTIONS } from './actions-my-day.js';
import { WEEK_PREP_ACTIONS } from './week-prep.js';
import { SHARED_LIST_ACTIONS } from './shared-lists.js';
import { SETTINGS_ACTIONS } from './actions-settings.js';
import { REMINDER_ACTIONS } from './reminders.js';
import { DATA_ACTIONS } from './actions-data.js';
import { ONBOARDING_ACTIONS } from './actions-onboarding.js';
import { GENERAL_ACTIONS } from './actions-general.js';

export function recordWaterEntry(amount, habit, { onSaved = null } = {}) {
  const day = today();
  const target = waterGoalForHabit(habit, S.settings.prefs.waterGoalMl);
  const reached = waterGoalReached(waterMlForDay(S.water, day) + amount, target);
  const completing = Boolean(
    habit &&
    reached &&
    habit.days.includes(pk(day).getDay()) &&
    !habitIsSkipped(habit, day, day) &&
    !habit.completions.includes(day),
  );
  const slices = ['water', ...(completing ? ['habits'] : [])];
  const snapshot = snapshotSlices(slices);
  const entryId = newId();
  S.water.push({ id: entryId, ml: amount, at: new Date().toISOString() });
  if (completing) habit.completions.push(day);
  const saved = saveSlicesWithRollback(slices, snapshot, false, 'o registro de água');
  if (!saved) return false;
  render();
  vibrateFeedback(completing ? 'success' : 'light');
  // Desfazer tira só este registro (e a meta do dia, se foi ele que completou).
  const undo = () => {
    const undoSnapshot = snapshotSlices(slices);
    S.water = S.water.filter((entry) => entry.id !== entryId);
    if (completing) habit.completions = habit.completions.filter((item) => item !== day);
    if (saveSlicesWithRollback(slices, undoSnapshot, false, 'o registro de água')) render();
  };
  if (onSaved) onSaved(undo);
  else
    toast(
      completing
        ? `Meta diária atingida! ${amount.toLocaleString('pt-BR')} mL registrados.`
        : `${amount.toLocaleString('pt-BR')} mL registrados.`,
      'success',
      undo,
      // Registro rápido de água: o aviso sai logo para não ficar na frente a cada clique.
      3500,
    );
  return true;
}
export function focusQuickActionsTrigger() {
  const trigger = [...document.querySelectorAll('.nav-quick-trigger')].find(
    (element) => element.getClientRects().length > 0,
  );
  trigger?.focus({ preventScroll: true });
}

export const ACTIONS = {};
export function finishOnboard(skip = false) {
  const d = ui.dlg.d;
  const snapshot = snapshotSlices(['settings']);
  Object.assign(S.settings, { onboardingComplete: true, introSeen: true });
  if (!skip) {
    S.settings.theme = d.theme;
    Object.keys(S.settings.areas).forEach((area) => {
      if (d.areas[area] && !S.settings.areas[area]) setAreaEnabled(S.settings, area, true);
      else if (!d.areas[area]) S.settings.areas[area] = false;
    });
  }
  if (!saveSlicesWithRollback(['settings'], snapshot, false, 'a personalização inicial')) {
    render();
    return false;
  }
  ui.dlg = ui.returnDialog;
  ui.returnDialog = null;
  render();
  toast(
    skip ? 'Personalização inicial pulada. Você pode ativar áreas em Ajustes.' : 'Aurora personalizado para você.',
    'info',
  );
  void maybeOpenReleaseNotes();
  return true;
}

export function registerActions() {
  Object.assign(
    ACTIONS,
    CYCLE_ACTIONS,
    HABIT_ACTIONS,
    PLANNING_ACTIONS,
    PLANNING_LIST_ACTIONS,
    MY_DAY_ACTIONS,
    WEEK_PREP_ACTIONS,
    SHARED_LIST_ACTIONS,
    SETTINGS_ACTIONS,
    REMINDER_ACTIONS,
    DATA_ACTIONS,
    ONBOARDING_ACTIONS,
    GENERAL_ACTIONS,
  );
}
