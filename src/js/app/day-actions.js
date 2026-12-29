// Marcar, somar, adiar e abrir uma coisa do dia. Vale em Hoje, no Calendário e na folha do item.
import { daySummary } from '../features/day/items.js';
import { doneMessage, plural } from '../features/day/labels.js';
import { addAmount, lateToPostpone, postponeItem, toggleItem, toggleStep } from '../features/day/resolve.js';
import { $$ } from '../utils/dom.js';
import { offerSummaryOnce } from './sheets/summary-offer.js';

const CHECK_TIME = 230;
const ANNOUNCE_TIME = 4500;
const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));

/** @param {import('./app.js').App} app */
export function dayActions(app) {
  const checking = new Set();

  async function toggle({ key }) {
    const item = app.itemOf(key);
    if (!item || checking.has(key)) return;
    // Guarda antes de animar: quem troca de tela nesse meio-tempo não perde a marcação.
    const undo = app.change((draft) => toggleItem(draft, item, app.context()));
    if (item.done) return app.drawSmoothly();
    app.resolved.add(item.id);
    if (app.account.settings.prefs.vibrationEnabled !== false) navigator.vibrate?.(12);
    if (!app.isCalm()) {
      checking.add(key);
      $$(`#page .check[data-key="${CSS.escape(key)}"]:not([data-step])`).forEach((mark) => {
        mark.className = 'check is-on';
      });
      await wait(CHECK_TIME);
      checking.delete(key);
      if (app.signal.aborted) return;
    }
    app.drawSmoothly({ fresh: true });
    app.announce(doneMessage(item, daySummary(app.items).left), undo);
    // A pergunta do resumo vem depois da confirmação, para uma não tirar a outra da tela.
    setTimeout(() => {
      if (!app.signal.aborted) offerSummaryOnce(app);
    }, ANNOUNCE_TIME);
  }

  return {
    toggle,
    add({ key }) {
      const item = app.itemOf(key);
      if (!item) return;
      const { done, total, step = 1 } = item.amount;
      if (done + step >= total) return void toggle({ key });
      app.change((draft) => addAmount(draft, item, step, app.context()));
      app.draw();
    },
    step({ key, step }) {
      const item = app.itemOf(key);
      let isLast = false;
      app.change((draft) => {
        isLast = toggleStep(draft, item.id, step);
      });
      app.draw();
      if (isLast && !item.done) toggle({ key });
    },
    later({ key }) {
      const item = app.itemOf(key);
      const undo = app.change((draft) => postponeItem(draft, item, app.context()));
      app.drawSmoothly();
      app.announce(item.kind === 'habit' ? 'Pulado hoje' : 'Ficou para amanhã', undo);
    },
    'all-later'() {
      const late = lateToPostpone(app.items);
      const undo = app.change((draft) => late.forEach((item) => postponeItem(draft, item, app.context())));
      app.drawSmoothly();
      app.announce(`${plural(late.length, 'ficou', 'ficaram')} para amanhã`, undo);
    },
    open: ({ key }) => app.openItem(key),
  };
}
