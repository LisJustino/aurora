// Todos os lançamentos, de tudo ou de uma conta só, um mês de cada vez.
import { relativeDay } from '../../features/day/labels.js';
import { accountBalance, accountMonth, monthStats } from '../../features/finance/calculations.js';
import { bankOf, unsaidBank } from '../../features/finance/banks.js';
import { categoryColor, categoryIcon } from '../../features/finance/colors.js';
import { bankLogo } from '../../ui/bank-logo.js';
import { categoryChoices, listEntries, setEntryCategory } from '../../features/finance/entry.js';
import { hasBusiness, monthStart, monthTitle, SCOPE_NAMES, scopedFinance } from '../../features/finance/month.js';
import { MONTH_NAMES } from '../../features/planning/goals.js';
import { financeMonthOf } from '../../features/finance/period.js';
import { plain } from '../../features/search/find.js';
import { backLink, segmented, selectRow } from '../../ui/controls.js';
import { duo, icon } from '../../ui/icons.js';
import { accountCard } from '../../ui/figures.js';
import { block, list, listRow } from '../../ui/lists.js';
import { brl } from '../../utils/currency.js';
import { h } from '../../utils/dom.js';
import { hrefOf } from '../navigation.js';
import { openNewCategorySheet } from '../sheets/category-new.js';
import { wide } from '../wide.js';

/** @typedef {import('../../features/finance/month.js').Scope} Scope */

const FILTERS = [
  ['', 'Tudo'],
  ['out', 'Saiu'],
  ['in', 'Entrou'],
  ['tr', 'Transferi'],
];
const PAGE = 60;
const NEW = '+';

const SIGNS = { in: ['good', '+ '], out: ['out', '− '] };
const num = (cents, type) => {
  const [tone, sign] = SIGNS[type] || ['', ''];
  return h`<span class="num ${tone}">${sign}${brl(cents)}</span>`;
};

const nameIn = (accounts, id) => accounts.find((account) => account.id === id)?.name || '';
const titleOf = ({ type, desc, category }) => desc || (type === 'tr' ? 'Transferência' : category);
const waitingNote = (entry, today) =>
  entry.paid === false &&
  h`<span class="${entry.date < today && 'bad'}">${entry.type === 'in' ? 'Falta receber' : 'Falta pagar'}</span>`;

/** O que se diz embaixo do nome: o que falta, para onde foi, a categoria ou a conta. */
function noteOf(accounts, entry, today) {
  const nameOf = (id) => nameIn(accounts, id);
  const waiting = waitingNote(entry, today);
  if (waiting) return waiting;
  if (entry.type === 'tr') return [nameOf(entry.accountId), nameOf(entry.toAccountId)].filter(Boolean).join(' para ');
  return entry.type === 'out' ? (entry.category || '').replace(' > ', ', ') : nameOf(entry.accountId);
}

/** Uma linha de lançamento. Tocar abre a folha dele. @param {any} finance @param {any} entry @param {string} today */
export function entryRow({ accounts }, entry, today) {
  return listRow({
    date: relativeDay(entry.date, today),
    title: titleOf(entry),
    note: noteOf(accounts, entry, today),
    trail: num(entry.cents, entry.type),
    data: { action: 'entry', id: entry.id },
  });
}

/** Na tela de uma conta e no Mês, o desenho da categoria na cor dela vem antes, e o dia desce para a segunda linha. */
export function markedRow(account, entry, today) {
  const isTransfer = entry.type === 'tr' || entry.isCrossing;
  const color = !isTransfer && entry.category && categoryColor(account, entry.category);
  const note =
    isTransfer || entry.paid === false || entry.type === 'out'
      ? noteOf(account.finance.accounts, entry, today)
      : entry.category;
  return listRow({
    lead: h`<i class="item-mark entry-mark"${color && h` style="--hue:${color}"`}>${duo(isTransfer ? 'arrow-left-right' : categoryIcon(account, entry.category || ''))}</i>`,
    title: titleOf(entry),
    note: h`${relativeDay(entry.date, today)}${note && h` · ${note}`}`,
    trail: num(entry.cents, entry.type),
    data: { action: 'entry', id: entry.id },
  });
}

