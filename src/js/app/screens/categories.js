// Categorias de Finanças: nome, limite do mês e quanto já foi.
import { categoryColor, categoryIcon } from '../../features/finance/colors.js';
import { categoryNames } from '../../features/finance/entry.js';
import { segmented } from '../../ui/controls.js';
import { duo } from '../../ui/icons.js';
import { block, list, listRow } from '../../ui/lists.js';
import { brl } from '../../utils/currency.js';
import { h } from '../../utils/dom.js';
import { openCategoryEditor } from '../sheets/category-editor.js';
import { openNewCategorySheet } from '../sheets/category-new.js';
import { settingRow, settingsPage } from './settings-page.js';

/** @param {import('../app.js').App} app */
export function categoriesScreen(app) {
  /** @type {'out' | 'in'} */
  let type = 'out';

  return {
    draw() {
      const { settings, finance } = app.account;
      return settingsPage(
        'Categorias',
        h`${segmented('Tipo', [
          { title: 'Gastos', selected: type === 'out', data: { action: 'type', value: 'out' } },
          { title: 'Entradas', selected: type === 'in', data: { action: 'type', value: 'in' } },
        ])}<div class="settings-group">${block(
          type === 'out' ? 'Para onde vai' : 'De onde vem',
          list([
            ...categoryNames(settings, type).map((name) => {
              const limit = finance.budgets?.[name]?.cents;
              return settingRow({
                title: name.replace(' > ', ', '),
                note: type === 'out' && (limit ? `Limite de ${brl(limit)} por mês` : 'Sem limite'),
                icon: categoryIcon(app.account, name),
                color: type === 'out' ? categoryColor(app.account, name) : '',
                data: { action: 'edit', value: name },
              });
            }),
            listRow({ lead: duo('plus-lg'), title: 'Nova categoria', data: { action: 'new' } }),
          ]),
        )}</div>`,
      );
    },
    actions: {
      type({ value }) {
        type = /** @type {'out' | 'in'} */ (value);
        app.draw();
      },
      edit: ({ value }) => openCategoryEditor(app, type, value),
      new: () => openNewCategorySheet(app, type),
    },
  };
}
