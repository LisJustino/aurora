// O que as folhas de Finanças que têm botão de salvar dividem: campos, contas para escolher e o rascunho.
import { dateLabel } from '../../features/day/labels.js';
import { bankOf, cardBankOf, unsaidBank } from '../../features/finance/banks.js';
import { categoryColor, categoryIcon } from '../../features/finance/colors.js';
import { bankLogo } from '../../ui/bank-logo.js';
import { chipRow, selectRow } from '../../ui/controls.js';
import { duo } from '../../ui/icons.js';
import { field, textInput } from '../../ui/fields.js';
import { formatMoneyInput, parseMoney } from '../../utils/currency.js';
import { h } from '../../utils/dom.js';

export const moneyText = (cents) => (cents ? formatMoneyInput(cents) : '');

export const amountInput = (name, label, cents, isSmall = true) =>
  h`<label class="amount-field ${isSmall && 'is-small'}"><span>R$</span><input name="${name}" inputmode="numeric"
    autocomplete="off" enterkeyhint="done" aria-label="${label}" placeholder="0,00" value="${moneyText(cents)}"></label>`;

export const sheetLabel = (text) => h`<h3 class="sheet-label">${text}</h3>`;

/** Uma folha que só conta algo termina com um botão, e não no meio da tela. */
export const understood = h`<div class="actions"><button class="btn btn-primary btn-lg btn-block" type="button" data-action="close-sheet">Entendi</button></div>`;

export const labeledAmount = (name, label, cents) => h`${sheetLabel(label)}${amountInput(name, label, cents)}`;

export const textField = (name, label, value, options = {}) =>
  field(`sheet-${name}`, label, textInput(`sheet-${name}`, { name, value, autocomplete: 'off', ...options }));

export const accountSelect = (label, accounts, selected, name) =>
  selectRow({
    label,
    selected,
    options: accounts.map((account) => [account.id, account.name]),
    pick: 'set',
    data: { name },
  });

/** O desenho da categoria, na cor dela, ao lado da lista de escolher. */
export const categoryMark = (account, name) =>
  h`<span class="select-mark" style="--duo:${categoryColor(account, name)}">${duo(categoryIcon(account, name))}</span>`;

export const OTHER_DAY = 'outro';

const ACCOUNT_ICONS = { credit: 'credit-card', savings: 'piggy-bank', investment: 'piggy-bank' };

/** As contas à vista, cada uma com o logo do banco. */
export const accountChips = (label, finance, accounts, selected, name) =>
  chipRow({
    label,
    selected,
    pick: 'set',
    data: { name },
    options: accounts.map((account) => {
      const bank = account.type === 'credit' ? cardBankOf(finance, account) : bankOf(account);
      return {
        value: account.id,
        title: account.name,
        icon: account.pj ? 'briefcase' : ACCOUNT_ICONS[account.type] || 'bank2',
        logo: bankLogo(bank, unsaidBank(account, bank)),
      };
    }),
  });

/**
 * Dias prontos numa lista, e o campo de data quando é outro.
 * @param {{ label?: string, days: { day: string, title: string }[], date: string, isOther: boolean, action: string,
 *   data?: Record<string, string>, fallback: string, hideLabel?: boolean }} options
 */
export function daySelect({ label = 'Quando', days, date, isOther, action, data, fallback, hideLabel }) {
  const other = isOther || (Boolean(date) && !days.some(({ day }) => day === date));
  return h`${selectRow({
    label,
    hideLabel,
    selected: other ? OTHER_DAY : date,
    options: [...days.map(({ day, title }) => [day, title]), [OTHER_DAY, 'Outro dia']],
    pick: action,
    data: data || { key: 'day' },
  })}${
    other &&
    h`<input class="form-control" type="date" name="${data?.name || 'day'}" value="${date || fallback}" aria-label="${
      date ? dateLabel(date) : 'Outro dia'
    }">`
  }`;
}

/** Rodapé fixo da folha, com o erro em cima do botão. */
export const sheetFoot = (problem, button) =>
  h`<div class="sheet-foot"><p class="field-error" role="alert">${problem}</p>
    <button class="btn btn-primary btn-lg btn-block" type="button" data-action="save">${button}</button></div>`;

/**
 * Campos de dinheiro, texto e número de um rascunho. O que é digitado fica guardado sem redesenhar a folha.
 * @param {any} draft
 * @param {{ money?: string[], text?: string[], number?: string[] }} names
 */
export function draftInputs(draft, { money = [], text = [], number = [] }) {
  const inputs = {};
  for (const name of money)
    inputs[name] = (input) => {
      input.value = /\d/.test(input.value) ? formatMoneyInput(input.value) : '';
      draft[name] = parseMoney(input.value) || 0;
    };
  for (const name of text)
    inputs[name] = ({ value }) => {
      draft[name] = value;
    };
  for (const name of number)
    inputs[name] = (input) => {
      input.value = input.value.replace(/\D/g, '');
      draft[name] = Number(input.value) || 0;
    };
  return inputs;
}
