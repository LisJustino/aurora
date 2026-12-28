// Escrever do seu jeito: "dentista amanhã às 15h" vira tarefa, conta ou entrada. Vale em Hoje e no Calendário.
import { entryChips, onDay, relativeDay } from '../features/day/labels.js';
import { addDayEntry, cardFor, needsAccount, readDayEntry } from '../features/day/write.js';
import { repeatLabel, repeatRuleLabel } from '../features/planning/recurrence.js';
import { hasLargeText } from './look.js';
import { offerNotice } from './sheets/notice.js';

/**
 * @param {import('./app.js').App} app
 * @param {string} day vale quando a frase não diz o dia
 * @returns {import('./capture.js').Capture}
 */
export function dayCapture(app, day) {
  const read = (text) =>
    readDayEntry(text, { today: app.today, day, finances: app.account.settings.areas.finances === true });
  const forToday = hasLargeText() ? 'O que falta fazer?' : 'Escreva o que precisa fazer';
  const examples = ['dentista sexta 15h'];
  if (app.account.settings.areas.finances === true) examples.push('mercado 54,90 ontem');
  return {
    button: 'Nova tarefa',
    examples,
    placeholder: day > app.today ? `Escreva para ${relativeDay(day, app.today)}` : forToday,
    preview(text) {
      const entry = read(text);
      const repeat =
        entry && (repeatRuleLabel(entry.repeatRule) || repeatLabel(entry.monthly ? 'month' : entry.repeat, entry.day));
      return entryChips(entry, app.today, repeat || '', entry ? cardFor(app.account.finance, entry)?.name : '');
    },
    add(text) {
      const entry = read(text);
      if (!entry) return false;
      if (needsAccount(app.account, entry)) {
        // O texto espera na barra: quem fechar a folha sem criar a conta não perde o que escreveu.
        app.money.account({
          entry,
          onSaved(id, undo) {
            app.clearCapture();
            tell(entry, id, undo);
          },
        });
        return false;
      }
      let id = '';
      const undo = app.change((draft) => {
        id = addDayEntry(draft, entry, app.context().now);
      });
      app.drawSmoothly();
      tell(entry, id, undo);
    },
  };

  function tell(entry, id, undo) {
    const when = relativeDay(entry.day, app.today);
    const card = cardFor(app.account.finance, entry);
    const message = card
      ? `Lançado em ${entry.times}x: ${card.name}`
      : entry.happened
        ? `Lançado ${onDay(entry.day, app.today)}`
        : entry.day > app.today
          ? `Guardado para ${when}`
          : 'Entrou em hoje';
    if (!offerNotice(app, id, message)) app.say(message, undo);
  }
}
