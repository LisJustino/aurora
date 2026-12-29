// O ano da empresa: faturamento e teto, DAS e declaração.
import { meiOverview } from '../../features/finance/mei.js';
import { periodNav, switchRow } from '../../ui/controls.js';
import { amount, shareBar } from '../../ui/figures.js';
import { duo } from '../../ui/icons.js';
import { block, emptyState, list, listRow } from '../../ui/lists.js';
import { markSun } from '../../ui/sun.js';
import { brl } from '../../utils/currency.js';
import { MESES, MESES_L } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { hrefOf } from '../navigation.js';
import { withQuery } from './accounts.js';
import { financeHeader } from './finance-header.js';

const num = (cents) => h`<span class="num">${brl(cents)}</span>`;

/** @param {import('../app.js').App} app */
export function meiScreen(app) {
  let year = Number(app.today.slice(0, 4));

  const cap = ({ capCents, roomCents, percent, overCap, overTolerance }) =>
    h`${shareBar(`Você usou ${percent}% do teto`, [
      { value: Math.min(100, percent), tone: 1 },
      { value: Math.max(0, 100 - percent), tone: null },
    ])}<div class="figure-pair"><div><small>Teto de ${year}</small><b>${num(capCents)}</b></div>
      <div><small>Ainda cabem</small><b>${num(roomCents)}</b></div></div>
      <p class="${overCap ? 'bad' : 'muted'}">${
        overTolerance
          ? 'Passou mais de 20% do teto. Nesse caso o MEI deixa de valer desde janeiro. Fale com um contador.'
          : overCap
            ? 'Passou do teto. Até 20% acima, você paga a diferença e vira microempresa no ano seguinte.'
            : `Você usou ${percent}%. No ano em que o CNPJ abriu, o teto é proporcional aos meses.`
      }</p>`;

  const das = ({ dasMonths }) =>
    block(
      'DAS',
      h`<ul class="month-suns is-checkable">${dasMonths.map(
        ({ month, paid }) =>
          h`<li><button type="button" role="checkbox" class="${!paid && 'is-pending'}" aria-checked="${String(paid)}"
            aria-label="DAS de ${MESES_L[Number(month.slice(5)) - 1]}" data-action="das" data-month="${month}">${markSun(
              paid ? 1 : 0,
            )}<small>${MESES[Number(month.slice(5)) - 1]}</small></button></li>`,
      )}</ul><p class="form-text">Vence todo dia 20. Toque nos meses que você já pagou.</p>`,
      `${dasMonths.filter(({ paid }) => paid).length} de 12 pagos`,
    );

  return {
    dock: () => ({}),
    draw() {
      const { finance } = app.account;
      const current = Number(app.today.slice(0, 4));
      const nav = periodNav({
        title: String(year),
        previous: { action: 'year', year: year - 1 },
        next: year < current && { action: 'year', year: year + 1 },
        back: { title: 'Este ano', data: { action: 'year', year: current }, isHere: year === current },
      });
      const view = meiOverview(app.account, year, app.today);
      if (!view)
        return h`${financeHeader('mei', { finance, prefs: app.account.settings.prefs })}${emptyState({
          icon: 'briefcase',
          title: 'Qual é a conta da empresa?',
          text: 'É a que recebe pelos seus serviços. O aurora acompanha o teto, o DAS e a declaração.',
          actions: h`<button class="btn btn-primary" type="button" data-action="new-business">${finance.accounts.some(({ pj }) => pj === true) ? 'Usar a da empresa' : 'Criar a conta'}</button>`,
        })}`;
      const { shows } = view;
      return h`${financeHeader('mei', { finance, detail: nav, prefs: app.account.settings.prefs })}<div class="answer-columns"><div><div class="month-summary">
          <p class="amount-label">Faturado no ano</p>${amount(view.revenueCents)}${shows('revenue') && cap(view)}</div>
        ${shows('das') && das(view)}</div>
        <div>${block(
          'Empresa',
          list([
            ...view.accounts.map(({ account, cents }) =>
              listRow({
                lead: duo('briefcase'),
                title: account.name,
                trail: num(cents),
                href: withQuery(hrefOf('lancamentos'), 'conta', account.id),
              }),
            ),
            shows('draws') &&
              listRow({ lead: duo('person'), title: 'Você tirou para você', trail: num(view.withdrawalsCents) }),
            shows('expenses') &&
              listRow({
                lead: duo('file-earmark-text'),
                title: 'Despesas da empresa',
                trail: num(view.businessExpensesCents),
              }),
          ]),
        )}${
          shows('dasn') &&
          block(
            'Declaração anual',
            h`<p class="block-empty">A de ${year} vai até 31 de maio de ${year + 1}, no site do governo.</p>`,
          )
        }${block(
          'O que acompanhar',
          view.controls.map(([key, title, icon]) =>
            switchRow({ title, icon, checked: shows(key), data: { action: 'control', key } }),
          ),
        )}</div></div>`;
    },
    actions: {
      year({ year: next }) {
        year = Number(next);
        app.draw();
      },
      das: ({ month }) => app.money.das(month),
      control: ({ key }) => app.money.meiControl(key),
      'new-business'() {
        const business = app.account.finance.accounts.find(({ pj }) => pj === true);
        app.money.account({ id: business?.id, isMei: true });
      },
    },
  };
}
