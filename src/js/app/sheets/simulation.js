// Contas de juros na hora. Nada fica guardado.
import {
  anticipationValue,
  cashOrInstallments,
  formatPercent,
  invoicePlanCost,
  parsePercent,
  revolvingCost,
} from '../../features/finance/simulations.js';
import { field, textInput } from '../../ui/fields.js';
import { brl } from '../../utils/currency.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';
import { draftInputs, moneyText } from './form.js';

const monthly = (rate) => `${formatPercent(rate)} ao mês`;

function invoiceAnswer({ invoiceCents, downCents, count, installmentCents, payNowCents, rate }) {
  if (!invoiceCents) return { hint: 'Comece pelo valor da fatura.' };
  const plan = invoicePlanCost({ invoiceCents, downCents, installmentCents, count });
  if (!plan) return { hint: 'Preencha as parcelas como o banco mostra na oferta.' };
  const monthlyRate = parsePercent(rate);
  const revolving = payNowCents ? revolvingCost({ invoiceCents, paidCents: payNowCents, monthlyRate }) : null;
  const isCheaper = revolving?.leftCents && plan.monthlyRate <= monthlyRate;
  return {
    answer: !plan.interestCents
      ? 'Essa oferta não cobra juros.'
      : revolving?.leftCents
        ? isCheaper
          ? 'Parcelar sai mais barato que o rotativo.'
          : 'O rotativo cobra menos, mas só dura um mês.'
        : `Parcelar custa ${brl(plan.interestCents)} a mais.`,
    lines: [
      ['Você paga no total', brl(plan.totalCents)],
      ['Só de juros', brl(plan.interestCents)],
      ['Custo por mês', formatPercent(plan.monthlyRate)],
      ['Custo por ano', formatPercent(plan.yearlyRate, 1)],
      ...(revolving
        ? [
            ['No rotativo, fica para depois', brl(revolving.leftCents)],
            ['Vira na próxima fatura', brl(Math.min(revolving.nextCents, revolving.capCents))],
          ]
        : []),
    ],
    note: 'O custo por mês, que o banco chama de CET, já conta juros, IOF e tarifas das parcelas. Por lei, os juros do rotativo não passam do valor da dívida.',
  };
}

function advanceAnswer({ installmentCents, count, payNowCents, rate }) {
  const savingsRate = parsePercent(rate);
  const value = anticipationValue({ installmentCents, count, payNowCents, savingsRate });
  if (!value) return { hint: 'Comece pelo valor da parcela e quantas faltam.' };
  return {
    answer:
      value.worth === 'no-discount'
        ? 'Sem desconto, antecipar não economiza.'
        : savingsRate === null
          ? `O desconto vale como render ${monthly(value.earnedRate)}.`
          : value.worth === 'yes'
            ? 'Vale a pena antecipar.'
            : 'Não compensa. Seu dinheiro rende mais.',
    lines: [
      ['Faltam pagar', brl(value.totalCents)],
      ['Para quitar hoje', brl(value.payNowCents)],
      ['Desconto', brl(value.discountCents)],
      ...(value.discountCents ? [['O desconto equivale a', monthly(value.earnedRate)]] : []),
    ],
    note: 'No cartão, antecipar também devolve o limite.',
  };
}

function cashAnswer({ cashCents, installmentCents, count, rate }) {
  const result = cashOrInstallments({ cashCents, installmentCents, count, savingsRate: parsePercent(rate) });
  if (!result) return { hint: 'Comece pelo preço à vista e pelas parcelas.' };
  return {
    answer: {
      cash: `À vista você economiza ${brl(result.advantageCents)}.`,
      installments: `Parcelado compensa: sobram ${brl(result.advantageCents)}.`,
      same: 'Tanto faz. Os dois saem pelo mesmo valor.',
    }[result.best],
    lines: [
      ['Parcelado, no total', brl(result.totalCents)],
      ['A mais que à vista', brl(Math.max(0, result.extraCents))],
      ['Juros escondidos', result.embeddedRate ? monthly(result.embeddedRate) : 'Nenhum'],
    ],
    note: 'Preencha quanto seu dinheiro rende para contar o que ele ganha enquanto você paga.',
  };
}

const COUNT = ['count', 'Parcelas', 'number'];
const EACH = ['installmentCents', 'Valor de cada uma', 'money'];
const YIELD = ['rate', 'Seu dinheiro rende', 'percent'];

export const SIMULATIONS = {
  invoice: {
    title: 'Parcelar a fatura',
    note: 'Quanto custa a oferta do banco',
    icon: 'credit-card',
    fields: [
      ['invoiceCents', 'Valor da fatura', 'money'],
      ['downCents', 'Entrada, se houver', 'money'],
      COUNT,
      EACH,
      ['payNowCents', 'Ou pagar só uma parte', 'money'],
      ['rate', 'Juros do rotativo', 'percent'],
    ],
    solve: invoiceAnswer,
  },
  advance: {
    title: 'Antecipar parcelas',
    note: 'Se o desconto compensa',
    icon: 'calendar-check',
    fields: [EACH, ['count', 'Quantas faltam', 'number'], ['payNowCents', 'Para quitar hoje', 'money'], YIELD],
    solve: advanceAnswer,
  },
  cash: {
    title: 'À vista ou parcelado',
    note: 'Qual sai mais barato',
    icon: 'bag',
    fields: [['cashCents', 'Preço à vista', 'money'], COUNT, EACH, YIELD],
    solve: cashAnswer,
  },
};

const PLACEHOLDER = { money: 'R$ 0,00', number: '0', percent: '% ao mês' };

/** @param {import('../app.js').App} app @param {string} id @param {any} [start] valores que já se sabem */
export function openSimulationSheet(app, id, start = {}) {
  const { title, fields, solve } = SIMULATIONS[id];
  const draft = {
    ...Object.fromEntries(fields.map(([name, , kind]) => [name, kind === 'percent' ? '' : 0])),
    ...start,
  };
  const names = (kind) => fields.filter((entry) => entry[2] === kind).map(([name]) => name);

  function result() {
    const { hint, answer, lines, note } = solve(draft);
    if (hint) return h`<p class="muted">${hint}</p>`;
    return h`<p class="lead" role="status">${answer}</p><dl class="figure-list">${lines.map(
      ([name, value]) => h`<div><dt>${name}</dt><dd class="num">${value}</dd></div>`,
    )}</dl><p class="form-text">${note}</p>`;
  }

  const sheet = app.openSheet({
    draw: () => h`${sheetHead('Simular', 'muted')}<h2 id="sheet-title">${title}</h2>
      <div class="field-pair">${fields.map(([name, label, kind]) =>
        field(
          `sim-${name}`,
          label,
          textInput(`sim-${name}`, {
            name,
            inputmode: kind === 'percent' ? 'decimal' : 'numeric',
            autocomplete: 'off',
            placeholder: PLACEHOLDER[kind],
            value: kind === 'money' ? moneyText(draft[name]) : draft[name] || '',
          }),
        ),
      )}</div>${result()}`,
    inputs: Object.fromEntries(
      Object.entries(
        draftInputs(draft, { money: names('money'), number: names('number'), text: names('percent') }),
      ).map(([name, read]) => [
        name,
        (input) => {
          read(input);
          sheet.redraw();
        },
      ]),
    ),
  });
}
