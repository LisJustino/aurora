// A folha de lançar: gastei, recebi, transferi. A mesma folha muda um lançamento que já existe.
import { capitalize, relativeDay } from '../../features/day/labels.js';
import {
  addEntry,
  categoryNames,
  entryProblem,
  everydayAccounts,
  guessCategory,
  nextInstallments,
  removeEntries,
  splitInstallment,
  updateEntry,
  usualAccount,
} from '../../features/finance/entry.js';
import { addCategory, CATEGORY_LENGTH } from '../../features/finance/categories.js';
import { categoryColor, categoryIcon } from '../../features/finance/colors.js';
import { isSaved } from '../../features/finance/wallet.js';
import { iconButton, option, segmented, selectRow, switchRow } from '../../ui/controls.js';
import { duo } from '../../ui/icons.js';
import { brl } from '../../utils/currency.js';
import { addDays, isDay } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';
import { openAccountSheet } from './account.js';
import { openBulkSheet } from './bulk.js';
import { accountSelect, amountInput, daySelect, draftInputs, OTHER_DAY, sheetFoot } from './form.js';

const TYPES = [
  ['out', 'Gastei'],
  ['in', 'Recebi'],
  ['tr', 'Transferi'],
];
const KIND = { out: 'Gasto', in: 'Entrada', tr: 'Transferência' };
const DONE = { out: 'Gasto lançado', in: 'Entrada lançada', tr: 'Transferência feita' };
const TIMES = [1, 2, 3, 4, 5, 6, 10, 12];
const SPLIT = 'parcelar';
const NEW = '+';

const isCard = (finance, id) => finance.accounts.some((account) => account.id === id && account.type === 'credit');

/**
 * @param {import('../app.js').App} app
 * @param {{ type?: 'out' | 'in' | 'tr', id?: string, accountId?: string, toAccountId?: string }} [options] `id` muda
 *   um lançamento que já existe
 */
