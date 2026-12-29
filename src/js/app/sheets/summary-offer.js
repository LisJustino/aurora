// Pergunta, uma vez só, se quer o resumo da manhã depois do primeiro dia resolvido.
import { hourLabel, normalizeReminders } from '../../features/reminders/plan.js';
import { summaryOfferDue } from '../../features/day/next-steps.js';
import { NOTICE_PROBLEMS } from './notice.js';

/**
 * @param {import('../app.js').App} app
 * @returns {boolean} se a pergunta apareceu
 */
export function offerSummaryOnce(app) {
  if (!summaryOfferDue(app.account.settings.prefs, app.items)) return false;
  if (!['on', 'off'].includes(app.reminders?.state() ?? 'on')) return false;
  app.change((draft) => {
    draft.settings.prefs.summaryOffered = true;
  });
  app.offer('Dia resolvido. Quer um resumo de manhã?', 'Ligar', async () => {
    const result = app.reminders ? await app.reminders.turnOn() : 'on';
    if (result !== 'on') return app.say(NOTICE_PROBLEMS[result]);
    const undo = app.change((draft) => {
      const { prefs } = draft.settings;
      prefs.reminders = { ...normalizeReminders(prefs.reminders), on: true, summary: true };
    });
    const { summaryAt } = normalizeReminders(app.account.settings.prefs.reminders);
    app.draw();
    app.say(`Resumo ligado. Chega às ${hourLabel(summaryAt)}, só se houver algo no dia.`, undo);
  });
  return true;
}
