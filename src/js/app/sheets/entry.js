// A folha de lançar: gastei, recebi, transferi. A mesma folha muda um lançamento que já existe.
import { capitalize, relativeDay } from '../../features/day/labels.js';
import {
  addEntry,
  categoryChoices,
  entryProblem,
  everydayAccounts,
  guessCategory,
  nextInstallments,
  removeEntries,
  splitInstallment,
  updateEntry,
  usualAccount,
} from '../../features/finance/entry.js';
import { monthTitle } from '../../features/finance/month.js';
import { categoryColor, categoryIcon } from '../../features/finance/colors.js';
import { isSaved } from '../../features/finance/wallet.js';
import { chipRow, option, periodNav, segmented, switchRow } from '../../ui/controls.js';
import { duo, icon } from '../../ui/icons.js';
import { monthGrid } from '../../ui/calendar.js';
import { brl } from '../../utils/currency.js';
import { addDays, shiftMonth } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';
import { openAccountSheet } from './account.js';
import { openBulkSheet } from './bulk.js';
import { openNewCategorySheet } from './category-new.js';
import { accountChips, amountInput, draftInputs, OTHER_DAY, sheetFoot } from './form.js';

const TYPES = [
  ['out', 'Gastei'],
  ['in', 'Recebi'],
  ['tr', 'Transferi'],
];
const KIND = { out: 'Gasto', in: 'Entrada', tr: 'Transferência' };
const DONE = { out: 'Gasto lançado', in: 'Entrada lançada', tr: 'Transferência feita' };
const TIMES = [1, 2, 3, 4, 5, 6, 10, 12];
const NEW = '+';

const isCard = (finance, id) => finance.accounts.some((account) => account.id === id && account.type === 'credit');

/**
 * @param {import('../app.js').App} app
 * @param {{ type?: 'out' | 'in' | 'tr', id?: string, accountId?: string, toAccountId?: string, resume?: any }} [options]
 *   `id` muda um lançamento que já existe, `resume` volta ao que estava sendo preenchido
 */
