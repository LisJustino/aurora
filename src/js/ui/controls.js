// @ts-check
import { dataset, h, raw } from '../utils/dom.js';
import { duo, icon } from './icons.js';

/** @typedef {Record<string, string | number>} Data atributos `data-` que ligam a peça à ação */

/**
 * Abas de uma área (com `href`) ou escolha que muda a tela na hora (com `data`).
 * @param {string} label o que o leitor de tela diz do conjunto
 * @param {{ title: string, selected?: boolean, href?: string, data?: Data }[]} options
 */
export const segmented = (label, options) =>
  options[0].href
    ? h`<nav class="segmented" aria-label="${label}">${options.map(
        ({ title, href, selected }) =>
          h`<a href="${href}"${selected && raw(' aria-current="page"')} data-link>${title}</a>`,
      )}</nav>`
    : h`<div class="segmented" role="group" aria-label="${label}">${options.map(
        ({ title, selected, data }) =>
          h`<button type="button" aria-pressed="${String(Boolean(selected))}"${dataset(data)}>${title}</button>`,
      )}</div>`;

/**
 * As páginas de uma área, no lugar do título. A que está aberta é o título da tela.
 * @param {string} label o nome da área @param {{ title: string, href: string, selected?: boolean }[]} pages
 */
export const pageTitles = (label, pages) =>
  h`<nav class="page-titles" aria-label="${label}">${pages.map(({ title, href, selected }) =>
    selected
      ? h`<h1 tabindex="-1"><a href="${href}" aria-current="page" data-link>${title}</a></h1>`
      : h`<a href="${href}" data-link>${title}</a>`,
  )}</nav>`;

/**
 * Opção curta. Escolhida, ganha fundo e o sinal de marcada.
 * @param {{ title: string, selected?: boolean, tone?: number, icon?: string, data?: Data }} option `tone` troca o sinal
 *   por um tom do sol, e `icon`, por um desenho que aparece sempre
 */
export const chip = ({ title, selected = false, tone, icon: drawing, data }) =>
  h`<button class="btn chip" type="button" aria-pressed="${String(selected)}"${dataset(data)}>${
    tone === undefined
      ? drawing
        ? duo(drawing)
        : icon('check-lg', 'is-mark')
      : h`<span class="swatch" style="--tone:${typeof tone === 'number' ? `var(--sun-${tone})` : tone}"></span>`
  }${title}</button>`;

/**
 * Uma escolha com todas as opções à vista, cada uma com o desenho e a cor dela. `pick` recebe o valor em `data-value`.
 * @param {object} row
 * @param {string} row.label
 * @param {{ value: string, title: string, icon?: string, color?: string, logo?: any }[]} row.options
 * @param {string} row.selected
 * @param {string} row.pick
 * @param {Data} [row.data]
 */
export const chipRow = ({ label, options, selected, pick, data }) =>
  h`<h3 class="sheet-label">${label}</h3><div class="chips" role="group" aria-label="${label}">${options.map(
    ({ value, title, icon: drawing, color, logo }) =>
      h`<button class="btn chip" type="button" aria-pressed="${String(value === selected)}"${dataset({
        action: pick,
        value,
        ...data,
      })}>${logo || (drawing && h`<span style="${color && `--duo:${color}`}">${duo(drawing)}</span>`)}${title}</button>`,
  )}</div>`;

/**
 * Uma escolha numa lista suspensa. `pick` chama a ação de mesmo nome, com o valor em `data-key`.
 * @param {object} row
 * @param {string} row.label
 * @param {ReadonlyArray<ReadonlyArray<string | number>>} row.options cada uma é `[valor, texto]`
 * @param {string | number} [row.selected]
 * @param {string} [row.name] para quem ouve `changes`
 * @param {string} [row.pick]
 * @param {Data} [row.data]
 * @param {any} [row.lead] desenho ao lado, do que está escolhido
 * @param {boolean} [row.hideLabel]
 */
