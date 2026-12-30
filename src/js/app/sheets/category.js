// A folha de uma categoria: quanto foi no mês, o limite e os últimos meses.
import { CATEGORY_COLORS, categoryColor, categoryIcon, setCategoryColor } from '../../features/finance/colors.js';
import { categoryHistory, categoryLimit, monthTitle, setCategoryLimit } from '../../features/finance/month.js';
import { colorPicker } from '../../ui/controls.js';
import { duo } from '../../ui/icons.js';
import { amount, columnChart } from '../../ui/figures.js';
import { brl, formatMoneyInput, parseMoney } from '../../utils/currency.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';

export const limitNote = (cents, limitCents) =>
  limitCents > 0 &&
  (cents > limitCents
    ? h`<span class="bad">passou <span class="num">${brl(cents - limitCents)}</span></span>`
    : h`cabem <span class="num">${brl(limitCents - cents)}</span>`);

/**
 * @param {import('../app.js').App} app @param {string} category @param {string} month
 * @param {import('../../features/finance/month.js').Scope} scope o filtro que está na tela
 */
export function openCategorySheet(app, category, month, scope) {
  function paint(color) {
    app.change((draft) => setCategoryColor(draft, category, color));
    app.draw();
  }

  app.openSheet({
    draw() {
      const history = categoryHistory(app.account, category, month, scope);
      const { cents } = history[history.length - 1];
      const limitCents = categoryLimit(app.account.finance, category, scope);
      const color = categoryColor(app.account, category);
      return h`${sheetHead(monthTitle(month, app.today), 'muted')}<h2 class="marked-title" id="sheet-title" style="--duo:${color}">${duo(categoryIcon(app.account, category))}<span>${category.replace(' > ', ', ')}</span></h2>
        ${amount(cents)}${scope !== 'pj' && h`<p class="muted">${limitNote(cents, limitCents) || 'Sem limite'}</p>`}
        <h3 class="sheet-label">Cor</h3>${colorPicker({ colors: CATEGORY_COLORS, selected: color })}
        ${
          scope !== 'pj' &&
          h`<h3 class="sheet-label">Limite do mês</h3>
            <label class="amount-field is-small"><span>R$</span><input name="limit" inputmode="numeric" autocomplete="off"
              enterkeyhint="done" aria-label="Limite do mês" placeholder="0,00" value="${limitCents ? formatMoneyInput(limitCents) : ''}"></label>`
        }
        <h3 class="sheet-label">Últimos meses</h3>${columnChart(
          history.map((column) => ({
            name: column.name,
            label: `${column.name}, ${brl(column.cents)}`,
            value: column.cents,
            selected: column.month === month,
            data: {},
          })),
          color,
        )}<div class="actions"><button class="btn btn-light" type="button" data-action="entries">Ver os lançamentos</button></div>`;
    },
    actions: {
      color: ({ color }) => paint(color),
      entries: () => app.openScreen('lancamentos', { category, scope }),
    },
    inputs: {
      limit(input) {
        input.value = formatMoneyInput(input.value);
      },
    },
    changes: {
      color: ({ value }) => paint(value),
      limit({ value }) {
        app.change(({ finance }) => setCategoryLimit(finance, category, parseMoney(value) || 0));
        app.draw();
      },
    },
  });
}
