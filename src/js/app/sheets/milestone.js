// A comemoração do que é grande e raro: um objetivo completo ou uma meta do ano cumprida.
import { goalsWithProgress } from '../../features/finance/wallet.js';
import { plural } from '../../features/day/labels.js';
import { goalsOf } from '../../features/planning/goals.js';
import { openSun } from '../../ui/sky.js';
import { brl } from '../../utils/currency.js';
import { dayDiff } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';

const BANDS = 6;

/**
 * @param {import('../app.js').App} app
 * @param {{ title: string, text: any, undo: () => void }} milestone
 */
function openMilestone(app, { title, text, undo }) {
  if (app.account.settings.prefs.vibrationEnabled !== false) navigator.vibrate?.(12);
  const sheet = app.openSheet({
    draw: () => h`<div class="milestone">${openSun(BANDS)}<h2 id="sheet-title">${title}</h2><p>${text}</p>
      <button class="btn btn-primary btn-lg btn-block" type="button" data-action="close-sheet">Fechar</button>
      <button class="btn btn-link" type="button" data-action="undo">Desfazer</button></div>`,
    actions: {
      async undo() {
        await sheet.close();
        undo();
        app.drawSmoothly();
      },
    },
  });
}

/** Quanto falta de um objetivo de dinheiro, de 0 a 1. @param {import('../app.js').App} app @param {string} id */
export const moneyGoalShare = (app, id) =>
  goalsWithProgress(app.account.finance).find(({ goal }) => goal.id === id)?.share || 0;

/** @param {import('../app.js').App} app @param {string} id @param {() => void} undo */
export function celebrateMoneyGoal(app, id, undo) {
  const { goal, cents } = goalsWithProgress(app.account.finance).find((item) => item.goal.id === id);
  openMilestone(app, {
    title: 'Objetivo completo',
    text: h`Você juntou <span class="num">${brl(cents)}</span> para ${goal.name}.`,
    undo,
  });
}

/**
 * Comemora se a meta acabou de ser cumprida. Quem chama já sabe que ela não estava.
 * @param {import('../app.js').App} app @param {string} year @param {string} id @param {() => void} undo
 */
export function celebrateGoal(app, year, id, undo) {
  const goal = goalsOf(app.account, year, app.today).find((other) => other.id === id);
  if (!goal?.done) return;
  const left = dayDiff(`${year}-12-31`, app.today);
  openMilestone(app, {
    title: goal.title,
    text:
      left > 0 ? `Meta de ${year} cumprida, com ${plural(left, 'dia', 'dias')} de sobra.` : `Meta de ${year} cumprida.`,
    undo,
  });
}
