import { newId } from '../utils/ids.js';
import { ANNUAL_PLAN_LIMITS } from '../features/planning/annual-plan.js';
import { HABIT_TARGETS, MAX_COUNT_TARGET } from '../features/planning/goal-progress.js';
import { FORMS, CHANGES } from './forms.js';
import { snapshotSlices, saveSlicesWithRollback } from './persistence.js';
import { render } from './render.js';
import { toast } from './samples-backup.js';
import { fieldError } from './shell.js';
import { S, ui } from './state.js';
import { normalizeFinanceMonthStartDay } from '../features/finance/period.js';
import { registerCaptureFinance } from './capture-read.js';
import {
  CAPTURE_FINANCE_TOOLS,
  FINANCE_TRANSACTION_FORMS,
  saveQuickFinanceEntryText,
} from './finance-forms-transactions.js';
import { FINANCE_ACCOUNT_FORMS } from './finance-forms-accounts.js';
import { registerHomeQuickFinance } from './forms-tasks.js';

export function registerFinanceForms() {
  registerHomeQuickFinance(saveQuickFinanceEntryText);
  registerCaptureFinance(CAPTURE_FINANCE_TOOLS);
  Object.assign(FORMS, {
    'annual-intention': (form, data) => {
      const intention = String(data.get('intention') || '').trim();
      if (intention.length > ANNUAL_PLAN_LIMITS.intention) {
        return fieldError('A intenção precisa ter até 300 caracteres.', '#annual-intention');
      }
      const plans = S.settings.prefs.annualPlans;
      const snapshot = snapshotSlices(['settings']);
      const plan = plans[ui.annualYear] || { intention: '', goals: [] };
      plan.intention = intention;
      plans[ui.annualYear] = plan;
      if (saveSlicesWithRollback(['settings'], snapshot)) toast('Intenção salva para o ano.', 'success');
    },
    'annual-goal-save': (form, data) => {
      const title = String(data.get('title') || '').trim();
      const action = String(data.get('action') || '').trim();
      const quarter = String(data.get('quarter') || '');
      if (!title || title.length > ANNUAL_PLAN_LIMITS.goalTitle) {
        return fieldError('Informe uma conquista com até 120 caracteres.', '[name="title"]');
      }
      if (action.length > ANNUAL_PLAN_LIMITS.goalAction) {
        return fieldError('O primeiro passo precisa ter até 280 caracteres.', '[name="action"]');
      }
      if (!['', 'q1', 'q2', 'q3', 'q4'].includes(quarter)) {
        return fieldError('Escolha um período válido.', '[name="quarter"]');
      }
      const habitId = String(data.get('habitId') || '');
      const countTarget = String(data.get('countTarget') || '').trim();
      const financeGoalId = String(data.get('financeGoalId') || '');
      const chosenTracks = [Boolean(habitId), Boolean(countTarget), Boolean(financeGoalId)].filter(Boolean).length;
      if (chosenTracks > 1)
        return fieldError(
          'Escolha só uma forma de acompanhar: hábito, contagem ou objetivo financeiro.',
          financeGoalId ? '[name="financeGoalId"]' : '[name="countTarget"]',
        );
      if (habitId && !S.habits.some((habit) => habit.id === habitId))
        return fieldError('Escolha um hábito válido.', '[name="habitId"]');
      if (financeGoalId && !(S.finance.goals || []).some((item) => item.id === financeGoalId))
        return fieldError('Escolha um objetivo financeiro válido.', '[name="financeGoalId"]');
      const targetPct = Number(data.get('targetPct') || 80);
      if (habitId && !HABIT_TARGETS.includes(targetPct))
        return fieldError('Escolha uma meta válida para o hábito.', '[name="targetPct"]');
      const countValue = countTarget ? Number(countTarget) : 0;
      if (countTarget && (!Number.isInteger(countValue) || countValue < 1 || countValue > MAX_COUNT_TARGET)) {
        return fieldError('Informe uma contagem inteira entre 1 e 100.000.', '[name="countTarget"]');
      }
      const snapshot = snapshotSlices(['settings']);
      const plans = S.settings.prefs.annualPlans;
      const plan = plans[ui.annualYear] || { intention: '', goals: [] };
      const goal = form.dataset.id ? plan.goals.find((item) => item.id === form.dataset.id) : null;
      if (form.dataset.id && !goal) return toast('Esta conquista não está mais disponível.', 'info');
      if (!goal && plan.goals.length >= ANNUAL_PLAN_LIMITS.goals) {
        return toast('Este ano já tem o limite de conquistas. Remova uma antes de adicionar outra.', 'warning');
      }
      const previousCount = goal?.track?.kind === 'count' ? goal.track.current : 0;
      const track = habitId
        ? { kind: 'habit', habitId, targetPct }
        : countTarget
          ? { kind: 'count', target: countValue, current: previousCount }
          : financeGoalId
            ? { kind: 'finance-goal', goalId: financeGoalId }
            : null;
      if (goal) {
        Object.assign(goal, { title, action, quarter });
        if (track) goal.track = track;
        else delete goal.track;
      } else plan.goals.push({ id: newId(), title, action, quarter, done: false, ...(track ? { track } : {}) });
      plans[ui.annualYear] = plan;
      if (saveSlicesWithRollback(['settings'], snapshot)) {
        ui.annualEditingGoalId = '';
        ui.annualGoalFormOpen = false;
        ui.annualGoalDraft = null;
        render();
        toast(goal ? 'Conquista atualizada.' : 'Conquista adicionada ao plano.', 'success');
      }
    },
    ...FINANCE_TRANSACTION_FORMS,
    ...FINANCE_ACCOUNT_FORMS,
  });
  Object.assign(CHANGES, {
    'fin-report': (el) => {
      ui.finReportTab = el.value;
      render();
    },
    'fin-cat': (el) => {
      ui.finCat = el.value;
      render();
    },
    'fin-analysis': (el) => {
      ui.finPlanTab = el.value;
      render();
    },
    'fin-acc': (el) => {
      ui.finAcc = el.value;
      render();
    },
    'rep-acc': (el) => {
      ui.repAcc = el.value;
      render();
    },
    'rep-cat': (el) => {
      ui.repCat = el.value;
      render();
    },
    // Planos: dia em que o mês começa (o do salário). O mês escolhido nas setas volta para o atual.
    'finance-month-start': (el) => {
      const day = normalizeFinanceMonthStartDay(Number(el.value));
      const snapshot = snapshotSlices(['settings']);
      S.settings.prefs.financeMonthStartDay = day;
      ui.finMonth = '';
      if (!saveSlicesWithRollback(['settings'], snapshot, true, 'o dia em que o mês começa')) return;
      render();
      toast(day === 1 ? 'O mês volta a começar no dia 1.' : `Agora o mês começa no dia ${day}.`, 'success');
    },
  });
}
