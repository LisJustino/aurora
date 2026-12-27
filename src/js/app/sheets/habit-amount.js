// Quanto foi hoje num hábito com número: um toque no total, em vez de somar de um em um. Água é em ml.
import { habitItem } from '../../features/day/describe.js';
import { amountLabel, quantity } from '../../features/day/labels.js';
import { addAmount } from '../../features/day/resolve.js';
import { amountChoices } from '../../features/habits/days.js';
import { isWaterHabit } from '../../features/habits/model.js';
import { chip } from '../../ui/controls.js';
import { h, raw } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';

const DRINKS = [200, 250, 300, 500, 750, 1000];
const MAX_ML = 10000;

const mlText = (ml) => (ml ? ml.toLocaleString('pt-BR') : '');
const readMl = (text) => Math.min(MAX_ML, Number(text.replace(/\D/g, '')));

const wide = (title, value, kind = 'primary') =>
  h`<div class="actions"><button class="btn btn-${kind} btn-lg btn-block" type="button" data-action="choose" data-value="${value}">${title}</button></div>`;

const waterContent = ({ done, total, unit }) =>
  h`<h3 class="sheet-label">Total de hoje</h3>
    <label class="amount-field is-small"><input name="total" inputmode="numeric" autocomplete="off" enterkeyhint="done"
      aria-label="Total de hoje, em ml" placeholder="0" value="${mlText(done)}"><span>ml</span></label>
    <h3 class="sheet-label">Bebi agora</h3>
    <div class="chips amount-choices is-wide" role="group" aria-label="Bebi agora">${DRINKS.map(
      (ml) =>
        h`<button class="btn chip" type="button" data-action="add" data-value="${ml}"${done + ml > MAX_ML && raw(' disabled')}>+ ${quantity(ml, unit)}</button>`,
    )}</div>${done < total && wide('Completar a meta', total)}`;

const countContent = ({ done, total, unit }) =>
  h`<p class="muted">Toque no total de hoje.</p>
    <div class="chips amount-choices" role="group" aria-label="Total de ${unit} hoje">${amountChoices(total, done).map(
      (value) => chip({ title: String(value), selected: value === done, data: { action: 'choose', value } }),
    )}</div>${wide('Mais um', done + 1)}`;

/** @param {import('../app.js').App} app @param {string} id */
export function openHabitAmount(app, id) {
  const day = app.today;
  const habitIn = (account) => account.habits.find((other) => other.id === id);
  const itemIn = (account) => habitIn(account) && habitItem(habitIn(account), account, day);

  /** @param {(done: number) => number} next do que já foi ao total novo */
  const setTotal = (next) =>
    app.change((draft) => {
      const item = itemIn(draft);
      if (!item?.amount) return;
      const { done } = item.amount;
      addAmount(draft, item, next(done) - done, { ...app.context(), today: day });
    });

  async function choose(next) {
    await sheet.close();
    const undo = setTotal(next);
    const item = itemIn(app.account);
    if (item?.done && app.account.settings.prefs.vibrationEnabled !== false) navigator.vibrate?.(12);
    app.drawSmoothly({ fresh: Boolean(item?.done) });
    if (item?.amount) app.say(amountLabel(item.amount), undo);
  }

  const sheet = app.openSheet({
    draw() {
      const item = itemIn(app.account);
      if (!item?.amount) return '';
      const content = isWaterHabit(habitIn(app.account)) ? waterContent : countContent;
      return h`${sheetHead(`${amountLabel(item.amount)} hoje`, 'muted')}<h2 id="sheet-title">${item.title}</h2>${content(item.amount)}`;
    },
    actions: {
      choose: ({ value }) => void choose(() => Number(value)),
      add: ({ value }) => void choose((done) => done + Number(value)),
    },
    inputs: {
      total(input) {
        input.value = mlText(readMl(input.value));
      },
    },
    changes: {
      total({ value }) {
        const total = readMl(value);
        if (total === itemIn(app.account)?.amount.done) return;
        setTotal(() => total);
        app.draw();
      },
    },
  });
}
