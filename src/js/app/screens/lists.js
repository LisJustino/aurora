import { capitalize, joinWords, relativeDay } from '../../features/day/labels.js';
import {
  addListItems,
  LIST_LIMITS,
  LIST_STARTERS,
  listNameProblem,
  listsOf,
  moveListItem,
  readItems,
  STARTER_ICONS,
  toggleListItem,
} from '../../features/planning/lists.js';
import { shownLists } from '../../features/planning/shared-lists.js';
import { backLink, check, iconButton } from '../../ui/controls.js';
import { duo, icon } from '../../ui/icons.js';
import { DRAWINGS } from '../../ui/drawings.js';
import { block, emptyState, list, listItemRow, listRow } from '../../ui/lists.js';
import { sun } from '../../ui/sun.js';
import { $, dataset, h, raw } from '../../utils/dom.js';
import { captureSlot, pastedLines } from '../capture.js';
import { hrefOf } from '../navigation.js';
import { reorder } from '../reorder.js';
import { wide } from '../wide.js';
import { openListItemSheet } from '../sheets/list-item.js';
import { openListSheet } from '../sheets/list.js';
import { cardId, createList, openNewListSheet } from '../sheets/new-list.js';
import { openShareSheet } from '../sheets/share.js';
import { planHeader } from './plan-header.js';

const BOARD_COLUMNS = 3;
const CARD_ITEMS = 8;
// O nome, o campo de escrever e a folga, contados em linhas.
const CARD_FRAME = 3;

const letterOf = (name) => (name.trim()[0] || '?').toLocaleUpperCase('pt-BR');
const listHref = (id) => `${hrefOf('listas')}&lista=${encodeURIComponent(id)}`;

function avatars({ owner, people }, me) {
  const others = owner ? [owner] : people.map(({ name }) => name);
  return (
    others.length > 0 &&
    h`<span class="avatar-group" role="img" aria-label="${owner ? `De ${owner}` : `Com ${joinWords(others)}`}">${(owner
      ? others
      : [me, ...others]
    ).map((name) => h`<span class="avatar">${letterOf(name)}</span>`)}</span>`
  );
}

const newListButton = h`<button class="btn btn-primary" type="button" data-action="new-list">${icon('plus-lg')}Nova lista</button>`;

const countOf = ({ items, done }) => (items.length ? `${done} de ${items.length}` : 'Vazia');

const itemRow = (list, today, movable) => (item) => {
  if (!list.owner) {
    const when = item.date && capitalize(relativeDay(item.date, today));
    return listItemRow({ ...item, when, movable: movable && !item.done });
  }
  const data = { action: 'item', id: item.id };
  return h`<li class="list-row is-compact ${item.done && 'is-done'}" data-item="${item.id}"${
    list.canEdit && h` data-action="item" data-id="${item.id}"`
  }>${
    list.canEdit
      ? check({ title: item.title, done: item.done, data })
      : h`<span class="check ${item.done && 'is-on'}">${icon('check-lg')}</span>`
  }<b>${item.title}</b></li>`;
};

/** O que falta vem primeiro. O que já foi marcado desce para o fim. */
const waitingOf = ({ items }) => items.filter(({ done }) => !done);
const doneOf = ({ items }) => items.filter(({ done }) => done);

/** Uma lista só, na tela toda. @param {any} list @param {string} me @param {string} today */
function openedList(list, me, today) {
  const waiting = waitingOf(list);
  const done = doneOf(list);
  return h`<div class="open-list"><div class="open-list-bar">${backLink({ title: 'Listas', href: hrefOf('listas') })}${
    list.owner
      ? h`<button class="btn btn-light btn-sm" type="button" data-action="leave-list">Sair da lista</button>`
      : h`<span>${iconButton({
          title: 'Compartilhar a lista',
          icon: 'person-plus',
          data: { action: 'share-list' },
        })}${iconButton({ title: 'Editar a lista', icon: 'pencil', data: { action: 'edit-list' } })}</span>`
  }</div>
    <h1 class="open-list-title" tabindex="-1">${list.icon && duo(list.icon)}${list.name}</h1><p class="open-list-note">${countOf(list)}${avatars(list, me)}</p>${list.canEdit && raw(captureSlot)}${
      list.items.length
        ? h`${waiting.length > 0 && h`<ul class="list">${waiting.map(itemRow(list, today, true))}</ul>`}${
            done.length > 0 &&
            h`<h2 class="group-label">Já marcados</h2><ul class="list">${done.map(itemRow(list, today))}</ul>`
          }`
        : h`<p class="lead">${list.canEdit ? 'Escreva o primeiro item. Dá para colar vários de uma vez.' : 'Nada aqui ainda.'}</p>`
    }</div>`;
}

