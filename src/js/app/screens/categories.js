// Categorias de Finanças: nome, limite do mês e quanto já foi.
import { CATEGORY_LENGTH, addCategory } from '../../features/finance/categories.js';
import { categoryNames } from '../../features/finance/entry.js';
import { segmented } from '../../ui/controls.js';
import { block, list } from '../../ui/lists.js';
import { brl } from '../../utils/currency.js';
import { h } from '../../utils/dom.js';
import { openCategoryEditor } from '../sheets/category-editor.js';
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
          list(
            categoryNames(settings, type).map((name) => {
              const limit = finance.budgets?.[name]?.cents;
              return settingRow({
                title: name,
                note: type === 'out' && (limit ? `Limite de ${brl(limit)} por mês` : 'Sem limite'),
                icon: 'tag',
                data: { action: 'edit', value: name },
              });
            }),
          ),
        )}</div>`,
      );
    },
    capture: () => ({
      placeholder: 'Nova categoria',
      maxLength: CATEGORY_LENGTH,
      add(text) {
        let isNew = false;
        const undo = app.change((draft) => {
          isNew = addCategory(draft, type, text);
        });
        app.say(isNew ? 'Categoria criada' : 'Essa já existe', isNew ? undo : undefined);
        app.draw();
        return isNew;
      },
    }),
    actions: {
      type({ value }) {
        type = /** @type {'out' | 'in'} */ (value);
        app.draw();
      },
      edit: ({ value }) => openCategoryEditor(app, type, value),
    },
  };
}
