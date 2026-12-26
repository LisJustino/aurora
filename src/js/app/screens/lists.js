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
import { block, emptyState, list, listItemRow, listRow } from '../../ui/lists.js';
import { sun } from '../../ui/sun.js';
import { $, h } from '../../utils/dom.js';
import { hrefOf } from '../navigation.js';
import { reorder } from '../reorder.js';
import { openListItemSheet } from '../sheets/list-item.js';
import { openListSheet } from '../sheets/list.js';
import { createList, openNewListSheet } from '../sheets/new-list.js';
import { openShareSheet } from '../sheets/share.js';
import { planHeader } from './plan-header.js';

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

const countOf = ({ items, done }) => (items.length ? `${done} de ${items.length}` : 'Vazia');

const itemRow = (list, today) => (item) => {
  if (!list.owner) {
    const when = item.date && capitalize(relativeDay(item.date, today));
    return listItemRow({ ...item, when, movable: !item.done });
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
function openedList(list, me, today) {
  const waiting = list.items.filter(({ done }) => !done);
  const done = list.items.filter((item) => item.done);
  return h`<div class="open-list"><div class="open-list-bar">${backLink({ title: 'Listas', href: hrefOf('listas') })}${
    list.owner
      ? h`<button class="btn btn-light btn-sm" type="button" data-action="leave-list">Sair da lista</button>`
      : h`<span>${iconButton({
          title: 'Compartilhar a lista',
          icon: 'person-plus',
          data: { action: 'share-list' },
        })}${iconButton({ title: 'Editar a lista', icon: 'pencil', data: { action: 'edit-list' } })}</span>`
  }</div>
    <h1 tabindex="-1">${list.icon && duo(list.icon)}${list.name}</h1><p class="open-list-note">${countOf(list)}${avatars(list, me)}</p>${
      list.items.length
        ? h`${waiting.length > 0 && h`<ul class="list">${waiting.map(itemRow(list, today))}</ul>`}${
            done.length > 0 &&
            h`<h2 class="group-label">Já marcados</h2><ul class="list">${done.map(itemRow(list, today))}</ul>`
          }`
        : h`<p class="lead">${list.canEdit ? 'Escreva o primeiro item aqui embaixo. Dá para colar vários de uma vez.' : 'Nada aqui ainda.'}</p>`
    }</div>`;
}

const listLink = (list, me) =>
  listRow({
    lead: h`<span class="list-sun">${
      list.icon ? duo(list.icon) : sun(4, list.items.length ? Math.round((list.done / list.items.length) * 4) : 0)
    }</span>`,
    title: list.name,
    note: countOf(list),
    trail: h`<span class="list-trail">${avatars(list, me)}${icon('chevron-right')}</span>`,
    href: listHref(list.id),
  });

const exampleRow = (name) =>
  listRow({
    lead: duo(STARTER_ICONS[name]),
    title: name,
    note: LIST_STARTERS[name].length ? joinWords(LIST_STARTERS[name]) : 'Começa vazia',
    trail: icon('plus-lg'),
    data: { action: 'start-list', name },
  });

/** As prontas que a pessoa ainda não tem. */
function examples(account) {
  const taken = listsOf(account).flatMap(({ name }) => name.toLocaleLowerCase('pt-BR').split(' '));
  const names = Object.keys(LIST_STARTERS).filter(
    (name) => !listNameProblem(account, name) && !taken.includes(name.toLocaleLowerCase('pt-BR')),
  );
  return names.length > 0 && block('Exemplos', list(names.map(exampleRow)));
}

/** @param {import('../app.js').App} app */
export function listsScreen(app) {
  const lists = () => shownLists(app.account, app.sharing.get());
  const opened = () => {
    const id = new URLSearchParams(window.location.search).get('lista');
    return id ? lists().find((list) => list.id === id) : undefined;
  };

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
          ? h`<div class="narrow"><ul class="list" aria-label="Suas listas">${all.map((list) => listLink(list, me))}</ul>
              <div class="actions block-actions"><button class="btn btn-primary" type="button" data-action="new-list">${icon('plus-lg')}Nova lista</button></div>${examples(app.account)}</div>`
          : emptyState({
              icon: 'clipboard2-check',
              title: 'Nenhuma lista ainda',
              text: 'Crie a sua ou comece por uma destas, que já vem com itens.',
              actions: h`<button class="btn btn-primary" type="button" data-action="new-list">${icon('plus-lg')}Nova lista</button>${Object.keys(
                LIST_STARTERS,
              ).map(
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
    actions: {
      item({ id }) {
        const list = opened();
        const item = list?.items.find((other) => other.id === id);
        if (!item) return;
        if (list.owner) return void app.sharing.setItem(list.id, id, !item.done);
        app.change((draft) => toggleListItem(draft, id, app.context().now));
        app.drawSmoothly();
      },
      'open-item': ({ id }) => openListItemSheet(app, id),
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
