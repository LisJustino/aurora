import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { longDate, pad, today } from '../utils/dates.js';
import { accountBalanceOn } from '../features/finance/calculations.js';
import { extractFinanceTags } from '../features/finance/quick-entry.js';
import { bankFieldValue, norm, plural } from './core.js';
import { finTools } from './finance-extras.js';
import { listPage } from './planning.js';
import { areaEmpty, cap, expenseTitle, money } from './shell.js';
import { catNames, S, ui } from './state.js';
import {
  isPaid,
  isCredit,
  accById,
  accountDisplayName,
  accountTypeLabel,
  accountOptionLabel,
  ymLabel,
  monthStats,
  cardInfo,
} from './finance-view-base.js';
import { finRow, monthNav } from './finance-view-parts.js';
import { finQuickEntry } from './finance-view-summary.js';

// Finanças: aba Lançamentos
const FIN_FILTERS = [
  ['todos', 'Todos'],
  ['out', 'Despesas'],
  ['in', 'Receitas'],
  ['tr', 'Transferências'],
  ['pendentes', 'Pendentes'],
];
export function filteredTx() {
  const ym = ui.finMonth,
    f = ui.finFilter,
    q = norm(ui.finQ.trim());
  return S.finance.tx
    .filter((t) => {
      if (!t.date.startsWith(ym)) return false;
      if (f === 'pendentes' ? isPaid(t) : f !== 'todos' && t.type !== f) return false;
      if (ui.finCat && t.category !== ui.finCat) return false;
      if (ui.finAcc && t.accountId !== ui.finAcc && t.toAccountId !== ui.finAcc) return false;
      if (ui.finTag && !extractFinanceTags(t.desc).includes(ui.finTag)) return false;
      if (!q) return true;
      const accounts = [accById(t.accountId), accById(t.toAccountId)].filter(Boolean);
      const searchTerms = [
        t.desc,
        t.category,
        t.type === 'in' ? 'receita' : t.type === 'out' ? 'despesa' : 'transferência',
        ...accounts.flatMap((account) => [
          accountDisplayName(account),
          accountTypeLabel(account),
          bankFieldValue(account.bank),
        ]),
      ];
      return searchTerms.some((term) => norm(term || '').includes(q));
    })
    .sort(
      (a, b) =>
        Number(isPaid(a)) - Number(isPaid(b)) ||
        (isPaid(a) ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)) ||
        (b.createdAt || 0) - (a.createdAt || 0),
    );
}
export function txListHtml() {
  const all = filteredTx();
  const page = listPage(
    'transactions',
    JSON.stringify([ui.finMonth, ui.finFilter, ui.finQ, ui.finAcc, ui.finCat, ui.finTag]),
  );
  const r = all.slice(0, page.limit);
  if (!r.length) {
    const filtered = !!(ui.finQ || ui.finAcc || ui.finCat || ui.finTag || ui.finFilter !== 'todos');
    return areaEmpty(
      filtered ? 'Nenhum lançamento encontrado.' : 'Nenhum lançamento neste mês.',
      filtered
        ? 'Ajuste os filtros ou limpe a busca para ver outros lançamentos.'
        : 'Os lançamentos do mês aparecem aqui.',
      filtered
        ? h`<button type="button" class="btn primary" data-action="fin-filters-clear">Limpar filtros</button>`
        : h`<button type="button" class="btn primary"
          data-action="tx-new">${icon('plus', 16)}Criar primeiro lançamento</button>`,
      filtered ? 'search' : 'list',
      'h3',
    );
  }
  const selectedAccount = ui.finAcc ? accById(ui.finAcc) : null;
  const showRunningBalance = Boolean(selectedAccount && !isCredit(selectedAccount));
  const pendingAll = all.filter((t) => !isPaid(t));
  const paidAll = all.filter((t) => isPaid(t));
  const pendingVisible = r.filter((t) => !isPaid(t));
  const paidVisible = r.filter((t) => isPaid(t));
  const pendingTitle = ui.finFilter === 'out' ? 'A pagar' : ui.finFilter === 'in' ? 'A receber' : 'Pendentes';
  const paidTitle =
    ui.finFilter === 'out'
      ? 'Pagos'
      : ui.finFilter === 'in'
        ? 'Recebidos'
        : ui.finFilter === 'tr'
          ? 'Concluídas'
          : 'Pagos e recebidos';
  const renderDayGroups = (visibleItems, bucketAll) => {
    const days = [];
    visibleItems.forEach((t) => {
      const l = days[days.length - 1];
      if (l && l.d === t.date) l.items.push(t);
      else days.push({ d: t.date, items: [t] });
    });
    const netByDay = new Map();
    bucketAll.forEach((t) =>
      netByDay.set(t.date, (netByDay.get(t.date) || 0) + (t.type === 'in' ? t.cents : t.type === 'out' ? -t.cents : 0)),
    );
    return days.map((g) => {
      const net = netByDay.get(g.d);
      const dayBalance = showRunningBalance ? accountBalanceOn(selectedAccount, S.finance.tx, g.d) : null;
      return h`<section class="grp"><h3 class="gh">${g.d === today() ? 'Hoje' : cap(longDate(g.d))}<span
        class="grow"></span>${
          dayBalance !== null
            ? h`<span class="gbal ${dayBalance < 0 ? 'neg' : ''}">Saldo ${money(dayBalance)}</span>`
            : ''
        }<span
        class="gsum ${net > 0 ? 'pos' : ''}">${net ? h`${net > 0 ? '+' : '−'}${money(Math.abs(net))}` : ''}</span></h3><ul
        class="list">${g.items.map(finRow)}</ul></section>`;
    });
  };
  const showSectionHeaders = pendingVisible.length > 0 && paidVisible.length > 0;
  return h`<div class="finance-results-groups">${
    pendingVisible.length
      ? h`<div class="fin-status-section fin-status-pending">${
          showSectionHeaders
            ? h`<div class="fin-status-heading"><span>${pendingTitle}</span><span class="fin-status-count">${pendingAll.length}</span></div>`
            : ''
        }${renderDayGroups(pendingVisible, pendingAll)}</div>`
      : ''
  }${
    paidVisible.length
      ? h`<div class="fin-status-section fin-status-settled${showSectionHeaders ? ' has-divider' : ''}">${
          showSectionHeaders
            ? h`<div class="fin-status-heading"><span>${paidTitle}</span><span class="fin-status-count">${paidAll.length}</span></div>`
            : ''
        }${renderDayGroups(paidVisible, paidAll)}</div>`
      : ''
  }</div>
    ${
      all.length > r.length
        ? h`<p class="small muted">Mostrando ${r.length} de ${all.length} lançamentos</p><button
      type="button" class="btn" data-action="transactions-show-more">Mostrar mais lançamentos</button>`
        : ''
    }`;
}
function finCalendarHtml() {
  const ym = ui.finMonth;
  const [year, month] = ym.split('-').map(Number);
  const weekStart = Number(S.settings.look?.weekStart) === 0 ? 0 : 1;
  const firstDow = new Date(year, month - 1, 1).getDay();
  const leading = (firstDow - weekStart + 7) % 7;
  const daysInMonth = new Date(year, month, 0).getDate();
  const weekHeaders =
    weekStart === 0
      ? ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
      : ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  const all = filteredTx();
  const byDay = new Map();
  all.forEach((tx) => {
    const bucket = byDay.get(tx.date) || { in: 0, out: 0, pend: 0, items: [] };
    if (tx.type === 'in') bucket.in += tx.cents;
    if (tx.type === 'out') bucket.out += tx.cents;
    if (!isPaid(tx)) bucket.pend++;
    bucket.items.push(tx);
    byDay.set(tx.date, bucket);
  });
  const cardDueByDay = new Map();
  S.finance.accounts.filter(isCredit).forEach((card) => {
    const info = cardInfo(card);
    if (info.due && info.due.startsWith(`${ym}-`) && info.used > 0) {
      const list = cardDueByDay.get(info.due) || [];
      list.push({ name: accountDisplayName(card), cents: info.total || info.used, id: card.id });
      cardDueByDay.set(info.due, list);
    }
  });
  const selectedDay =
    ui.finCalDay && ui.finCalDay.startsWith(`${ym}-`)
      ? ui.finCalDay
      : today().startsWith(`${ym}-`)
        ? today()
        : `${ym}-01`;
  const cells = [];
  for (let i = 0; i < leading; i++) cells.push(h`<span class="fin-cal-empty" aria-hidden="true"></span>`);
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${ym}-${pad(d)}`;
    const info = byDay.get(iso);
    const dues = cardDueByDay.get(iso) || [];
    const isSelected = iso === selectedDay;
    const isTodayDay = iso === today();
    cells.push(
      h`<button type="button" class="fin-cal-cell${isSelected ? ' is-selected' : ''}${isTodayDay ? ' is-today' : ''}${info || dues.length ? ' has-items' : ''}"
        data-action="fin-cal-day" data-day="${iso}" aria-pressed="${String(isSelected)}"
        aria-label="${longDate(iso)}${info ? `, ${info.items.length} lançamentos` : ''}${dues.length ? `, vencimento de fatura` : ''}">
        <span class="fin-cal-num">${d}</span>
        <span class="fin-cal-dots" aria-hidden="true">${info?.in ? h`<i class="is-in"></i>` : ''}${info?.out ? h`<i class="is-out"></i>` : ''}${info?.pend || dues.length ? h`<i class="is-due"></i>` : ''}</span>
      </button>`,
    );
  }
  const dayBucket = byDay.get(selectedDay);
  const dayDues = cardDueByDay.get(selectedDay) || [];
  return h`<div class="finance-calendar">
    <div class="fin-cal-card">
      <div class="fin-cal-head" aria-hidden="true">${weekHeaders.map((label) => h`<span>${label}</span>`)}</div>
      <div class="fin-cal-grid" role="grid" aria-label="Calendário financeiro de ${ymLabel(ym)}">${cells}</div>
      <div class="fin-cal-legend" aria-hidden="true"><span><i class="is-in"></i>Receita</span><span><i class="is-out"></i>Despesa</span><span><i class="is-due"></i>Pendente / fatura</span></div>
    </div>
    <div class="fin-cal-day-panel">
      <div class="head"><div><h3>${selectedDay === today() ? 'Hoje' : cap(longDate(selectedDay))}</h3><p class="small muted">${
        dayBucket
          ? `${dayBucket.items.length} ${plural(dayBucket.items.length, 'lançamento', 'lançamentos')}`
          : 'Nenhum lançamento neste dia.'
      }</p></div><button type="button" class="btn sm" data-action="tx-new-on-date" data-date="${selectedDay}">${icon('plus', 15)}Novo neste dia</button></div>
      ${
        dayDues.length
          ? h`<div class="fin-cal-dues">${dayDues.map(
              (
                due,
              ) => h`<div class="notice fin-cal-due-row">${icon('card', 16)}<span class="grow">Vencimento da fatura <b>${due.name}</b> · ${money(due.cents)}</span><button
                type="button" class="btn sm" data-action="fin-go" data-t="contas" data-sub="cartoes">Ver cartão</button></div>`,
            )}</div>`
          : ''
      }
      ${dayBucket?.items?.length ? h`<ul class="list">${dayBucket.items.map(finRow)}</ul>` : ''}
    </div>
  </div>`;
}
export function finLanc() {
  return h`${monthNav()}${finQuickEntry()}<div id="fin-view-panel">${finLancList()}</div>`;
}
function finLancList() {
  const st = monthStats(ui.finMonth);
  const balance = st.inAll - st.outAll;
  const activeFilters = (ui.finQ ? 1 : 0) + (ui.finAcc ? 1 : 0) + (ui.finCat ? 1 : 0) + (ui.finTag ? 1 : 0);
  const filtersOpen = Boolean(ui.finFiltersOpen);
  const viewMode = ui.finViewMode === 'calendario' ? 'calendario' : 'lista';
  const allTags = [...new Set(S.finance.tx.flatMap((tx) => extractFinanceTags(tx.desc)))].slice(0, 12);
  const selectedAccount = ui.finAcc ? accById(ui.finAcc) : null;
  const monthEnd = `${ui.finMonth}-${pad(new Date(Number(ui.finMonth.slice(0, 4)), Number(ui.finMonth.slice(5)), 0).getDate())}`;
  const selectedProjected =
    selectedAccount && !isCredit(selectedAccount) ? accountBalanceOn(selectedAccount, S.finance.tx, monthEnd) : null;
  return h`<section class="card finance-transactions-card">
      <div class="fin-lanc-header">
        <div class="scroll-x" role="group" aria-label="Filtrar lançamentos">${FIN_FILTERS.map(
          ([k, l]) => h`<button class="chip"
        aria-pressed="${ui.finFilter === k}" data-action="fin-filter" data-f="${k}">${l}</button>`,
        )}</div>
        <div class="fin-lanc-right">
          <div class="seg sm fin-view-toggle" role="group" aria-label="Modo de exibição">
            <button type="button" aria-pressed="${String(viewMode === 'lista')}" data-action="fin-view-mode" data-mode="lista">${icon('list', 14)}Lista</button>
            <button type="button" aria-pressed="${String(viewMode === 'calendario')}" data-action="fin-view-mode" data-mode="calendario">${icon('calendar', 14)}Calendário</button>
          </div>
          ${finTools()}
        </div>
      </div>
      ${
        allTags.length
          ? h`<div class="fin-tag-filter-row" role="group" aria-label="Filtrar por etiqueta">${allTags.map(
              (tag) => h`<button type="button" class="chip finance-tag-chip" data-action="fin-tag" data-tag="${tag}"
                aria-pressed="${String(ui.finTag === tag)}">#${tag}</button>`,
            )}</div>`
          : ''
      }
      <div class="row fin-filter-bar"><button type="button" class="btn sm fin-filter-toggle"
        data-action="fin-filters-toggle" aria-expanded="${String(filtersOpen)}"
        aria-controls="fin-filter-panel">${icon('sliders', 16)}Filtros${
          activeFilters
            ? h`<span class="fin-filter-count"
        aria-label="${activeFilters} ${plural(activeFilters, 'filtro ativo', 'filtros ativos')}">${activeFilters}</span>`
            : ''
        }</button></div>
      <div class="row fin-filter-row" id="fin-filter-panel" ${filtersOpen ? '' : raw('data-collapsed')}><label
        class="search"><span class="sr">Buscar lançamentos</span>${icon('search', 18)}<input type="search" id="fq"
        data-keep value="${ui.finQ}" placeholder="Descrição, categoria, conta ou #tag" data-input="fin-search"></label>
        <label><span class="sr">Filtrar por categoria</span><select data-change="fin-cat"><option
          value="">Categorias</option>${[...new Set([...catNames('out'), ...catNames('in')])].map(
            (c) => h`<option
          class="expense-name"
          value="${c}" ${ui.finCat === c ? raw('selected') : ''}>${expenseTitle(c)}</option>`,
          )}</select></label>
        <label><span class="sr">Filtrar por conta</span><select data-change="fin-acc"><option
          value="">Todas as contas</option>${S.finance.accounts.map(
            (a) => h`<option class="user-value"
          value="${a.id}" ${ui.finAcc === a.id ? raw('selected') : ''}>${accountOptionLabel(a)}</option>`,
          )}</select></label></div>
      <div class="fin-summary" role="group" aria-label="Resumo do mês">
        <div class="fin-sum-item"><span class="fin-sum-label">Receitas</span><b
          class="fin-sum-value fin-income">${money(st.inAll)}</b></div>
        <div class="fin-sum-item"><span class="fin-sum-label">Despesas</span><b
          class="fin-sum-value fin-expense">${money(st.outAll)}</b></div>
        <div class="fin-sum-item fin-sum-balance"><span class="fin-sum-label">${selectedProjected !== null ? `Previsto (${accountDisplayName(selectedAccount)})` : 'Resultado do mês'}</span><b
          class="fin-sum-value ${(selectedProjected !== null ? selectedProjected : balance) < 0 ? 'fin-expense' : (selectedProjected !== null ? selectedProjected : balance) > 0 ? 'fin-income' : ''}">${(selectedProjected !== null ? selectedProjected : balance) < 0 ? '−' : ''}${money(Math.abs(selectedProjected !== null ? selectedProjected : balance))}</b></div>
      </div>
      <div id="tx-results" aria-live="polite" tabindex="-1">${viewMode === 'calendario' ? finCalendarHtml() : txListHtml()}</div></section>`;
}
