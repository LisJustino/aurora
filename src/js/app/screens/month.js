import { categoryColor } from '../../features/finance/colors.js';
import { hasBusiness, monthLimits, monthOverview, monthTitle, SCOPE_NAMES } from '../../features/finance/month.js';
import { chip, iconButton, periodNav } from '../../ui/controls.js';
import { amount, categoryRow, columnChart, shareBar } from '../../ui/figures.js';
import { block, emptyState, list, listRow } from '../../ui/lists.js';
import { brl } from '../../utils/currency.js';
import { shiftMonth, shortDate } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { comingRow, itemRow } from '../path.js';
import { limitNote, openCategorySheet } from '../sheets/category.js';
import { hrefOf } from '../navigation.js';
import { entryRow } from './entries.js';
import { financeHeader } from './finance-header.js';

const LATEST = 4;

const num = (cents, sign = '') => h`<span class="num">${sign}${brl(cents)}</span>`;
const balanceRow = (label, cents, note) =>
  h`<div><dt>${label}${note && h`<small>${note}</small>`}</dt><dd class="${cents < 0 && 'bad'}">${num(cents)}</dd></div>`;
const percent = (part, total) => (total ? Math.round((part / total) * 100) : 0);

/** @param {import('../../features/finance/month.js').Scope} scope o que está escolhido */
const scopeChips = (scope) =>
  h`<div class="chips scope" role="group" aria-label="De quem é o dinheiro">${Object.entries(SCOPE_NAMES).map(
    ([id, title]) => chip({ title, selected: scope === id, data: { action: 'scope', scope: id } }),
  )}</div>`;

