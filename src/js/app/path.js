// As coisas do dia numa lista: marcar, o quê e, embaixo do nome, quando. Em Hoje, a primeira fica aberta. O nome de cada coisa abre a folha dela.
import { daySummary, itemProgress } from '../features/day/items.js';
import {
  capitalize,
  doLabel,
  lateLabel,
  laterLabel,
  noteOf,
  plural,
  priorityLabel,
  whenLabel,
} from '../features/day/labels.js';
import { canPostpone, lateToPostpone } from '../features/day/resolve.js';
import { check } from '../ui/controls.js';
import { hueOf, icon, itemIcon } from '../ui/icons.js';
import { sky } from '../ui/sky.js';
import { sun } from '../ui/sun.js';
import { h, raw } from '../utils/dom.js';
import { hrefOf } from './navigation.js';

const LONG_TITLE = 44;

/** O desenho da coisa, na cor dela. No celular, só o Mês mostra. */
const itemMark = (item, hue = hueOf(item)) =>
  h`<i class="item-mark" style="--hue:var(--c-${hue})">${itemIcon(item)}</i>`;

const flag = (item) => priorityLabel(item) && icon('flag-fill', 'priority-flag');

function checkOf(item) {
  const progress = item.done ? null : itemProgress(item);
  const counts = progress !== null && Boolean(item.amount);
  return check({
    title: counts ? `${doLabel(item)}, ${item.title}` : item.title,
    done: item.done,
    progress,
    counts,
    data: { action: counts ? 'add' : 'toggle', key: item.key },
  });
}

/** @param {(step: any) => any} [trail] o que vem depois de cada passo */
export const stepList = (item, trail = () => '') =>
  h`<ul class="path-steps">${item.steps.map(
    (step) => h`<li class="${step.done && 'is-done'}">
      ${check({ title: step.title, done: step.done, data: { action: 'step', key: item.key, step: step.id } })}
      <span>${step.title}</span>${trail(step)}</li>`,
  )}</ul>`;

export const doButton = (item) =>
  item.kind === 'review'
    ? h`<a class="btn btn-primary" href="${hrefOf(item.id)}" data-link>${doLabel(item)}</a>`
    : h`<button class="btn btn-primary" type="button" data-action="${item.amount ? 'add' : 'toggle'}"
        data-key="${item.key}">${doLabel(item)}</button>`;

export const laterButton = (item) =>
  canPostpone(item) &&
  h`<button class="btn btn-light" type="button" data-action="later" data-key="${item.key}">${laterLabel(item)}</button>`;

const openTitle = (item, content, className = '') =>
  item.isFixed
    ? h`<div class="${className}">${content}</div>`
    : h`<button class="${className}" type="button" data-action="open" data-key="${item.key}">${content}</button>`;

const titleWithNote = (item, note) =>
  openTitle(item, h`<b>${item.title}</b>${note && h`<small>${flag(item)}${note}</small>`}`, 'path-text');

/** "18h, prioridade alta, até as 19h": só a primeira parte começa com maiúscula. "R$" continua como é. */
const joined = (parts) =>
  parts
    .filter(Boolean)
    .map((text, index) =>
      index ? text.replace(/^[A-ZÀ-Ú](?=[a-zà-ú])/, (first) => first.toLocaleLowerCase('pt-BR')) : capitalize(text),
    )
    .join(', ');

/** A primeira coisa que falta, sozinha e aberta, com os botões à vista. */
export function nowCard(item, today) {
  const when = whenLabel(item, today, '');
  const lateSince =
    item.kind === 'income' ? `${lateLabel(item)}, era para ${when}` : `${lateLabel(item)} desde ${when}`;
  const line = joined([priorityLabel(item), ...(item.late ? [lateSince] : [when, noteOf(item)])]);
  return h`<section class="path-now" data-item="agora-${item.key}">${itemMark(item, item.late ? 'red' : undefined)}
    <p class="${item.late ? 'bad' : 'muted'}">${flag(item)}${line || 'Agora'}</p>
    <h2 class="${item.title.length > LONG_TITLE && 'is-long'}">${openTitle(item, item.title)}</h2>
    ${item.steps?.length > 0 && stepList(item)}<div class="actions">${doButton(item)}${laterButton(item)}</div></section>`;
}

/** Uma coisa do dia numa linha, com o círculo de marcar. */
export function itemRow(item, today, empty, options = {}) {
  const note = joined([whenLabel(item, today, empty), priorityLabel(item), noteOf(item)]);
  const mark = item.ended ? h`<span class="check is-on">${icon('check-lg')}</span>` : checkOf(item);
  const classes = ['path-item', item.done && 'is-done', !item.done && item.priority && 'is-important'];
  return h`<li class="${classes.filter(Boolean).join(' ')}" data-item="${item.key}">
    ${mark}${itemMark(item)}${titleWithNote(item, note)}${options.edit && editButton(item)}</li>`;
}

/** O lápis de um lançamento: abre a folha completa, com parcela e repetição. */
const editButton = (item) =>
  h`<button class="icon-button is-quiet path-edit" type="button" data-action="edit-entry" data-key="${item.key}" aria-label="Editar ${item.title}">${icon('pencil')}</button>`;

