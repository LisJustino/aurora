import { findAll, highlight, searchIdeas } from '../../features/search/find.js';
import { duo, icon, itemIcon } from '../../ui/icons.js';
import { block, emptyState, list, listRow } from '../../ui/lists.js';
import { shownLists } from '../../features/planning/shared-lists.js';
import { brl } from '../../utils/currency.js';
import { h } from '../../utils/dom.js';
import { dayCapture } from '../day-entry.js';
import { hrefOf } from '../navigation.js';
import { pagesFor } from '../pages.js';

const AT_FIRST = 5;
const IN_DAY = ['task', 'event', 'habit'];
const DRAWINGS = { list: 'clipboard2-check', goal: 'flag', diary: 'chat-square-text' };

const COMMAND = /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl';

/** O que abre no toque. Gasto comum, diário e página são um endereço. */
function targetOf({ kind, id, href, isIncome }) {
  if (IN_DAY.includes(kind)) return { data: { action: 'open', key: `${kind}:${id}` } };
  if (kind === 'money')
    return id
      ? { data: { action: 'open', key: `${isIncome ? 'income' : 'bill'}:${id}` } }
      : { href: hrefOf('lancamentos') };
  if (kind === 'diary') return { href: hrefOf('diario') };
  return href ? { href } : { data: { action: 'found', kind, id } };
}

function leadOf(found) {
  if (IN_DAY.includes(found.kind)) return itemIcon(found);
  if (found.kind === 'money') return duo(found.isIncome ? 'arrow-down-left' : 'arrow-up-right');
  return duo(DRAWINGS[found.kind] || found.icon);
}

function marked(text, query) {
  const [before, hit, after] = highlight(text, query);
  return h`${before}${hit && h`<mark>${hit}</mark>`}${after}`;
}

const button = (title, data) =>
  h`<button class="btn btn-light btn-sm" type="button" data-action="${data.action}" data-value="${data.value}">${title}</button>`;

/** @param {import('../app.js').App} app */
export function searchScreen(app) {
  let query = '';
  /** Grupos em que a pessoa pediu para ver tudo. */
  const opened = new Set();

  const row = (found) =>
    listRow({
      lead: leadOf(found),
      title: marked(found.title, query),
      note: found.kind === 'diary' ? marked(found.note, query) : found.note,
      trail: found.kind === 'money' ? h`<span class="num">${brl(found.cents)}</span>` : undefined,
      ...targetOf(found),
    });

  function group({ title, rows }) {
    const shown = opened.has(title) ? rows : rows.slice(0, AT_FIRST);
    const hasMore = shown.length < rows.length;
    return block(
      title,
      h`${list(shown.map(row))}${hasMore && h`<div class="actions">${button(`Ver as ${rows.length}`, { action: 'all', value: title })}</div>`}`,
    );
  }

  function results() {
    const { account, today, events } = app;
    if (!query.trim())
      return h`<div class="actions">${searchIdeas(account, today).map((idea) => button(idea, { action: 'idea', value: idea }))}</div>
        <p class="key-hint">Para buscar de qualquer tela, aperte <kbd>/</kbd> ou <kbd>${COMMAND} K</kbd></p>`;
    const groups = findAll(account, query, {
      today,
      events,
      pages: pagesFor(account.settings),
      lists: shownLists(account, app.sharing.get()),
    });
    if (groups.length) return groups.map(group);
    if (query.trim().length < 2) return '';
    return emptyState({
      title: `Nada com “${query.trim()}”`,
      text: 'Quer guardar isso como tarefa de hoje?',
      actions: button('Colocar em hoje', { action: 'keep', value: '' }),
    });
  }

  function search(text) {
    query = text;
    opened.clear();
    app.draw();
  }

  return {
    onOpen() {
      query = '';
      opened.clear();
      app.sharing.load();
    },
    draw() {
      const found = results();
      return h`<div class="search"><h1 tabindex="-1">Buscar</h1>
        <div class="search-field">${icon('search')}<input class="form-control" name="search" type="search"
          enterkeyhint="search" autocomplete="off" aria-label="Buscar" placeholder="Tarefa, gasto, lista ou ajuste"
          value="${query}" autofocus></div>
        <div class="search-results">${found}</div></div>`;
    },
    inputs: { search: ({ value }) => search(value) },
    actions: {
      idea: ({ value }) => search(value),
      all({ value }) {
        opened.add(value);
        app.draw();
      },
      keep() {
        const text = query;
        app.openScreen('hoje');
        dayCapture(app, app.today).add(text);
      },
      found: ({ kind, id }) => app.openScreen(kind === 'goal' ? 'ano' : 'listas', id),
    },
  };
}