export const selectRow = ({ label, options, selected = '', name, pick, data, lead, hideLabel }) =>
  h`${!hideLabel && h`<h3 class="sheet-label">${label}</h3>`}<div class="select-row">${lead}<select class="form-select" aria-label="${label}"${
    name && h` name="${name}"`
  }${dataset(pick ? { pick, ...data } : data)}>${options.map(
    ([value, title]) =>
      h`<option value="${value}"${String(value) === String(selected) && raw(' selected')}>${title}</option>`,
  )}</select></div>`;

/**
 * Desenhos para escolher um. Tocar no escolhido desmarca.
 * @param {{ label: string, icons: ReadonlyArray<ReadonlyArray<string>>, selected?: string }} picker cada desenho é `[nome, rótulo]`
 */
export const iconPicker = ({ label, icons, selected = '' }) =>
  h`<div class="icon-picker" role="group" aria-label="${label}">${icons.map(
    ([name, title]) =>
      h`<button type="button" aria-label="${title}" title="${title}" aria-pressed="${String(name === selected)}" data-action="icon" data-icon="${name}">${duo(name)}</button>`,
  )}</div>`;

/**
 * Cores para escolher uma, ou criar outra no seletor do aparelho.
 * @param {{ colors: ReadonlyArray<ReadonlyArray<string>>, selected: string }} picker cada cor é `[valor, nome]`
 */
export const colorPicker = ({ colors, selected }) => {
  const isOwn = !colors.some(([value]) => value === selected);
  return h`<div class="chips" role="group" aria-label="Cor">${colors.map(
    ([value, name]) =>
      h`<button class="swatch-button" type="button" style="--tone:${value}" aria-label="${name}" aria-pressed="${String(value === selected)}" data-action="color" data-color="${value}"></button>`,
  )}<label class="swatch-button is-custom ${isOwn && 'is-on'}" style="--tone:${isOwn ? selected : 'transparent'}">${icon('palette')}<input
    type="color" name="color" value="${selected}" aria-label="Criar uma cor"></label></div>`;
};

/**
 * Opção que abre a data ou a hora do próprio aparelho.
 * @param {{ type: 'date' | 'time', title: string, name?: string, value?: string, selected?: boolean, data?: Data }} option
 */
export const pickerChip = ({ type, title, name = '', value = '', selected = false, data }) =>
  h`<span class="btn chip native-picker ${selected && 'is-on'}">${icon(type === 'date' ? 'calendar3' : 'clock')}${title}<input
    type="${type}" name="${name}" value="${value}" aria-label="${title}"${dataset(data)}></span>`;

/** @param {{ title: string, note?: string, icon: string, checked?: boolean, nested?: boolean, data?: Data, color?: string }} option */
export const switchRow = ({ title, note, icon: drawing, checked, nested, data, color = '' }) =>
  h`<label class="switch-row ${nested && 'is-nested'}"${color && h` style="--duo:${color}"`}>${duo(drawing)}
    <span><b>${title}</b>${note && h`<small>${note}</small>`}</span>
    <span class="form-switch"><input class="form-check-input" type="checkbox" role="switch"${checked && raw(' checked')}${dataset(data)}></span></label>`;

/**
 * Linha inteira que marca: uma opção (`radio`) ou várias (`checkbox`).
 * @param {{ type: 'radio' | 'checkbox', name: string, value: string, title: any, note?: any, icon?: string,
 *   checked?: boolean, nested?: boolean, slim?: boolean }} option
 */
export const choice = ({ type, name, value, title, note, icon: drawing, checked, nested, slim }) =>
  h`<label class="choice ${nested && 'is-nested'} ${slim && 'is-slim'}">
    <input type="${type}" name="${name}" value="${value}"${checked && raw(' checked')}>
    <span><b>${title}</b>${note && h`<small>${note}</small>`}</span>${drawing && duo(drawing)}</label>`;