/** O mês em tabela, para a tela larga. O nome abre a folha, e a categoria muda na própria linha. */
function entryTable(account, rows, today) {
  const { finance, settings } = account;
  const categoryOf = (entry) =>
    entry.type === 'tr' || entry.isCrossing
      ? h`<span class="muted">Transferência</span>`
      : selectRow({
          label: `Categoria de ${titleOf(entry)}`,
          hideLabel: true,
          selected: entry.category || '',
          pick: 'category',
          data: { id: entry.id },
          lead: h`<span class="swatch"${entry.category && h` style="--tone:${categoryColor(account, entry.category)}"`}></span>`,
          options: [
            ...(entry.category ? [] : [['', 'Sem categoria']]),
            ...categoryChoices(settings, entry.type, entry.category).map((name) => [name, name.replace(' > ', ', ')]),
            [NEW, 'Nova categoria…'],
          ],
        });
  return h`<table class="entry-table"><thead><tr><th scope="col">Dia</th><th scope="col">Nome</th>
    <th scope="col">Categoria</th><th scope="col">Conta</th><th scope="col">Valor</th></tr></thead><tbody>${rows.map(
      (entry) => h`<tr data-item="${entry.id}"><td>${relativeDay(entry.date, today)}</td>
        <td><button type="button" data-action="entry" data-id="${entry.id}"><b>${titleOf(entry)}</b>${
          entry.paid === false && h`<small>${waitingNote(entry, today)}</small>`
        }</button></td><td>${categoryOf(entry)}</td>
        <td>${[entry.accountId, entry.toAccountId]
          .map((id) => nameIn(finance.accounts, id))
          .filter(Boolean)
          .join(' para ')}</td><td>${num(entry.cents, entry.type)}</td></tr>`,
    )}</tbody></table>`;
}

const searchable = ({ accounts }, { desc, category, accountId, toAccountId }) =>
  plain(
    [
      desc,
      category,
      ...accounts.filter(({ id }) => id === accountId || id === toAccountId).map(({ name }) => name),
    ].join(' '),
  );

/** Entrou e saiu do mês, com a mesma conta da aba Mês. */
function monthTotals(finance, month, start, type) {
  const accountOf = (id) => finance.accounts.find((account) => account.id === id);
  const { inAll, outAll } = monthStats(finance.tx, month, accountOf, start);
  return h`<p class="muted">${type !== 'out' && h`Entrou ${num(inAll, 'in')}`}${!type && ' · '}${
    type !== 'in' && h`${type ? 'Saiu' : 'saiu'} ${num(outAll, 'out')}`
  }</p>`;
}

/** @param {any[]} entries do mais novo ao mais antigo @param {number} start */
function byMonth(entries, start) {
  const months = new Map();
  for (const entry of entries) {
    const month = financeMonthOf(entry.date, start);
    months.set(month, [...(months.get(month) || []), entry]);
  }
  return [...months];
}

/** De tudo, ou de uma conta só, com o cartão dela. */
const heading = ({ tx }, account, month, start) =>
  account
    ? h`${backLink({ title: 'Contas', href: hrefOf('contas') })}${accountCard({
        name: account.name || 'Lançamentos',
        logo: bankLogo(bankOf(account), unsaidBank(account, bankOf(account))),
        balance: accountBalance(account, tx),
        month: MONTH_NAMES[Number(month.slice(5)) - 1].slice(0, 3).toLowerCase(),
        ...accountMonth(tx, account.id, month, start),
      })}`
    : h`${backLink({ title: 'Mês', href: hrefOf('mes') })}<h1 tabindex="-1">Lançamentos</h1>`;

/** O filtro que veio da tela de antes, com um botão para tirar. @param {string} category @param {Scope} scope @param {number} cents */
function chosenFilter(category, scope, cents) {
  const names = [category.replace(' > ', ', '), scope !== 'all' && SCOPE_NAMES[scope]].filter(Boolean).join(' · ');
  return (
    names &&
    h`<p class="list-total"><button class="btn btn-light btn-sm" type="button" data-action="clear-filter"
      aria-label="Tirar o filtro ${names}">${names}${icon('x-lg')}</button> ${category && num(cents)}</p>`
  );
}

