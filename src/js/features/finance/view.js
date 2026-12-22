import { h } from '../../utils/dom.js';
import { icon } from '../../utils/icons.js';
import { today, ymLabel } from '../../utils/dates.js';
import { financeMonthOf } from './period.js';
import { teachingEmptyState } from '../../utils/empty-state.js';
import { FIRST_ACCOUNT_EMPTY } from './first-account.js';
import { financePage, financePagePath, financePageTitle, financePageUsesMonth, financeParent } from './pages.js';
import { routePathFor } from '../../core/router.js';

const cap = (t) =>
  String(t || '')
    .charAt(0)
    .toUpperCase() + String(t || '').slice(1);

export function financePrivacyNotice() {
  return h`<aside class="notice finance-privacy-note" role="note"><span>Sem conexão bancária. <a href="/privacy.html"
    data-legal-document="privacy" target="_blank" rel="noopener noreferrer">Saiba mais</a></span></aside>`;
}

export function renderFinanceView({ S, ui, gate, financePrivacyNotice, financeTabs, panels }) {
  const page = financePage(ui.finTab);
  const parent = financeParent(page);
  const accessNotice = gate('finances', 'Finanças');
  const finMonthLabel = () => {
    const ym = String(ui.finMonth || '');
    const [year, month] = ym.split('-');
    return month ? `${cap(ymLabel(ym).replace(/ de \d{4}$/, ''))} ${year}` : 'Mês atual';
  };
  // O mês atual pode começar no dia do salário, por isso vem das preferências.
  const isCurrentMonth = ui.finMonth === financeMonthOf(today(), S.settings?.prefs?.financeMonthStartDay);
  const usesMonth = financePageUsesMonth(page, ui.finReportTab);
  const head = h`<header class="screen-head fin-head">
    ${
      parent
        ? h`<a class="area-back" href="${routePathFor(financePagePath(parent[0]))}">${icon('chevLeft', 16)}${parent[1]}</a>`
        : ''
    }<h1>${financePageTitle(page)}</h1>
    ${
      !usesMonth || isCurrentMonth
        ? ''
        : h`<button type="button" class="fin-month-back" data-action="fin-month" data-n="0"
          aria-label="Voltar ao mês atual">${icon('calendarCheck', 15)}<span>Mês atual</span></button>`
    }
    ${
      usesMonth
        ? h`<div class="fin-month-nav" role="group" aria-label="Mês">
      <button type="button" data-action="fin-month" data-n="-1" aria-label="Mês anterior">${icon('chevLeft', 16)}</button>
      <span aria-live="polite">${finMonthLabel()}</span>
      <button type="button" data-action="fin-month" data-n="1" aria-label="Próximo mês">${icon('chevRight', 16)}</button>
    </div>`
        : ''
    }
  </header>`;
  if (accessNotice) {
    return h`${head}${financePrivacyNotice()}${accessNotice}`;
  }
  const tabs = parent ? '' : financeTabs(page);
  if (!S.finance.accounts.length) {
    return h`${head}${tabs}<section class="surface-open">${teachingEmptyState(FIRST_ACCOUNT_EMPTY)}</section>`;
  }
  return h`${head}${tabs}
    <div id="fin-panel" class="area-page">${(panels[page] || panels.resumo)()}</div>`;
}
