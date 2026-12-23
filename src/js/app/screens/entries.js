// Todos os lançamentos, de tudo ou de uma conta só, um mês de cada vez.
import { relativeDay } from '../../features/day/labels.js';
import { accountBalance, monthStats } from '../../features/finance/calculations.js';
import { listEntries } from '../../features/finance/entry.js';
import { monthStart, monthTitle } from '../../features/finance/month.js';
import { financeMonthOf } from '../../features/finance/period.js';
import { plain } from '../../features/search/find.js';
import { backLink, segmented } from '../../ui/controls.js';
import { icon } from '../../ui/icons.js';
import { amount } from '../../ui/figures.js';
import { block, list, listRow } from '../../ui/lists.js';
import { brl } from '../../utils/currency.js';
import { h } from '../../utils/dom.js';
import { hrefOf } from '../navigation.js';

const FILTERS = [
  ['', 'Tudo'],
  ['out', 'Saiu'],
  ['in', 'Entrou'],
  ['tr', 'Transferi'],
];
const PAGE = 60;

const SIGNS = { in: ['good', '+ '], out: ['bad', '− '] };
const num = (cents, type) => {
  const [tone, sign] = SIGNS[type] || ['', ''];
  return h`<span class="num ${tone}">${sign}${brl(cents)}</span>`;
};

/** Uma linha de lançamento. Tocar abre a folha dele. @param {any} finance @param {any} entry @param {string} today */
export function entryRow({ accounts }, entry, today) {
  const nameOf = (id) => accounts.find((account) => account.id === id)?.name || '';
  const isTransfer = entry.type === 'tr';
  return listRow({
    date: relativeDay(entry.date, today),
    title: entry.desc || (isTransfer ? 'Transferência' : entry.category),
    note:
      entry.paid === false
        ? h`<span class="${entry.date < today && 'bad'}">${entry.type === 'in' ? 'Falta receber' : 'Falta pagar'}</span>`
        : isTransfer
          ? [nameOf(entry.accountId), nameOf(entry.toAccountId)].filter(Boolean).join(' para ')
          : entry.type === 'out'
            ? (entry.category || '').replace(' > ', ', ')
            : nameOf(entry.accountId),
    trail: num(entry.cents, entry.type),
    data: { action: 'entry', id: entry.id },
  });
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

/** @param {import('../app.js').App} app */
export function entriesScreen(app) {
  let type = '';
  let category = '';
  let shown = PAGE;
  let query = '';
  const accountId = () => new URLSearchParams(window.location.search).get('conta') || '';

  return {
    show({ category: next = '' }) {
      category = next;
      type = next ? 'out' : '';
      shown = PAGE;
      query = '';
    },
    onOpen() {
      if (accountId()) category = '';
    },
    dock: () => ({ accountId: accountId() }),
    draw() {
      const { finance } = app.account;
      const account = finance.accounts.find(({ id }) => id === accountId());
      const words = plain(query).split(/\s+/).filter(Boolean);
      const entries = listEntries(finance, { type, category, accountId: account?.id, today: app.today }).filter(
        (entry) => words.every((word) => searchable(finance, entry).includes(word)),
      );
      const start = monthStart(app.account.settings.prefs);
      const hasTotals = !account && !category && !words.length && type !== 'tr';
      const total = entries.reduce((sum, { cents }) => sum + cents, 0);
      return h`<div class="narrow">${
        account
          ? backLink({ title: 'Contas', href: hrefOf('contas') })
          : backLink({ title: 'Mês', href: hrefOf('mes') })
      }<h1 tabindex="-1">${account?.name || 'Lançamentos'}</h1>${
        account &&
        h`<p class="amount-label">Saldo<button class="btn btn-link" type="button" data-action="edit-account">Editar</button></p>
          ${amount(accountBalance(account, finance.tx))}`
      }<div class="search-field entries-search">${icon('search')}<input class="form-control" name="entry-search" type="search"
        enterkeyhint="search" autocomplete="off" aria-label="Buscar nos lançamentos" placeholder="Buscar nos lançamentos"
        value="${query}"></div>${segmented(
          'Filtrar',
          FILTERS.map(([value, title]) => ({
            title,
            selected: type === value,
            data: { action: 'filter', type: value },
          })),
        )}${
          category &&
          h`<p class="list-total"><button class="btn btn-light btn-sm" type="button" data-action="clear-category"
          aria-label="Tirar o filtro ${category}">${category}${icon('x-lg')}</button> ${num(total)}</p>`
        }${
          entries.length
            ? h`${byMonth(entries.slice(0, shown), start).map(([month, rows]) =>
                block(
                  monthTitle(month, app.today),
                  h`${hasTotals && monthTotals(finance, month, start, type)}${list(
                    rows.map((entry) => entryRow(finance, entry, app.today)),
                  )}`,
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
      'clear-category'() {
        category = '';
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
