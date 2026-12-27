// Uma pergunta por vez, em tela cheia. O sol mostra em que passo está.
import { chip } from '../../ui/controls.js';
import { duo, icon } from '../../ui/icons.js';
import { sun } from '../../ui/sun.js';
import { h } from '../../utils/dom.js';
import { hrefOf } from '../navigation.js';

/** O passo do endereço, de 1 até `total`. @param {number} total */
export function stepFromLocation(total, { search } = window.location) {
  const step = Number(new URLSearchParams(search).get('passo')) || 1;
  return Math.min(total, Math.max(1, Math.trunc(step)));
}

/** @param {string} id tela @param {number} step */
export function stepHref(id, step) {
  const href = hrefOf(id);
  return step > 1 ? `${href}&passo=${step}` : href;
}

/**
 * @param {{ label: string, title: any, step: number, total: number, back: string, content: any, button: string,
 *   isSetting?: boolean }} view
 *   `back` é o endereço da seta, vazio quando não há para onde voltar. `title` pode ter quebra de linha. Com `isSetting`, o sol se põe
 *   e o botão é de perigo no último passo
 */
export const stepScreen = ({ label, title, step, total, back, content, button, isSetting }) => {
  const lit = isSetting ? total - step : step;
  const isDanger = isSetting && step === total;
  return h`<div class="split steps"><form novalidate>
    <div class="steps-top">${back && h`<a class="icon-button" href="${back}" data-link aria-label="Voltar">${icon('arrow-left')}</a>`}</div>
    <header class="page-head"><div><p>${label}, ${step} de ${total}</p><h1 tabindex="-1">${title}</h1></div>${sun(total, lit, { fresh: !isSetting })}</header>
    ${content}
    <div class="steps-foot"><button class="btn btn-${isDanger ? 'danger' : 'primary'} btn-lg btn-block" type="submit">${button}</button></div>
  </form><div class="split-sun" aria-hidden="true">${sun(total * 2, lit * 2)}</div></div>`;
};

/**
 * Uma coisa para ver por vez, antes das perguntas. O desenho e o número mandam na tela.
 * @param {{ label: string, step: number, total: number, back: string, content: any, button: string, more?: any }} view
 *   `content` traz o próprio `h1`. `more` é outro botão, em cima do principal
 */
export const storyScreen = ({ label, step, total, back, content, button, more }) =>
  h`<div class="split steps"><form novalidate>
    <div class="steps-top"><a class="icon-button" href="${back}" data-link aria-label="Voltar">${icon('arrow-left')}</a>
      <span class="visually-hidden">${label}, ${step} de ${total}</span>${sun(total, step)}</div>
    <section class="story" data-item="passo-${step}">${content}</section>
    <div class="steps-foot">${more}<button class="btn btn-primary btn-lg btn-block" type="submit">${button}</button></div>
  </form><div class="split-sun" aria-hidden="true">${sun(total * 2, step * 2)}</div></div>`;

/**
 * No lugar das perguntas, quando ainda não há o que fechar.
 * @param {{ icon: string, title: string, text: string, href: string, button: string, back: string }} view
 */
export const stepNotice = ({ icon: drawing, title, text, href, button, back }) =>
  h`<div class="split steps"><form novalidate>
    <div class="steps-top"><a class="icon-button" href="${back}" data-link aria-label="Voltar">${icon('arrow-left')}</a></div>
    <section class="empty-state">${duo(drawing)}<h1 tabindex="-1">${title}</h1><p>${text}</p>
      <div class="actions"><a class="btn btn-primary" href="${href}" data-link>${button}</a></div></section>
  </form><div class="split-sun" aria-hidden="true">${sun(6, 0)}</div></div>`;

/**
 * Uma coisa e o que fazer com ela.
 * @param {{ id: string, title: string, note?: string, options: { value: string, title: string }[], selected: string }} question
 */
export const question = ({ id, title, note, options, selected }) =>
  h`<div class="question" data-item="${id}"><p><b>${title}</b>${note && h`<small>${note}</small>`}</p>
    <div class="chips" role="group" aria-label="${title}">${options.map(({ value, title: name }) =>
      chip({ title: name, selected: value === selected, data: { action: 'answer', id, value } }),
    )}</div></div>`;

/** Campo com o botão de mais, para juntar várias coisas antes de seguir. @param {{ label: string, placeholder: string }} field */
export const addField = ({ label, placeholder }) =>
  h`<div class="capture-box"><input id="step-text" autocomplete="off" enterkeyhint="done" maxlength="200" aria-label="${label}"
    placeholder="${placeholder}"><button type="button" data-action="add-one" aria-label="Adicionar">${icon('plus-lg')}</button></div>`;
