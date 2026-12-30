// @ts-check
import { duo, icon } from './icons.js';
import { brl } from '../utils/currency.js';
import { dataset, h } from '../utils/dom.js';
import { sun } from './sun.js';

/** Número é um tom do sol; texto, uma cor escolhida. */
const toneColor = (value) => (typeof value === 'number' ? `var(--sun-${value})` : value);
const tone = (value) => (value === null ? '' : `;--tone:${toneColor(value)}`);

/** O número que responde a pergunta da tela. @param {number} cents */
export function amount(cents) {
  const text = brl(Math.abs(cents)).replace(/\s/g, ' ');
  const [, whole, decimals] = text.match(/^R\$ (.+),(\d{2})$/) || [];
  return h`<p class="amount"><span class="visually-hidden">${cents < 0 && 'menos '}${text}</span>
    <span aria-hidden="true"><small>${cents < 0 && '− '}R$</small>${whole}<small>,${decimals}</small></span></p>`;
}

/**
 * Barra dividida em partes. `tone` é o tom do sol; nulo deixa a parte apagada (o que sobra).
 * @param {string} label
 * @param {{ value: number, tone: number | string | null }[]} parts
 */
export const shareBar = (label, parts) =>
  h`<div class="share-bar" role="img" aria-label="${label}">${parts
    .filter((part) => part.value > 0)
    .map((part) => h`<i style="flex:${part.value}${tone(part.tone)}"></i>`)}</div>`;

const TALLEST = 112;

/**
 * Colunas de vários meses. Tocar em uma mostra aquele mês.
 * @param {{ name: string, label: string, value: number, selected?: boolean, data: Record<string, string | number> }[]} columns
 * @param {string} [hue] a cor do assunto. Sem ela, as colunas ficam nos tons da marca
 */
export function columnChart(columns, hue = '') {
  const highest = Math.max(...columns.map((column) => column.value), 1);
  return h`<div class="column-chart ${hue && 'has-hue'}"${hue && h` style="--hue:${hue}"`}>${columns.map(
    ({ name, label, value, selected = false, data }) =>
      h`<button type="button" aria-pressed="${String(selected)}" aria-label="${label}"${dataset(data)}><i
        style="--height:${Math.round((value / highest) * TALLEST)}px"></i>${name}</button>`,
  )}</div>`;
}

/**
 * Uma categoria: o desenho e a barra na cor dela, o total e quanto ela pesa no mês.
 * @param {{ title: string, icon: string, note?: any, cents: number, percent: number, tone: number | string, data: Record<string, string | number> }} category
 *   `percent` de 0 a 100
 */
export const categoryRow = ({ title, icon: drawing, note, cents, percent, tone: color, data }) =>
  h`<button class="category-row" type="button" style="--hue:${toneColor(color)}"${dataset(data)}><i class="item-mark entry-mark">${duo(drawing)}</i>
    <b>${title}</b><span class="num">${brl(cents)}</span><i class="goal-bar" style="--share:${percent}%"></i>
    <small>${percent < 1 ? 'menos de 1' : percent}% do total${note && h` · ${note}`}</small></button>`;

const CARD_SUN = [0, 1, 2, 3, 4, 5].map((band) => `var(--card-sun-${band})`);

const BANK_SUN = [72, 58, 46, 34, 24, 16].map((share) => `color-mix(in srgb, currentColor ${share}%, transparent)`);

/**
 * @param {{ title?: string, label: string, cents: number, note: string, bank?: { color: string, ink: string }, logo?: any }} card
 *   sem `bank`, o cartão fica no marrom do app. Sem `title`, ele é baixo: o nome já está logo acima
 */
export const bankCard = ({ title, label, cents, note, bank, logo }) =>
  h`<div class="bank-card${!title && ' is-short'}" style="${bank ? `--card:${bank.color};--card-ink:${bank.ink}` : ''}">${sun(
    6,
    6,
    {
      colors: bank ? BANK_SUN : CARD_SUN,
    },
  )}${title && h`<span>${logo}${title}</span>`}
    <div><small>${label}</small><b>${brl(cents)}</b><small>${note}</small></div></div>`;

/**
 * Uma conta no alto da tela dela: o saldo, o mês e o que dá para fazer.
 * @param {{ name: string, logo?: any, balance: number, month: string, inCents: number, outCents: number }} view
 */
export const accountCard = ({ name, logo, balance, month, inCents, outCents }) =>
  h`<section class="account-card"><h1 tabindex="-1">${logo}${name}</h1><p class="visually-hidden">Saldo</p>${amount(balance)}
    <p><span class="num good">Entrou em ${month}: ${brl(inCents)}</span><span class="num">Saiu em ${month}: ${brl(outCents)}</span></p>
    <div>${[
      ['out', 'arrow-up-right', 'Gasto'],
      ['in', 'arrow-down-left', 'Entrada'],
      ['tr', 'arrow-left-right', 'Transferir'],
    ].map(
      ([type, drawing, title]) =>
        h`<button type="button" data-action="launch" data-type="${type}">${icon(drawing)}<span>${title}</span></button>`,
    )}<button type="button" data-action="edit-account">${icon('pencil')}<span>Editar</span></button></div></section>`;
