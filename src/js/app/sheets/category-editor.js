import { CATEGORY_LENGTH, removeCategory, renameCategory } from '../../features/finance/categories.js';
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  categoryColor,
  categoryIcon,
  setCategoryColor,
  setCategoryIcon,
} from '../../features/finance/colors.js';
import { categoryNames } from '../../features/finance/entry.js';
import { setCategoryLimit } from '../../features/finance/month.js';
import { colorPicker, iconPicker, option } from '../../ui/controls.js';
import { formatMoneyInput, parseMoney } from '../../utils/currency.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';
import { labeledAmount } from './form.js';

/** @param {import('../app.js').App} app @param {'out' | 'in'} type @param {string} name */
export function openCategoryEditor(app, type, name) {
  let current = name;

  function paint(color) {
    app.change((draft) => setCategoryColor(draft, current, color));
    app.draw();
  }

  const sheet = app.openSheet({
    draw: () => h`${sheetHead(type === 'out' ? 'Categoria de gasto' : 'Categoria de entrada', 'muted')}
      <h2 id="sheet-title" class="visually-hidden">${current}</h2>
      <textarea class="title-field" name="name" rows="1" maxlength="${CATEGORY_LENGTH}" aria-label="Nome">${current.split(' > ').at(-1)}</textarea>
      <h3 class="sheet-label">Ícone</h3>${iconPicker({ label: 'Ícone', icons: CATEGORY_ICONS, selected: categoryIcon(app.account, current) })}
      ${type === 'out' && h`<h3 class="sheet-label">Cor</h3>${colorPicker({ colors: CATEGORY_COLORS, selected: categoryColor(app.account, current) })}`}
      ${type === 'out' && labeledAmount('limit', 'Limite do mês', app.account.finance.budgets?.[current]?.cents || 0)}
      ${option({ title: 'Tirar da lista', icon: 'trash3', danger: true, data: { action: 'remove' } })}
      <p class="form-text">O que já foi lançado com ela continua como está.</p>`,
    actions: {
      color: ({ color }) => paint(color),
      icon({ icon }) {
        app.change((draft) => setCategoryIcon(draft, current, icon));
        app.draw();
        sheet.redraw();
      },
      async remove() {
        if (categoryNames(app.account.settings, type).length < 2) return app.say('Deixe pelo menos uma categoria');
        await sheet.close();
        const undo = app.change((draft) => removeCategory(draft, type, current));
        app.draw();
        app.say('Categoria tirada', undo);
      },
    },
    inputs: {
      limit(input) {
        input.value = formatMoneyInput(input.value);
      },
    },
    changes: {
      color: ({ value }) => paint(value),
      name(input) {
        const wanted = input.value.replace(/\s+/g, ' ').trim();
        const [parent, child] = current.split(' > ');
        const label = child || parent;
        if (!wanted || wanted === label) return void (input.value = label);
        let isRenamed = false;
        app.change((draft) => {
          isRenamed = renameCategory(draft, type, current, wanted);
        });
        const renamed = child ? `${parent} > ${wanted}` : wanted;
        if (isRenamed)
          current = categoryNames(app.account.settings, type).find((other) => other === renamed) || current;
        else {
          input.value = label;
          app.say('Essa já existe');
        }
        app.draw();
      },
      limit({ value }) {
        app.change(({ finance }) => setCategoryLimit(finance, current, parseMoney(value) || 0));
        app.draw();
      },
    },
  });
}