const listMark = (list) =>
  h`<span class="list-sun">${
    list.icon ? duo(list.icon) : sun(4, list.items.length ? Math.round((list.done / list.items.length) * 4) : 0)
  }</span>`;

const listLink = (list, me) =>
  listRow({
    lead: listMark(list),
    title: list.name,
    note: countOf(list),
    trail: h`<span class="list-trail">${avatars(list, me)}${icon('chevron-right')}</span>`,
    href: listHref(list.id),
  });

/**
 * Uma lista no quadro do computador: marca, abre o item e escreve ali mesmo. O nome abre a lista sozinha.
 * @param {any} list
 * @param {{ me: string, today: string, isWhole: boolean, draft: string }} options `isWhole` mostra também o que passa
 *   do limite, `draft` é o que ficou pela metade no campo
 */
function listCard(list, { me, today, isWhole, draft }) {
  const items = [...waitingOf(list), ...doneOf(list)];
  const isLong = items.length > shownCount(list, false);
  const shown = items.slice(0, shownCount(list, isWhole));
  const data = { action: 'whole-list', id: list.id };
  return h`<section class="list-card" id="${cardId(list.id)}"><a class="list-row" href="${listHref(list.id)}" data-link>${listMark(list)}<div><h2>${list.name}</h2><small>${countOf(list)}</small></div><span class="list-trail">${avatars(list, me)}${icon('chevron-right')}</span></a>
    ${shown.length > 0 && h`<ul class="list" aria-label="${list.name}">${shown.map(itemRow(list, today))}</ul>`}${
      isLong &&
      h`<button class="btn btn-light btn-sm" type="button"${dataset(data)} aria-expanded="${String(isWhole)}">${isWhole ? 'Ver menos' : `Ver mais ${items.length - shown.length}`}</button>`
    }${
      list.canEdit &&
      h`<form class="list-card-add" data-list="${list.id}"><label>${icon('plus-lg')}<input name="new-item" value="${draft}" maxlength="${LIST_LIMITS.item}" placeholder="Adicionar" aria-label="Adicionar em ${list.name}" autocomplete="off" enterkeyhint="done"></label></form>`
    }</section>`;
}

/** Quantas linhas o quadro mostra. Esconder um item só não vale o botão. */
const shownCount = ({ items }, isWhole) => (isWhole || items.length <= CARD_ITEMS + 1 ? items.length : CARD_ITEMS);

/** Cada lista vai para a coluna mais curta, para uma comprida não abrir buraco ao lado. */
function inColumns(cards) {
  const columns = Array.from({ length: BOARD_COLUMNS }, () => ({ rows: 0, cards: [] }));
  for (const { card, rows } of cards) {
    const shortest = columns.reduce((best, column) => (column.rows < best.rows ? column : best));
    shortest.cards.push(card);
    shortest.rows += rows + CARD_FRAME;
  }
  return columns.map((column) => h`<div>${column.cards}</div>`);
}

const exampleRow = (name) =>
  listRow({
    lead: duo(STARTER_ICONS[name]),
    title: name,
    note: LIST_STARTERS[name].length ? joinWords(LIST_STARTERS[name]) : 'Começa vazia',
    trail: icon('plus-lg'),
    data: { action: 'start-list', name },
  });

const exampleButton = (name) =>
  h`<button class="btn btn-light" type="button" data-action="start-list" data-name="${name}">${icon('plus-lg')}${name}</button>`;

/** As prontas que a pessoa ainda não tem. */
function examplesFor(account) {
  const taken = listsOf(account).flatMap(({ name }) => name.toLocaleLowerCase('pt-BR').split(' '));
  return Object.keys(LIST_STARTERS).filter(
    (name) => !listNameProblem(account, name) && !taken.includes(name.toLocaleLowerCase('pt-BR')),
  );
}

