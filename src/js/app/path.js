// O caminho do dia: quando, ponto, o quê. Vale em Hoje e no Calendário. O nome de cada coisa abre a folha dela.
import { daySummary, itemProgress } from '../features/day/items.js';
import { doLabel, lateLabel, laterLabel, noteOf, plural, priorityLabel, whenLabel } from '../features/day/labels.js';
import { canPostpone, lateToPostpone } from '../features/day/resolve.js';
import { check } from '../ui/controls.js';
import { icon, itemIcon } from '../ui/icons.js';
import { sky } from '../ui/sky.js';
import { sun } from '../ui/sun.js';
import { h, raw } from '../utils/dom.js';
import { hrefOf } from './navigation.js';

const LONG_TITLE = 44;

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

function currentItem(item, today) {
  const priority = priorityLabel(item);
  const status = item.late ? lateLabel(item) : item.steps?.length && priority ? '' : noteOf(item);
  const line = [priority, item.late && priority ? status.toLocaleLowerCase('pt-BR') : status]
    .filter(Boolean)
    .join(', ');
  return h`<li class="path-item path-now" data-item="${item.key}">
    <time>${whenLabel(item, today, '')}</time>${checkOf(item)}
    <div class="path-now-body">
      <p class="${item.late ? 'bad' : 'muted'}">${flag(item)}${line || 'Agora'}</p>
      <h2 class="${item.title.length > LONG_TITLE && 'is-long'}">${openTitle(item, item.title)}</h2>
      ${item.steps?.length > 0 && stepList(item)}<div class="actions">${doButton(item)}${laterButton(item)}</div>
    </div>${itemIcon(item)}</li>`;
}

/** Uma coisa do dia numa linha, com o círculo de marcar. */
export function itemRow(item, today, empty) {
  const note = [priorityLabel(item), noteOf(item)].filter(Boolean).join(', ');
  const mark = item.ended ? h`<span class="check is-on">${icon('check-lg')}</span>` : checkOf(item);
  const classes = ['path-item', item.done && 'is-done', !item.done && item.priority && 'is-important'];
  return h`<li class="${classes.filter(Boolean).join(' ')}" data-item="${item.key}">
    <time>${whenLabel(item, today, empty)}</time>${mark}${titleWithNote(item, note)}${itemIcon(item)}</li>`;
}

/**
 * O que ainda vem, sem círculo para marcar.
 * @param {any} item
 * @param {string} day
 * @param {string} [empty] o que dizer de quem não tem hora
 */
export const comingRow = (item, day, empty = 'dia') =>
  h`<li class="path-item path-next" data-item="${item.key}">
    <time>${whenLabel(item, day, empty)}</time><span class="path-dot"></span>${titleWithNote(
      item,
      [priorityLabel(item), noteOf(item)].filter(Boolean).join(', '),
    )}${itemIcon(item)}</li>`;

/** O que havia num dia que passou. Só mostra: quem quiser corrigir abre pelo nome. */
export const pastRow = (item, day) =>
  h`<li class="path-item ${item.done && 'is-done'}" data-item="${item.key}">
    <time>${whenLabel({ ...item, late: false }, day, 'dia')}</time><span class="check ${item.done && 'is-on'}">${icon('check-lg')}</span>${titleWithNote(
      { ...item, isFixed: item.kind === 'habit' },
      noteOf(item),
    )}${itemIcon(item)}</li>`;

const doneGroup = (done, open, today) =>
  done.length > 0 &&
  h`<li class="path-item path-group is-done" data-item="resolvidas"><time></time><span class="check is-on">${icon('check-lg')}</span>
    <button type="button" data-action="done-group" aria-expanded="${String(open)}">${plural(
      done.length,
      'resolvida',
      'resolvidas',
    )}${icon('chevron-down')}</button></li>${open && done.map((item) => itemRow(item, today, ''))}`;

/** Com muita coisa atrasada, um toque passa tudo para amanhã. */
const lateGroup = (count) =>
  h`<li class="path-item path-group" data-item="atrasadas"><time></time><span class="path-dot"></span>
    <button type="button" data-action="all-later">Passar as ${count} atrasadas para amanhã</button></li>`;

/**
 * Quanto falta, com o sol do dia ao lado.
 * @param {any[]} items
 * @param {{ date?: string, holiday?: string, help?: any, fresh?: boolean, tag?: 'h1' | 'h2', around?: { part: import('../ui/sky.js').DayPart, hello: string, goodbye: string } }} [options]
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
      around && h`<p class="hello">${around.hello}</p>`
    }`;
}

/**
 * @param {{ items: any[], today: string, doneOpen: boolean, after?: any }} view `after` são linhas depois do dia
 */
export function dayPath({ items, today, doneOpen, after, compact = false }) {
  const pending = items.filter((item) => !item.done);
  const [current, others] = compact ? [null, pending] : [pending[0], pending.slice(1)];
  const late = lateToPostpone(pending);
  const lastLate = late[late.length - 1];
  const rest = others.map(
    (item) => h`${itemRow(item, today, '')}${item.key === lastLate?.key && lateGroup(late.length)}`,
  );
  return h`<ol class="path">${doneGroup(
    items.filter((item) => item.done),
    doneOpen,
    today,
  )}${current && currentItem(current, today)}${rest}${after}</ol>`;
}