export function openEntrySheet(app, { type = 'out', id = '', accountId = '', toAccountId = '' } = {}) {
  const { finance, settings } = app.account;
  const saved = finance.tx.find((tx) => tx.id === id);
  const draft = {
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
  let isCategoryChosen = Boolean(saved);
  let problem = '';
  let isSplitting = false;
  let isOtherDay = false;
  let isNewCategory = false;
  let newName = '';

  /** Ao trocar o tipo, a conta precisa servir para ele: cartão não recebe nem transfere. */
  function fitAccounts() {
    const allowed = draft.type === 'out' ? finance.accounts : everydayAccounts(finance);
    if (!allowed.some((account) => account.id === draft.accountId)) draft.accountId = usualAccount(finance, draft.type);
    if (draft.type !== 'tr') return;
    if (!draft.toAccountId || draft.toAccountId === draft.accountId)
      draft.toAccountId = allowed.find((account) => account.id !== draft.accountId)?.id || '';
  }
  if (!saved) fitAccounts();
  const guess = () => {
    if (!isCategoryChosen && draft.type !== 'tr') draft.category = guessCategory(app.account, draft.title, draft.type);
  };
  guess();

  function whenRow() {
    const yesterday = addDays(app.today, -1);
    return h`${daySelect({
      days: [app.today, yesterday].map((day) => ({ day, title: capitalize(relativeDay(day, app.today)) })),
      date: draft.date,
      isOther: isOtherDay,
      action: 'day',
      data: { name: 'date' },
      fallback: app.today,
    })}${
      draft.date > app.today &&
      draft.type !== 'tr' &&
      !isCard(finance, draft.accountId) &&
      h`<p class="form-text">Fica em ${draft.type === 'in' ? 'Falta receber' : 'Falta pagar'} até o dia chegar.</p>`
    }`;
  }

  function categoryRow() {
    const names = categoryNames(settings, draft.type);
    const all = draft.category && !names.includes(draft.category) ? [draft.category, ...names] : names;
    const color = categoryColor(app.account, draft.category);
    return h`${selectRow({
      label: 'Categoria',
      selected: isNewCategory ? NEW : draft.category,
      options: [...all.map((name) => [name, name.replace(' > ', ', ')]), [NEW, '+ Nova categoria']],
      pick: 'category',
      lead: h`<span style="--duo:${color}">${duo(categoryIcon(app.account, draft.category))}</span>`,
    })}${
      isNewCategory &&
      h`<div class="new-category"><input class="form-control" name="newCategory" maxlength="${CATEGORY_LENGTH}"
        autocomplete="off" enterkeyhint="done" aria-label="Nome da categoria" placeholder="Nome da categoria">
        <button class="btn btn-light" type="button" data-action="create-category">Criar</button></div>`
    }`;
  }

  function timesRow() {
    const options = (isSplitting ? TIMES : [1]).map((times) => [times, times === 1 ? 'À vista' : `${times}x`]);
    return h`${selectRow({
      label: 'Em quantas vezes',
      selected: draft.times,
      options: isSplitting ? options : [...options, [SPLIT, 'Parcelar']],
      pick: 'times',
    })}${
      draft.times > 1 &&
      draft.cents > 0 &&
      h`<p class="form-text">${draft.times} de ${brl(Math.floor(draft.cents / draft.times))}</p>`
    }`;
  }

  function createCategory() {
    const name = newName.replace(/\s+/g, ' ').trim();
    if (!name) return sheet.focus('[name=newCategory]');
    app.change((account) => addCategory(account, draft.type, name));
    const found = categoryNames(app.account.settings, draft.type).find(
      (other) => other.localeCompare(name, 'pt-BR', { sensitivity: 'base' }) === 0,
    );
    draft.category = found || draft.category;
    isCategoryChosen = true;
    isNewCategory = false;
    newName = '';
    sheet.redraw();
  }

  function moneyRows() {
    const onCard = isCard(finance, draft.accountId);
    const { total } = splitInstallment(draft.title);
    const allowed = draft.type === 'out' ? finance.accounts : everydayAccounts(finance);
    // Guardado não paga compra, a não ser que o lançamento já esteja nele.
    const paying = allowed.filter((account) => !isSaved(account) || account.id === draft.accountId);
    const accounts = draft.type === 'out' && paying.length ? paying : allowed;
    return h`<label class="visually-hidden" for="entry-title">${draft.type === 'out' ? 'O que foi' : 'De onde veio'}</label>
      <input class="form-control entry-title" id="entry-title" name="title" maxlength="80" autocomplete="off"
        enterkeyhint="done" placeholder="${draft.type === 'out' ? 'O que foi? Ex.: farmácia' : 'De onde veio? Ex.: salário'}"
        value="${draft.title}">
      ${accountSelect(draft.type === 'out' ? 'Pagou com' : 'Caiu em', accounts, draft.accountId, 'accountId')}
      ${draft.type === 'out' && onCard && !saved && timesRow()}${total > 0 && h`<p class="form-text">O que mudar aqui vale só para esta parcela.</p>`}
      ${categoryRow()}${whenRow()}${
        !saved &&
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
    return h`${accountSelect('Sai de', accounts, draft.accountId, 'accountId')}
      ${accountSelect(
        'Entra em',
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
      : h`<h2 class="visually-hidden" id="sheet-title">Lançar</h2><div class="sheet-tabs">${segmented(
          'O que aconteceu',
          TYPES.map(([value, title]) => ({
            title,
            selected: draft.type === value,
            data: { action: 'type', type: value },
          })),
        )}${iconButton({ title: 'Fechar', icon: 'x-lg', data: { action: 'close-sheet' } })}</div>`;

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
    onOpen: (area) => !saved && setTimeout(() => area.querySelector('[name=amount]')?.focus(), 350),
    actions: {
      type({ type: next }) {
        draft.type = next;
        draft.times = 1;
        problem = '';
        isCategoryChosen = false;
        fitAccounts();
        guess();
        sheet.redraw();
      },
      set({ name, value }) {
        draft[name] = value;
        if (name === 'accountId' && !isCard(finance, value)) draft.times = 1;
        sheet.redraw();
      },
      times({ value }) {
        if (value === SPLIT) isSplitting = true;
        else draft.times = Number(value);
        if (draft.times > 1) draft.monthly = false;
        sheet.redraw();
      },
      category({ value }) {
        isNewCategory = value === NEW;
        if (!isNewCategory) draft.category = value;
        isCategoryChosen = true;
        sheet.redraw();
        if (isNewCategory) sheet.focus('[name=newCategory]');
      },
      'create-category': createCategory,
      day({ value }) {
        isOtherDay = value === OTHER_DAY;
        if (!isOtherDay) draft.date = value;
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
        const found = entryProblem(draft);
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
      newCategory({ value }) {
        newName = value;
      },
      amount(input) {
        draftInputs(draft, { money: ['amount'] }).amount(input);
        draft.cents = draft.amount;
      },
    },
    changes: {
      newCategory: createCategory,
      title() {
        guess();
        sheet.redraw();
      },
      amount: () => sheet.redraw(),
      date({ value }) {
        if (isDay(value)) draft.date = value;
        sheet.redraw();
      },
    },
  });
}
