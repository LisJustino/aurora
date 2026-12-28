// Criar categoria ou subcategoria, com o desenho e a cor.
import { addCategory, CATEGORY_LENGTH } from '../../features/finance/categories.js';
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  categoryColor,
  categoryIcon,
  setCategoryColor,
  setCategoryIcon,
} from '../../features/finance/colors.js';
import { categoryNames } from '../../features/finance/entry.js';
import { chipRow, colorPicker, iconPicker } from '../../ui/controls.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';
import { sheetFoot } from './form.js';

/**
 * @param {import('../app.js').App} app
 * @param {'out' | 'in'} type
 * @param {(name: string) => void} [onDone] recebe o nome criado, ou vazio se a folha foi fechada antes
 * @param {string} [parent] a categoria onde a nova entra, quando é uma subcategoria
 */
export function openNewCategorySheet(app, type, onDone, parent = '') {
  const draft = { label: '', parent, icon: '', color: '' };
  let problem = '';
  let created = '';

  const parents = () => categoryNames(app.account.settings, type).filter((name) => !name.includes(' > '));
  const inherited = () => draft.parent || draft.label;

  function paint(color) {
    draft.color = color;
    sheet.redraw();
  }

  async function save() {
    const name = draft.label.replace(/[>\s]+/g, ' ').trim();
    let isNew = false;
    if (name)
      app.change((account) => {
        isNew = addCategory(account, type, name, draft.parent);
        if (!isNew) return;
        created = draft.parent ? `${draft.parent} > ${name}` : name;
        if (draft.icon) setCategoryIcon(account, created, draft.icon);
        if (draft.color) setCategoryColor(account, created, draft.color);
      });
    if (!isNew) {
      problem = name ? 'Essa já existe.' : 'Falta o nome.';
      sheet.redraw();
      return sheet.focus('[name=label]');
    }
    await sheet.close();
    app.draw();
  }

  const sheet = app.openSheet({
    draw: () => h`${sheetHead(type === 'out' ? 'Categoria de gasto' : 'Categoria de entrada', 'muted')}
      <h2 id="sheet-title">${parent ? `Nova subcategoria de ${parent}` : 'Nova categoria'}</h2>
      <input class="form-control" name="label" maxlength="${CATEGORY_LENGTH}" autocomplete="off" enterkeyhint="done"
        aria-label="Categoria" placeholder="Ex.: Pet" value="${draft.label}">
      ${chipRow({
        label: 'Dentro de',
        selected: draft.parent,
        pick: 'parent',
        options: [
          { value: '', title: 'Nenhuma' },
          ...parents().map((name) => ({
            value: name,
            title: name,
            icon: categoryIcon(app.account, name),
            color: categoryColor(app.account, name),
          })),
        ],
      })}
      <h3 class="sheet-label">Ícone</h3>${iconPicker({ label: 'Ícone', icons: CATEGORY_ICONS, selected: draft.icon || categoryIcon(app.account, inherited()) })}
      <h3 class="sheet-label">Cor</h3>${colorPicker({ colors: CATEGORY_COLORS, selected: draft.color || categoryColor(app.account, inherited()) })}
      ${sheetFoot(problem, 'Criar categoria')}`,
    actions: {
      parent({ value }) {
        draft.parent = value;
        sheet.redraw();
      },
      icon({ icon }) {
        draft.icon = icon;
        sheet.redraw();
      },
      color: ({ color }) => paint(color),
      save,
    },
    inputs: {
      label({ value }) {
        draft.label = value;
      },
    },
    changes: {
      color: ({ value }) => paint(value),
    },
    onClose: () => onDone?.(created),
  });
}