/** @param {import('../app.js').App} app */
export function entriesScreen(app) {
  /** O filtro que a tela de antes pediu. @type {{ category?: string, scope?: Scope }} */
  let asked = {};
  let type = '';
  let category = '';
  let scope = 'all';
  let shown = PAGE;
  /** Mês escolhido em "Ver mais", no formato da tela Mês. Sem ele, todos os meses. */
  let monthOnly = '';
  let query = '';
  function changeCategory(id, name) {
    const undo = app.change((draft) => setEntryCategory(draft, id, name));
    app.draw();
    app.say(`Agora em ${name.replace(' > ', ', ')}`, undo);
  }

  const accountId = () => new URLSearchParams(window.location.search).get('conta') || '';

  return {
    show(filter) {
      asked = filter;
    },
    onOpen() {
      ({ category = '', scope = 'all' } = asked);
      monthOnly = asked.month || '';
      asked = {};
      type = category ? 'out' : '';
      shown = PAGE;
      query = '';
    },
    dock: () => ({ accountId: accountId() }),
    draw() {
      const { finance } = app.account;
      if (!hasBusiness(finance)) scope = 'all';
      const own = scopedFinance(finance, scope);
      const account = finance.accounts.find(({ id }) => id === accountId());
      const words = plain(query).split(/\s+/).filter(Boolean);
      const entries = listEntries(own, { type, category, accountId: account?.id, today: app.today }).filter(
        (entry) =>
          words.every((word) => searchable(finance, entry).includes(word)) &&
          (!monthOnly || financeMonthOf(entry.date, monthStart(app.account.settings.prefs)) === monthOnly),
      );
      const start = monthStart(app.account.settings.prefs);
      const hasTotals = !account && !category && !words.length && type !== 'tr';
      const total = entries.reduce((sum, { cents }) => sum + cents, 0);
      const month = financeMonthOf(app.today, start);
      return h`<div class="${wide.matches ? 'entries-wide' : 'narrow'}">${heading(finance, account, month, start)}<div class="entries-tools"><div class="search-field entries-search">${icon('search')}<input class="form-control" name="entry-search" type="search"
        enterkeyhint="search" autocomplete="off" aria-label="Buscar nos lançamentos" placeholder="Buscar nos lançamentos"
        value="${query}"></div>${segmented(
          'Filtrar',
          FILTERS.map(([value, title]) => ({
            title,
            selected: type === value,
            data: { action: 'filter', type: value },
          })),
        )}</div>${chosenFilter(category, scope, total)}${
          entries.length
            ? h`${byMonth(entries.slice(0, shown), start).map(([month, rows]) =>
                block(
                  monthTitle(month, app.today),
                  h`${hasTotals && monthTotals(own, month, start, type)}${
                    wide.matches
                      ? entryTable(app.account, rows, app.today)
                      : list(
                          rows.map((entry) =>
                            account ? markedRow(app.account, entry, app.today) : entryRow(finance, entry, app.today),
                          ),
                        )
                  }`,
                ),
              )}${
                entries.length > shown &&
                h`<button class="btn btn-light" type="button" data-action="more">Mostrar mais</button>`
              }`
            : h`<p class="block-empty">${words.length ? `Nada com “${query.trim()}”.` : 'Nada por aqui.'}</p>`
        }</div>`;
    },
    inputs: {
      'entry-search'({ value }) {
        query = value;
        shown = PAGE;
        app.draw();
      },
    },
    actions: {
      filter({ type: next }) {
        type = next;
        category = '';
        shown = PAGE;
        app.draw();
      },
      category({ id, value }) {
        if (value !== NEW) return changeCategory(id, value);
        // A lista volta a mostrar a de agora, e só muda se a nova for criada.
        app.draw();
        const { type: kind } = app.account.finance.tx.find((entry) => entry.id === id);
        openNewCategorySheet(app, kind, (name) => name && changeCategory(id, name));
      },
      'clear-filter'() {
        category = '';
        scope = 'all';
        app.draw();
      },
      more() {
        shown += PAGE;
        app.draw();
      },
      'edit-account': () => app.money.account({ id: accountId() }),
    },
  };
}