/**
 * O que ainda vem, sem círculo para marcar.
 * @param {any} item
 * @param {string} day
 * @param {string} [empty] o que dizer de quem não tem hora
 */
export const comingRow = (item, day, empty = '', options = {}) =>
  h`<li class="path-item path-next" data-item="${item.key}">
    ${itemMark(item)}${titleWithNote(item, joined([whenLabel(item, day, empty), priorityLabel(item), noteOf(item)]))}${
      options.edit && editButton(item)
    }</li>`;

/** O que havia num dia que passou. Só mostra: quem quiser corrigir abre pelo nome. */
export const pastRow = (item, day) =>
  h`<li class="path-item ${item.done && 'is-done'}" data-item="${item.key}">
    <span class="check ${item.done && 'is-on'}">${icon('check-lg')}</span>${itemMark(item)}${titleWithNote(
      { ...item, isFixed: item.kind === 'habit' },
      joined([whenLabel({ ...item, late: false }, day, ''), noteOf(item)]),
    )}</li>`;

const doneGroup = (done, open, today) =>
  done.length > 0 &&
  h`<li class="path-item path-group is-done" data-item="resolvidas">
    <button type="button" data-action="done-group" aria-expanded="${String(open)}">${plural(
      done.length,
      'resolvida',
      'resolvidas',
    )}${icon('chevron-down')}</button></li>${open && done.map((item) => itemRow(item, today, ''))}`;

/**
 * O resto do dia numa lista simples, com o que já foi feito guardado no título.
 * @param {{ items: any[], today: string, doneOpen: boolean }} view
 */
export function dayList({ items, today, doneOpen }) {
  const pending = items.filter((item) => !item.done);
  const done = items.filter((item) => item.done);
  const others = pending.slice(1);
  if (!others.length && !done.length) return '';
  const late = lateToPostpone(pending);
  const lastLate = late[late.length - 1];
  return h`<section class="block"><h2>${others.length ? 'Depois' : 'Hoje'}${
    done.length > 0 &&
    h`<button class="list-more" type="button" data-action="done-group" aria-expanded="${String(doneOpen)}">${plural(
      done.length,
      'resolvida',
      'resolvidas',
    )}${icon('chevron-down')}</button>`
  }</h2><ol class="path is-list">${others.map(
    (item) => h`${itemRow(item, today, '')}${item.key === lastLate?.key && lateGroup(late.length)}`,
  )}${doneOpen && done.map((item) => itemRow(item, today, ''))}</ol></section>`;
}

/** Com muita coisa atrasada, um toque passa tudo para amanhã. */
const lateGroup = (count) =>
  h`<li class="path-item path-group" data-item="atrasadas">
    <button type="button" data-action="all-later">Passar as ${count} atrasadas para amanhã</button></li>`;

/**
 * Quanto falta, com o sol do dia ao lado.
 * @param {any[]} items
 * @param {{ date?: string, holiday?: string, help?: any, fresh?: boolean, tag?: 'h1' | 'h2', around?: { part: import('../ui/sky.js').DayPart, hello?: string, goodbye?: string } }} [options]
 *   `around` põe o sol na paisagem da hora e traz as frases. O dia de exemplo do site fica sem ele
 */
export function dayHead(items, { date = '', holiday = '', help = '', fresh = false, tag = 'h1', around } = {}) {
  const { total, done, left } = daySummary(items);
  const title = (text) => h`${raw(`<${tag} tabindex="-1">`)}${text}${raw(`</${tag}>`)}`;
  const feast = holiday && h`<p class="holiday">${holiday}</p>`;
  if (total && !left) {
    const bands = Math.max(total, 4);
    return h`<header class="solved">${around ? sky(around.part, bands, bands) : sun(bands, bands)}${title('Dia resolvido')}${feast}
      <p>${around?.goodbye || 'Nada mais precisa de você hoje.'}</p></header>`;
  }
  const text = total ? h`${left === 1 ? 'Falta' : 'Faltam'} <br>${plural(left, 'coisa', 'coisas')}` : h`Dia <br>livre`;
  return h`<header class="page-head"><div>${date && h`<div class="day-date"><p>${date}</p>${help}</div>`}${feast}${title(text)}</div>
    ${around ? sky(around.part, total || 5, done, { fresh }) : sun(total || 5, done, { fresh })}</header>${
      around?.hello && h`<p class="hello">${around.hello}</p>`
    }`;
}

/** @param {{ items: any[], today: string, doneOpen: boolean }} view */
export function dayPath({ items, today, doneOpen }) {
  const pending = items.filter((item) => !item.done);
  const late = lateToPostpone(pending);
  const lastLate = late[late.length - 1];
  return h`<ol class="path is-list">${pending.map((item) => h`${itemRow(item, today, '')}${item.key === lastLate?.key && lateGroup(late.length)}`)}${doneGroup(
    items.filter((item) => item.done),
    doneOpen,
    today,
  )}</ol>`;
}