export function openEntrySheet(app, { type = 'out', id = '', accountId = '', toAccountId = '', resume } = {}) {
  const { finance, settings } = app.account;
  const saved = finance.tx.find((tx) => tx.id === id);
  const draft = resume || {
    type: saved?.type || type,
    cents: saved?.cents || 0,
    title: saved?.desc || '',
    accountId: saved?.accountId || accountId,
    toAccountId: saved?.toAccountId || toAccountId,
    category: saved?.category || '',
    date: saved?.date || app.today,
    times: 1,
    monthly: false,
  };
  let isCategoryChosen = Boolean(saved || resume);
  let problem = '';
  let isOtherDay = false;
  let showsTimes = false;
  /** Qual menu de categoria está aberto. */
  let openRow = '';
  let shownMonth = draft.date.slice(0, 7);

  /** Ao trocar o tipo, a conta precisa servir para ele: cartão não recebe nem transfere. */
  function fitAccounts() {
    const allowed = draft.type === 'out' ? finance.accounts : everydayAccounts(finance);
    if (!allowed.some((account) => account.id === draft.accountId)) draft.accountId = usualAccount(finance, draft.type);
    if (draft.type !== 'tr') return;
    if (!draft.toAccountId || draft.toAccountId === draft.accountId)
      draft.toAccountId = allowed.find((account) => account.id !== draft.accountId)?.id || '';
  }
  if (!saved && !resume) fitAccounts();
  const guess = () => {
    if (!isCategoryChosen && draft.type !== 'tr') draft.category = guessCategory(app.account, draft.title, draft.type);
  };
  guess();

  function whenRow() {
    const days = [app.today, addDays(app.today, -1)];
    const isOther = isOtherDay || !days.includes(draft.date);
    return h`${chipRow({
      label: 'Quando',
      selected: isOther ? OTHER_DAY : draft.date,
      pick: 'day',
      options: [
        ...days.map((day) => ({ value: day, title: capitalize(relativeDay(day, app.today)) })),
        { value: OTHER_DAY, title: 'Outro dia', icon: 'calendar3' },
      ],
    })}${
      isOther &&
      h`<div class="sheet-calendar">${periodNav({
        title: monthTitle(shownMonth, app.today),
        previous: { action: 'shown-month', month: shiftMonth(shownMonth, -1) },
        next: { action: 'shown-month', month: shiftMonth(shownMonth, 1) },
      })}${monthGrid({
        month: shownMonth,
        today: app.today,
        selected: draft.date,
        firstDay: settings.look?.weekStart === 0 ? 0 : 1,
        dayOf: () => ({ share: null }),
      })}</div>`
    }${
      draft.date > app.today &&
      draft.type !== 'tr' &&
      !isCard(finance, draft.accountId) &&
      h`<p class="form-text">Fica em Falta resolver até o dia chegar.</p>`
    }`;
  }

  /** Categoria e subcategoria num menu do app, com o desenho de cada uma. */
  function categoryRow() {
    const names = categoryChoices(settings, draft.type, draft.category);
    const [parent, child] = draft.category.split(' > ');
    const roots = [...new Set(names.map((name) => name.split(' > ')[0]))];
    const children = names.filter((name) => name.startsWith(`${parent} > `));
    const menuItem = (action, value, title, selected, drawing, color) =>
      h`<button class="option-button${selected ? ' is-on' : ''}" type="button" data-action="${action}" data-value="${value}"${
        color && h` style="--duo:${color}"`
      }>${duo(drawing)}<span>${title}</span>${selected && icon('check-lg')}</button>`;
    const rootMenu = h`${roots.map((name) =>
      menuItem(
        'category',
        name,
        name,
        name === parent,
        categoryIcon(app.account, name),
        categoryColor(app.account, name),
      ),
    )}${menuItem('category', NEW, 'Nova categoria…', false, 'plus-lg')}`;
    const childMenu = h`${menuItem('subcategory', '', 'Nenhuma', !child, 'tag')}${children.map((name) =>
      menuItem(
        'subcategory',
        name,
        name.split(' > ')[1],
        name === draft.category,
        categoryIcon(app.account, name),
        categoryColor(app.account, name),
      ),
    )}${menuItem('subcategory', NEW, 'Nova subcategoria…', false, 'plus-lg')}`;
    const current = draft.category || parent || '';
    return h`<div>${option({
      title: 'Categoria',
      value: parent || '',
      icon: categoryIcon(app.account, current),
      color: categoryColor(app.account, current),
      open: openRow === 'category',
      content: openRow === 'category' ? rootMenu : '',
      data: { action: 'row', row: 'category' },
    })}</div><div>${option({
      title: 'Subcategoria',
      value: child || 'Nenhuma',
      icon: categoryIcon(app.account, current),
      color: categoryColor(app.account, current),
      open: openRow === 'subcategory',
      content: openRow === 'subcategory' ? childMenu : '',
      data: { action: 'row', row: 'subcategory' },
    })}</div>`;
  }

  function timesRow() {
    const each = draft.cents > 0 ? ` de ${brl(Math.floor(draft.cents / draft.times))}` : '';
    return h`<div>${option({
      title: 'Parcelar',
      value: draft.times > 1 ? `${draft.times}x${each}` : 'À vista',
      icon: 'credit-card',
      open: showsTimes,
      content: chipRow({
        label: 'Em quantas vezes',
        selected: String(draft.times),
        pick: 'times',
        options: TIMES.map((times) => ({ value: String(times), title: times === 1 ? 'À vista' : `${times}x` })),
      }),
      data: { action: 'show-times' },
    })}</div>`;
  }

  /** A categoria nova tem a folha dela. Na volta, o lançamento continua de onde estava. */
  async function newCategory(parent = '') {
    await sheet.close();
    openNewCategorySheet(
      app,
      draft.type,
      (name) => openEntrySheet(app, { id, resume: name ? { ...draft, category: name } : draft }),
      parent,
    );
  }

  function moneyRows() {
    const { total } = splitInstallment(draft.title);
    const allowed = draft.type === 'out' ? finance.accounts : everydayAccounts(finance);
    // Guardado não paga compra, a não ser que o lançamento já esteja nele.
    const paying = allowed.filter((account) => !isSaved(account) || account.id === draft.accountId);
    const accounts = draft.type === 'out' && paying.length ? paying : allowed;
    return h`<label class="visually-hidden" for="entry-title">${draft.type === 'out' ? 'O que foi' : 'De onde veio'}</label>
      <input class="form-control entry-title" id="entry-title" name="title" maxlength="80" autocomplete="off"
        enterkeyhint="done" placeholder="${draft.type === 'out' ? 'O que foi? Ex.: farmácia' : 'De onde veio? Ex.: salário'}"
        value="${draft.title}">
      ${accountChips(draft.type === 'out' ? 'Pagou com' : 'Caiu em', finance, accounts, draft.accountId, 'accountId')}
      ${draft.type === 'out' && !saved && timesRow()}${total > 0 && h`<p class="form-text">O que mudar aqui vale só para esta parcela.</p>`}
      ${categoryRow()}${whenRow()}${
        (!saved || (!saved.groupId && !saved.recId && saved.type !== 'tr')) &&
        draft.times === 1 &&
        switchRow({
          title: 'Todo mês',
          note: `Volta no dia ${Number(draft.date.slice(8))} de cada mês`,
          icon: 'arrow-repeat',
          checked: draft.monthly,
          data: { action: 'monthly' },
        })
      }`;
  }

  function transferRows() {
    const accounts = everydayAccounts(finance);
    return h`${accountChips('Sai de', finance, accounts, draft.accountId, 'accountId')}
      ${accountChips(
        'Entra em',
        finance,
        // Pagamento de fatura também é transferência, e o destino é o cartão.
        isCard(finance, draft.toAccountId) ? finance.accounts : accounts,
        draft.toAccountId,
        'toAccountId',
      )}
      <p class="form-text">Só entre contas suas. Pix para outra pessoa é gasto.</p>${whenRow()}`;
  }

  function noAccount() {
    const isTransfer = draft.type === 'tr';
    return h`<p class="muted">${
      isTransfer
        ? 'Transferir é mover dinheiro entre contas suas. Você precisa de duas.'
        : 'Antes, diga onde fica o seu dinheiro. Só o nome e quanto tem.'
    }</p><div class="actions"><button class="btn btn-primary" type="button" data-action="new-account">Nova conta</button></div>`;
  }

  function removeRows() {
    const next = nextInstallments(finance, saved);
    return h`<div>${
      next > 0 &&
      option({
        title: `Apagar esta e as próximas ${next}`,
        icon: 'trash3',
        danger: true,
        data: { action: 'remove-next' },
      })
    }${option({ title: 'Apagar', icon: 'trash3', danger: true, data: { action: 'remove' } })}</div>`;
  }

  const head = () =>
    saved
      ? h`${sheetHead(KIND[draft.type], 'muted')}<h2 class="visually-hidden" id="sheet-title">${KIND[draft.type]}</h2>`
      : h`${sheetHead('Lançar', 'muted')}<h2 class="visually-hidden" id="sheet-title">Lançar</h2>${segmented(
          'O que aconteceu',
          TYPES.map(([value, title]) => ({
            title,
            selected: draft.type === value,
            data: { action: 'type', type: value },
          })),
        )}`;

  async function remove(withNext) {
    await sheet.close();
    const undo = app.change((account) => removeEntries(account, id, { now: app.context().now, withNext }));
    app.drawSmoothly();
    app.say('Foi para a lixeira', undo);
  }

  const sheet = app.openSheet({
    draw() {
      const usable = everydayAccounts(finance).length;
      const isMissing = !saved && (draft.type === 'tr' ? usable < 2 : !finance.accounts.length);
      if (isMissing) return h`${head()}${noAccount()}`;
      return h`${head()}${amountInput('amount', 'Valor', draft.cents, false)}${
        draft.type === 'tr' ? transferRows() : moneyRows()
      }${
        saved
          ? removeRows()
          : draft.type !== 'tr' &&
            h`<div class="actions"><button class="btn btn-link" type="button" data-action="bulk">Lançar vários</button></div>`
      }${sheetFoot(problem, saved ? 'Salvar' : { out: 'Lançar gasto', in: 'Lançar entrada', tr: 'Transferir' }[draft.type])}`;
    },
    // Quem já foi para outro campo continua nele: puxar o foco de volta punha o nome dentro do valor.
    onOpen: (area) =>
      !saved &&
      !resume &&
      setTimeout(() => area.querySelector(':focus') || area.querySelector('[name=amount]')?.focus(), 350),
    actions: {
      type({ type: next }) {
        draft.type = next;
        draft.times = 1;
        showsTimes = false;
        problem = '';
        isCategoryChosen = false;
        fitAccounts();
        guess();
        sheet.redraw();
      },
      set({ name, value }) {
        draft[name] = value;
        sheet.redraw();
      },
      'show-times'() {
        showsTimes = !showsTimes;
        sheet.redraw();
      },
      times({ value }) {
        draft.times = Number(value);
        showsTimes = false;
        if (draft.times > 1) draft.monthly = false;
        sheet.redraw();
        sheet.focus('[data-action=show-times]');
      },
      row({ row: name }) {
        openRow = openRow === name ? '' : name;
        sheet.redraw();
      },
      category({ value }) {
        openRow = '';
        if (value === NEW) return void newCategory();
        draft.category = value;
        isCategoryChosen = true;
        sheet.redraw();
      },
      subcategory({ value }) {
        openRow = '';
        const [parent] = draft.category.split(' > ');
        if (value === NEW) return void newCategory(parent);
        draft.category = value || parent;
        isCategoryChosen = true;
        sheet.redraw();
      },
      day({ value, day }) {
        if (day) draft.date = day;
        else if (value !== OTHER_DAY) draft.date = value;
        isOtherDay = Boolean(day) || value === OTHER_DAY;
        shownMonth = draft.date.slice(0, 7);
        sheet.redraw();
      },
      'shown-month'({ month }) {
        shownMonth = month;
        sheet.redraw();
      },
      monthly() {
        draft.monthly = !draft.monthly;
      },
      'new-account'() {
        sheet.close().then(() => openAccountSheet(app));
      },
      bulk() {
        sheet.close().then(() => openBulkSheet(app, draft.accountId));
      },
      remove: () => remove(false),
      'remove-next': () => remove(true),
      async save() {
        const found = entryProblem({ ...draft, isPending: saved?.paid === false }, app.today);
        if (found) {
          problem = found.text;
          sheet.redraw();
          return sheet.focus(`[name=${found.field}]`);
        }
        await sheet.close();
        const context = app.context();
        const undo = app.change((account) =>
          saved ? updateEntry(account, id, draft, context) : addEntry(account, draft, context),
        );
        app.drawSmoothly();
        app.say(saved ? 'Salvo' : DONE[draft.type], undo);
      },
    },
    inputs: {
      ...draftInputs(draft, { text: ['title'] }),
      amount(input) {
        draftInputs(draft, { money: ['amount'] }).amount(input);
        draft.cents = draft.amount;
      },
    },
    changes: {
      title() {
        guess();
        sheet.redraw();
      },
      amount: () => sheet.redraw(),
    },
  });
}