/**
 * O círculo de resolver. Com `progress`, o contorno mostra o quanto já foi. Com `counts`, cada toque soma um.
 * @param {{ title: string, done?: boolean, progress?: number | null, counts?: boolean, data?: Data }} item
 */
export function check({ title, done = false, progress = null, counts = false, data }) {
  const classes = ['check', progress !== null && 'has-progress', counts && 'is-counter'].filter(Boolean).join(' ');
  const style = progress === null ? '' : `--progress:${progress}`;
  const role = !counts && raw(` role="checkbox" aria-checked="${done}"`);
  return h`<button class="${classes}" style="${style}" type="button"${role} aria-label="${title}"${dataset(data)}>${icon(
    counts ? 'plus-lg' : 'check-lg',
  )}</button>`;
}

/**
 * Linha que mostra o valor atual e abre a edição embaixo.
 * @param {{ title: string, value?: string, icon: string, open?: boolean, content?: any, danger?: boolean, data?: Data, color?: string }} option
 *   sem `content`, a linha é só um botão. `color` pinta o desenho e os das opções
 */
export const option = ({ title, value = '', icon: drawing, open = false, content, danger, data, color = '' }) =>
  h`<div class="option"${color && h` style="--duo:${color}"`}><button class="option-button ${danger && 'is-danger'}" type="button"${
    content !== undefined && raw(` aria-expanded="${open}"`)
  }${dataset(data)}>${duo(drawing)}<span>${title}</span>${
    content !== undefined && h`<em>${value}</em>${icon('chevron-down')}`
  }</button>${open && h`<div class="option-body">${content}</div>`}</div>`;

/** A mesma linha, quando ela leva para outra tela. @param {{ title: string, icon: string, href: string }} link */
export const optionLink = ({ title, icon: drawing, href }) =>
  h`<div class="option"><a class="option-button" href="${href}" data-link>${duo(drawing)}<span>${title}</span>${icon('chevron-right')}</a></div>`;

/** @param {{ title: string, icon: string, quiet?: boolean, disabled?: boolean, data?: Data }} button */
export const iconButton = ({ title, icon: drawing, quiet, disabled, data }) =>
  h`<button class="icon-button ${quiet && 'is-quiet'}" type="button" aria-label="${title}"${disabled && raw(' disabled')}${dataset(data)}>${icon(drawing)}</button>`;

/**
 * Entrar com outra conta: um círculo para cada uma.
 * @param {{ name: string, mark: any, data?: Data }[]} accounts
 */
export const socialButtons = (accounts) =>
  h`<div class="social-buttons">${accounts.map(
    ({ name, mark, data }) =>
      h`<button type="button" aria-label="Continuar com ${name}"${dataset(data)}>${mark}</button>`,
  )}</div>`;

/**
 * Mês ou ano com as setas. Seta sem para onde ir fica apagada.
 * @param {{ title: string, previous?: Data | null, next?: Data | null,
 *   back?: { title: string, data: Data, isHere: boolean } }} period `back` volta para agora, como "Hoje". Com `isHere` ele
 *   só se esconde: tirado da página, o foco do teclado passaria de uma seta para a outra
 */
export const periodNav = ({ title, previous, next, back }) =>
  h`<span class="month-nav">${
    back &&
    h`<button class="btn btn-light btn-sm" type="button" aria-label="Voltar para ${back.title.toLowerCase()}"${
      back.isHere && raw(' hidden')
    }${dataset(back.data)}>${back.title}</button>`
  }${iconButton({
    title: 'Anterior',
    icon: 'chevron-left',
    disabled: !previous,
    data: previous || {},
  })}<span>${title}</span>${iconButton({ title: 'Próximo', icon: 'chevron-right', disabled: !next, data: next || {} })}</span>`;

/** @param {{ title: string, href: string }} link */
export const backLink = ({ title, href }) =>
  h`<a class="back-link" href="${href}" data-link>${icon('arrow-left')}${title}</a>`;
