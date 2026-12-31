// Mês diz quanto sobra e o que falta resolver. Gastos diz para onde o dinheiro foi. As duas mostram o mesmo mês.
import { categoryColor, categoryIcon } from '../../features/finance/colors.js';
import { plural } from '../../features/day/labels.js';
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
import { markedRow } from './entries.js';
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

/** O mês e o dinheiro escolhidos, que valem nas duas páginas. @type {WeakMap<object, any>} */
const choices = new WeakMap();

function choiceOf(app) {
  if (!choices.has(app)) {
    const { current } = monthLimits(app.account.finance, app.account.settings.prefs, app.today);
    choices.set(app, { month: current, followed: current, scope: 'all' });
  }
  return choices.get(app);
}

/** @param {import('../app.js').App} app @param {'mes' | 'gastos'} page */
function financePage(app, page) {
  const chosen = choiceOf(app);

  function followToday({ current }) {
    if (chosen.month === chosen.followed) chosen.month = current;
    chosen.followed = current;
  }

  function summary({ isCurrent, isAhead, inCents, outCents, leftCents, balance, range, categories: spent }) {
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
      // A parte que sai se divide nas categorias. O claro é o que sobra.
      spent.length
        ? [
            ...spent.map(({ name, cents }) => ({ value: cents, tone: categoryColor(app.account, name) })),
            ...(leftCents > 0 ? [{ value: leftCents, tone: null }] : []),
          ]
        : [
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

  function waiting({ toPay, toReceive }) {
    const items = [...toPay, ...toReceive].sort((a, b) => (a.day < b.day ? -1 : Number(a.day > b.day)));
    return block(
      'Falta resolver',
      items.length
        ? h`<ol class="path is-list has-marks">${items.map((item) =>
            item.day > app.today
              ? comingRow(item, item.day, shortDate(item.day), { edit: true })
              : itemRow(item, app.today, '', { edit: true }),
          )}</ol><button class="btn btn-light btn-block" type="button" data-action="month-entries">Ver mais</button>`
        : h`<p class="block-empty">Nada para pagar nem receber.</p>`,
      items.length > 0 && plural(items.length, 'coisa', 'coisas'),
    );
  }

  const latest = (view) =>
    view.latest.length > 0 &&
    h`<div class="latest">${block(
      'Últimos lançamentos',
      list([
        ...view.latest.slice(0, LATEST).map((entry) => markedRow(app.account, entry, app.today)),
        listRow({ title: 'Ver todos', data: { action: 'all-entries' } }),
      ]),
    )}</div>`;

  function categories({ categories: list_, outCents, isCurrent, isAhead }) {
    const title = isCurrent || isAhead ? 'Para onde vai' : 'Para onde foi';
    if (!list_.length) return block(title, h`<p class="block-empty">Nenhum gasto neste mês.</p>`);
    return h`<div class="month-summary"><p class="amount-label">${isCurrent || isAhead ? 'Sai no mês' : 'Saiu'}</p>${amount(outCents)}</div>${block(
      title,
      list_.map(({ name, cents, limitCents }) =>
        categoryRow({
          title: name.replace(' > ', ', '),
          icon: categoryIcon(app.account, name),
          note: limitNote(cents, limitCents),
          cents,
          percent: percent(cents, outCents),
          tone: categoryColor(app.account, name),
          data: { action: 'category', name },
        }),
      ),
    )}`;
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
          selected: other === chosen.month,
          data: { action: 'month', month: other },
        })),
      )}<p class="form-text">Em média, saem ${num(averageCents)} por mês.</p>`,
    );

  return {
    dock: () => ({}),
    draw() {
      const { account, today } = app;
      const { finance, settings } = account;
      const { prefs } = settings;
      if (!finance.accounts.length)
        return h`${financeHeader(page, { finance, prefs })}${emptyState({
          icon: 'pie-chart',
          title: 'Comece pela sua conta',
          text: 'Diga onde fica o seu dinheiro e quanto tem. Depois é só lançar.',
          actions: h`<button class="btn btn-primary" type="button" data-action="new-account">Nova conta</button>`,
        })}`;
      const limits = monthLimits(finance, prefs, today);
      followToday(limits);
      if (!hasBusiness(finance)) chosen.scope = 'all';
      const { month, scope } = chosen;
      const view = monthOverview(account, month, { today, scope });
      const nav = periodNav({
        title: monthTitle(month, today),
        previous: month > limits.first && { action: 'month', month: shiftMonth(month, -1) },
        next: month < limits.last && { action: 'month', month: shiftMonth(month, 1) },
        back: { title: 'Este mês', data: { action: 'month', month: limits.current }, isHere: month === limits.current },
      });
      const isEmpty = !view.inCents && !view.outCents && !view.toPay.length && !view.toReceive.length;
      const content = () =>
        page === 'mes'
          ? h`${summary(view)}<div>${waiting(view)}${latest(view)}</div>`
          : h`<div>${categories(view)}</div><div>${lastMonths(view)}</div>`;
      return h`${financeHeader(page, { finance, detail: nav, prefs })}${hasBusiness(finance) && scopeChips(scope)}${
        isEmpty
          ? emptyState({
              icon: 'pie-chart',
              title: `Nada lançado em ${monthTitle(month, today).toLocaleLowerCase('pt-BR')}`,
              text: 'Lance o que entrou e o que saiu, ou traga o extrato do banco.',
              actions: h`<a class="btn btn-light" href="${hrefOf('extrato')}" data-link>Trazer extrato</a>`,
            })
          : h`<div class="answer-columns">${content()}</div>`
      }`;
    },
    actions: {
      'new-account': () => app.money.account({}),
      month({ month: next }) {
        chosen.month = next;
        app.draw();
      },
      scope({ scope: next }) {
        chosen.scope = next;
        app.draw();
      },
      category: ({ name }) => openCategorySheet(app, name, chosen.month, chosen.scope),
      'all-entries': () => app.openScreen('lancamentos', { scope: chosen.scope }),
      'month-entries': () => app.openScreen('lancamentos', { scope: chosen.scope, month: chosen.month }),
      'edit-entry': ({ key }) => app.money.launch({ id: key.slice(key.indexOf(':') + 1) }),
      'hide-values'() {
        app.change(({ settings: { prefs } }) => {
          prefs.financeValuesHidden = prefs.financeValuesHidden !== true;
        });
        app.draw();
      },
    },
  };
}

/** @param {import('../app.js').App} app */
export const monthScreen = (app) => financePage(app, 'mes');
/** @param {import('../app.js').App} app */
export const spendingScreen = (app) => financePage(app, 'gastos');
