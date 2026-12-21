import { h } from '../../utils/dom.js';
import { icon } from '../../utils/icons.js';
import { today, ymLabel } from '../../utils/dates.js';
import { financeMonthOf } from './period.js';
import { teachingEmptyState } from '../../utils/empty-state.js';
import { FIRST_ACCOUNT_EMPTY } from './first-account.js';

const cap = (t) =>
  String(t || '')
    .charAt(0)
    .toUpperCase() + String(t || '').slice(1);

export function financePrivacyNotice() {
  return h`<aside class="notice finance-privacy-note" role="note"><span>Sem conexão bancária. <a href="/privacy.html"
    data-legal-document="privacy" target="_blank" rel="noopener noreferrer">Saiba mais</a></span></aside>`;
}

const FIN_MAIN_TABS = [
  ['resumo', 'Resumo'],
  ['extrato', 'Extrato'],
  ['contas', 'Contas'],
  ['metas', 'Metas'],
];

export function renderFinanceView({ S, ui, gate, financePrivacyNotice, finSectionPicker, panels }) {
  const accessNotice = gate('finances', 'Finanças');
  const finMonthLabel = () => {
    const ym = String(ui.finMonth || '');
    const [year, month] = ym.split('-');
    return month ? `${cap(ymLabel(ym).replace(/ de \d{4}$/, ''))} ${year}` : 'Mês atual';
  };
  // O mês atual pode começar no dia do salário, por isso vem das preferências.
  const isCurrentMonth = ui.finMonth === financeMonthOf(today(), S.settings?.prefs?.financeMonthStartDay);
  const head = h`<header class="screen-head fin-head">
    <h1>Finanças</h1>
    ${
      isCurrentMonth
        ? ''
        : h`<button type="button" class="fin-month-back" data-action="fin-month" data-n="0"
          aria-label="Voltar ao mês atual">${icon('calendarCheck', 15)}<span>Mês atual</span></button>`
    }
    <div class="fin-month-nav" role="group" aria-label="Mês">
      <button type="button" data-action="fin-month" data-n="-1" aria-label="Mês anterior">${icon('chevLeft', 16)}</button>
      <span aria-live="polite">${finMonthLabel()}</span>
      <button type="button" data-action="fin-month" data-n="1" aria-label="Próximo mês">${icon('chevRight', 16)}</button>
    </div>
  </header>`;
  if (accessNotice) {
    return h`${head}${financePrivacyNotice()}${accessNotice}`;
  }
  // Normaliza os nomes antigos de aba que ainda possam chegar aqui.
  const rawTab = ui.finTab || 'resumo';
  const tab =
    rawTab === 'metas'
      ? 'resumo'
      : rawTab === 'lancamentos'
        ? 'extrato'
        : rawTab === 'extrato'
          ? 'extrato'
          : rawTab === 'contas'
            ? 'contas'
            : rawTab === 'gastos' || rawTab === 'planejamento'
              ? 'gastos'
              : 'resumo';
  const panel = panels[tab] || panels.resumo;
  const noAccounts = !S.finance.accounts.length;
  const emptyAccounts = h`<section class="surface-open">${teachingEmptyState(FIRST_ACCOUNT_EMPTY)}</section>`;
  return h`${head}
    <div class="fin-segs">${finSectionPicker()}</div>
    <div id="fin-panel">${noAccounts ? emptyAccounts : panel()}</div>`;
}

export { FIN_MAIN_TABS };
