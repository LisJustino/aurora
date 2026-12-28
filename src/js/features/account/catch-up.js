// @ts-check
// O que anda sozinho entre uma visita e outra: conta fixa do mês que chegou, hábito que volta da pausa e lista de item
// que saiu da lixeira, e o que passou dos 30 dias nela.
import { dropRepeatedBills, openNextMonths } from '../finance/fixed-bills.js';
import { habitPauseEnded, resumeAllPausedHabits, resumeHabitsPastUntil } from '../habits/model.js';
import { settleLists } from '../planning/lists.js';
import { dropExpiredTrash, returnUsedAccounts } from '../trash/restore.js';

/**
 * Muda a conta recebida; quem chama passa uma cópia.
 * @param {any} account
 * @param {{ today: string, now: Date }} context
 * @returns {boolean} se alguma coisa mudou
 */
export function catchUp(account, context) {
  const { today } = context;
  const settled = settleLists(account);
  const listsChanged = settled !== account;
  Object.assign(account, settled);
  const { habits, settings, finance } = account;
  const pauseEnded = habitPauseEnded(settings.prefs.habitPause, today);
  if (pauseEnded) {
    resumeAllPausedHabits(habits, today);
    settings.prefs.habitPause = null;
  }
  const changes = [
    returnUsedAccounts(account),
    dropExpiredTrash(account, context.now),
    resumeHabitsPastUntil(habits, today),
    dropRepeatedBills(finance),
    openNextMonths(finance, context),
  ];
  return listsChanged || pauseEnded || changes.some(Boolean);
}