/** @param {import('../app.js').App} app */
export function listsScreen(app) {
  const lists = () => shownLists(app.account, app.sharing.get());
  const askedId = () => new URLSearchParams(window.location.search).get('lista');
  /** Uma pedida que não existe, ou ainda não chegou, não vira outra. */
  const opened = () => lists().find((list) => list.id === askedId());
  /** As compridas que a pessoa abriu no quadro, e o que ficou pela metade em cada campo. */
  const whole = new Set();
  const drafts = new Map();

  /** `to` conta só os que faltam, que são os que se arrastam. */
  function move(itemId, to) {
    const list = opened();
    const target = list?.items.filter(({ done }) => !done)[to];
    if (!target) return;
    const position = list.items.indexOf(target);
    app.change((draft) => moveListItem(draft, list.id, itemId, position));
    app.draw();
  }

  reorder($('#page'), { onMove: move, scrollsPage: true });

  function add(list, text) {
    if (list.owner) app.sharing.addItems(list.id, readItems(text));
    else {
      app.change((draft) => addListItems(draft, list.id, text, app.context().now));
      app.draw();
    }
    // Numa lista comprida, o que acabou de entrar fica escondido atrás da barra.
    $('.open-list .list > :last-child')?.scrollIntoView({
      block: 'center',
      behavior: app.isCalm() ? 'auto' : 'smooth',
    });
  }

  /** Quem escreve um item costuma escrever outro: o campo continua ativo, embaixo do que acabou de entrar. */
  function addInCard(field, text) {
    const { list: id } = field.form.dataset;
    const list = lists().find((other) => other.id === id);
    if (!list || !text.trim()) return;
    drafts.delete(id);
    field.value = '';
    whole.add(id);
    add(list, text);
    field.focus();
  }

  $('#page').addEventListener('paste', (event) => {
    if (event.target.name !== 'new-item') return;
    const lines = pastedLines(event);
    if (lines) addInCard(event.target, `${event.target.value}${lines}`);
  });

  function board(all, me) {
    const cards = all.map((list) => {
      const isWhole = whole.has(list.id);
      const draft = drafts.get(list.id) || '';
      return { card: listCard(list, { me, today: app.today, isWhole, draft }), rows: shownCount(list, isWhole) };
    });
    const examples = examplesFor(app.account);
    return h`<div class="list-board">${inColumns(cards)}</div><div class="actions board-actions">${newListButton}${
      examples.length > 0 && h`<b>Ou comece por</b>${examples.map(exampleButton)}`
    }</div>`;
  }

  function rows(all, me) {
    const examples = examplesFor(app.account);
    return h`${block('Suas listas', h`<ul class="list" aria-label="Suas listas">${all.map((one) => listLink(one, me))}</ul>`)}
      <div class="actions block-actions">${newListButton}</div>${
        examples.length > 0 && block('Exemplos', list(examples.map(exampleRow)))
      }`;
  }

  return {
    async onShow() {
      await app.sharing.load();
      // O que outra pessoa marcou numa lista sua já está na conta, mas não nesta tela.
      if (app.sharing.hasPeople()) app.refresh();
    },
    draw() {
      const { profile } = app.account.settings;
      const me = profile.preferredName || profile.name || 'Você';
      const current = opened();
      if (current) return openedList(current, me, app.today);
      const all = lists();
      return h`${planHeader('listas', undefined, app.account.settings.prefs)}${
        all.length
          ? (wide.matches ? board : rows)(all, me)
          : emptyState({
              drawing: DRAWINGS.lists,
              title: 'Nenhuma lista ainda',
              text: 'Crie a sua ou comece por uma destas, que já vem com itens.',
              actions: h`${newListButton}${Object.keys(LIST_STARTERS).map(
                (name) =>
                  h`<button class="btn btn-light" type="button" data-action="start-list" data-name="${name}">${name}</button>`,
              )}`,
            })
      }`;
    },
    capture() {
      const list = opened();
      if (!list?.canEdit) return null;
      return {
        placeholder: `Adicionar em ${list.name}`,
        maxLength: LIST_LIMITS.item,
        isSeries: true,
        takesLines: true,
        add: (text) => add(list, text),
      };
    },
    inputs: {
      'new-item': ({ value, form }) => drafts.set(form.dataset.list, value),
    },
    /** Enter no campo de uma lista do quadro. @param {HTMLFormElement} form */
    submit(form) {
      const field = form.elements.namedItem('new-item');
      if (field) addInCard(field, field.value);
    },
    actions: {
      item({ id }) {
        const list = lists().find(({ items }) => items.some((other) => other.id === id));
        const item = list?.items.find((other) => other.id === id);
        if (!item) return;
        if (list.owner) return void app.sharing.setItem(list.id, id, !item.done);
        app.change((draft) => toggleListItem(draft, id, app.context().now));
        app.drawSmoothly();
      },
      'open-item': ({ id }) => openListItemSheet(app, id),
      'whole-list'({ id }) {
        if (!whole.delete(id)) whole.add(id);
        app.draw();
      },
      'new-list': () => openNewListSheet(app),
      'start-list': ({ name }) => createList(app, name, true),
      'share-list': () => openShareSheet(app, opened().id),
      'edit-list': () => openListSheet(app, opened().id),
      async 'leave-list'() {
        const { id, name } = opened();
        if (!(await app.sharing.leave(id))) return;
        app.openScreen('listas');
        app.say(`Você saiu de ${name}`);
      },
    },
    /** Abre direto numa lista. @param {string} id */
    show: listHref,
  };
}