/** @param {import('../app.js').App} app */
export function monthScreen(app) {
  let month = monthLimits(app.account.finance, app.account.settings.prefs, app.today).current;
  let followed = month;
  let scope = 'all';

  function followToday({ current }) {
    if (month === followed) month = current;
    followed = current;
  }

  function summary({ isCurrent, isAhead, inCents, outCents, leftCents, balance, range }) {
    const isHidden = app.account.settings.prefs.financeValuesHidden === true;
    const used = Math.min(100, percent(outCents, inCents) || (outCents ? 100 : 0));
    const label = isCurrent ? 'Sobra este mês' : isAhead ? 'Deve sobrar' : 'Sobrou';
    // No mês que não acabou, os totais contam o que ainda vai sair e entrar.
    const isOpen = isCurrent || isAhead;
    const [out, income] = isOpen ? ['Sai no mês', 'Entra no mês'] : ['Saiu', 'Entrou'];
    return h`<div class="month-summary"><p class="amount-label">${label}${iconButton({
      title: isHidden ? 'Mostrar valores' : 'Esconder valores',
      icon: isHidden ? 'eye-slash' : 'eye',
      quiet: true,
      data: { action: 'hide-values' },
    })}</p>${amount(leftCents)}${shareBar(
      inCents
        ? `${isOpen ? 'Sai' : 'Saiu'} ${percent(outCents, inCents)}% do que ${isOpen ? 'entra' : 'entrou'}`
        : 'Nenhuma entrada',
      [
        { value: used, tone: 1 },
        { value: 100 - used, tone: null },
      ],
    )}<div class="figure-pair"><div><small>${out}</small><b>− ${num(outCents)}</b></div>
      <div><small>${income}</small><b class="good">+ ${num(inCents)}</b></div></div>${
        balance &&
        h`<dl class="balances">${balanceRow(
          'Nas contas hoje',
          balance.today,
          balance.saved > 0 && h`inclui ${num(balance.saved)} guardados`,
        )}${balanceRow(`Previsto para ${shortDate(range.to)}`, balance.atEnd)}</dl>`
      }</div>`;
  }

  const waiting = (title, items, cents) =>
    items.length > 0 &&
    block(
      title,
      h`<ol class="path">${items.map((item) =>
        item.day > app.today ? comingRow(item, item.day, shortDate(item.day)) : itemRow(item, app.today),
      )}</ol>`,
      num(cents),
    );

  function categories({ categories: list_, outCents, isCurrent, isAhead }) {
    if (!list_.length) return '';
    const label = list_.map(({ name, cents }) => `${name} ${percent(cents, outCents)}%`).join(', ');
    return block(
      isCurrent || isAhead ? 'Para onde vai' : 'Para onde foi',
      h`${shareBar(
        label,
        list_.map(({ name, cents }) => ({ value: cents, tone: categoryColor(app.account, name) })),
      )}<div>${list_.map(({ name, cents, limitCents }) =>
        categoryRow({
          title: name.replace(' > ', ', '),
          note: limitNote(cents, limitCents),
          cents,
          tone: categoryColor(app.account, name),
          data: { action: 'category', name },
        }),
      )}</div>`,
    );
  }

  const lastMonths = ({ history, averageCents }) =>
    history.length > 0 &&
    block(
      'Últimos meses',
      h`${columnChart(
        history.map(({ month: other, name, cents }) => ({
          name,
          label: `${name}, saiu ${brl(cents)}`,
          value: cents,
          selected: other === month,
          data: { action: 'month', month: other },
        })),
      )}<p class="form-text">Em média, saem ${num(averageCents)} por mês.</p>`,
    );

  return {
    dock: () => ({}),
    draw() {
      const { account, today } = app;
      const { finance, settings } = account;
      const limits = monthLimits(finance, settings.prefs, today);
      followToday(limits);
      if (!hasBusiness(finance)) scope = 'all';
      const view = monthOverview(account, month, { today, scope });
      const nav = periodNav({
        title: monthTitle(month, today),
        previous: month > limits.first && { action: 'month', month: shiftMonth(month, -1) },
        next: month < limits.last && { action: 'month', month: shiftMonth(month, 1) },
        back: { title: 'Este mês', data: { action: 'month', month: limits.current }, isHere: month === limits.current },
      });
      const isEmpty = !view.inCents && !view.outCents && !view.toPay.length && !view.toReceive.length;
      if (!finance.accounts.length)
        return h`${financeHeader('mes', { finance, prefs: app.account.settings.prefs })}${emptyState({
          icon: 'pie-chart',
          title: 'Comece pela sua conta',
          text: 'Diga onde fica o seu dinheiro e quanto tem. Depois é só lançar.',
          actions: h`<button class="btn btn-primary" type="button" data-action="new-account">Nova conta</button>`,
        })}`;
      return h`${financeHeader('mes', { finance, detail: nav, prefs: app.account.settings.prefs })}${hasBusiness(finance) && scopeChips(scope)}${
        isEmpty
          ? emptyState({
              icon: 'pie-chart',
              title: `Nada lançado em ${monthTitle(month, today).toLocaleLowerCase('pt-BR')}`,
              text: 'Use os botões aqui embaixo ou traga o extrato do banco.',
              actions: h`<a class="btn btn-light" href="${hrefOf('extrato')}" data-link>Trazer extrato</a>`,
            })
          : h`<div class="three-columns">${summary(view)}<div>
              ${waiting('Falta pagar', view.toPay, view.toPayCents)}
              ${waiting('Falta receber', view.toReceive, view.toReceiveCents)}
              ${
                view.latest.length > 0 &&
                block(
                  'Últimos lançamentos',
                  list([
                    ...view.latest.slice(0, LATEST).map((entry) => entryRow(finance, entry, today)),
                    listRow({ title: 'Ver todos', data: { action: 'all-entries' } }),
                  ]),
                )
              }</div>
            <div>${categories(view)}${lastMonths(view)}</div></div>`
      }`;
    },
    actions: {
      'new-account': () => app.money.account({}),
      month({ month: next }) {
        month = next;
        app.draw();
      },
      scope({ scope: next }) {
        scope = next;
        app.draw();
      },
      category: ({ name }) => openCategorySheet(app, name, month, scope),
      'all-entries': () => app.openScreen('lancamentos', { scope }),
      'hide-values'() {
        app.change(({ settings: { prefs } }) => {
          prefs.financeValuesHidden = prefs.financeValuesHidden !== true;
        });
        app.draw();
      },
    },
  };
}
