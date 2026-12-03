import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { isoDay, today } from '../utils/dates.js';
import { filteredTasks as selectFilteredTasks } from '../features/planning/task-selection.js';
import { filterAnnualPlanIdeas } from '../features/planning/annual-plan.js';
import { SIMPLE_LIST_COLORS, simpleListColor, simpleListIcon } from '../features/planning/simple-lists.js';
import { norm, orderOf, plural } from './core.js';
import { calendarAgenda, ymLabel } from './finance-view.js';
import {
  calendarEventTaskKey,
  calendarEventsList,
  connectedGoogleCalendarAccounts,
  todayCalendarEvents,
} from './google-agenda.js';
import { taskRow } from './render.js';
import { areaEmpty, areaPageTitle, cap, weeklyReviewView } from './shell.js';
import { allTags, plannedTasks, planningViewBundle, S, ui, weekStartDay } from './state.js';

const FILTERS = [
  ['todas', 'Todas'],
  ['pendentes', 'Pendentes'],
  ['atrasadas', 'Atrasadas'],
  ['proximas', 'Próximos 7 dias'],
  ['caixa', 'Sem data'],
  ['concluidas', 'Concluídas hoje'],
  ['historico', 'Histórico'],
];
const LIST_PAGE_SIZE = 10;
const listPages = {
  tasks: { key: '', limit: LIST_PAGE_SIZE },
  transactions: { key: '', limit: LIST_PAGE_SIZE },
};
export function listPage(name, key) {
  const page = listPages[name];
  if (page.key !== key) {
    page.key = key;
    page.limit = LIST_PAGE_SIZE;
  }
  return page;
}
export function showMoreResults(name, selector, renderResults) {
  const results = document.querySelector(selector);
  if (!results) return;
  const previousCount = results.querySelectorAll('li.task, li.fr').length;
  listPages[name].limit += LIST_PAGE_SIZE;
  results.innerHTML = renderResults().s;
  const firstNewRow = results.querySelectorAll('li.task, li.fr')[previousCount];
  const next = firstNewRow?.querySelector('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
  (next || results.querySelector('[data-action$="-show-more"]') || results).focus();
}
export function filteredTasks() {
  return selectFilteredTasks(
    plannedTasks().filter((task) => !String(task.groupId || '').startsWith('google-calendar:')),
    ui.filters,
    today(),
    { normalize: norm, orderOf },
  );
}
export function taskListHtml() {
  const all = filteredTasks(),
    { f, sort } = ui.filters,
    tdy = today();
  const events = todayCalendarEvents();
  const page = listPage('tasks', JSON.stringify([f, ui.filters.q, sort]));
  const r = all.slice(0, page.limit);
  if (!r.length && !events.length) {
    const hasTasks = plannedTasks().length > 0;
    const hasFilters = f !== 'todas' || ui.filters.q.trim() !== '';
    const actions = hasTasks
      ? hasFilters
        ? h`<button type="button" class="btn primary" data-action="task-filters-clear">Limpar filtros</button>`
        : h`<button type="button" class="btn primary"
          data-action="task-new">${icon('plus', 16)}Criar a primeira tarefa</button>`
      : hasFilters
        ? h`<button type="button" class="btn primary"
          data-action="task-new">${icon('plus', 16)}Criar a primeira tarefa</button><button type="button"
          class="btn ghost" data-action="task-filters-clear">Limpar filtros</button>`
        : h`<button type="button" class="btn primary"
          data-action="task-new">${icon('plus', 16)}Criar a primeira tarefa</button>`;
    return areaEmpty(
      hasTasks ? 'Nenhuma tarefa encontrada.' : 'Nada por aqui ainda.',
      hasTasks
        ? 'Nenhuma tarefa combina com estes filtros. Você pode ajustar a busca.'
        : 'Crie a primeira tarefa para começar.',
      actions,
      hasTasks ? 'search' : 'calendarCheck',
      'h3',
    );
  }
  // No grupo "Atrasadas" o título já mostra a contagem; só o filtro precisa repeti-la.
  const overdueActionBar = (count, showCount = true) =>
    count > 0
      ? h`<div class="overdue-bulk-bar" role="group" aria-label="Reagendar tarefas atrasadas">
          ${showCount ? h`<span class="small muted">${count} ${plural(count, 'tarefa atrasada', 'tarefas atrasadas')}</span>` : ''}
          <div class="overdue-bulk-actions">
            <button type="button" class="btn sm" data-action="tasks-reschedule-overdue"
              data-when="today">${icon('calendarCheck', 15)}Mover para hoje</button>
            <button type="button" class="btn sm" data-action="tasks-reschedule-overdue"
              data-when="tomorrow">${icon('calendar', 15)}Para amanhã</button>
          </div>
        </div>`
      : '';
  const more =
    all.length > r.length
      ? h`<p class="small muted">Mostrando ${r.length} de ${all.length} tarefas</p><button type="button" class="btn"
        data-action="tasks-show-more">Mostrar mais tarefas</button>`
      : '';
  if (!(sort === 'prazo' && (f === 'todas' || f === 'pendentes' || f.startsWith('etq:'))))
    return h`${f === 'atrasadas' ? overdueActionBar(all.length) : ''}${
      events.length && f !== 'historico' && f !== 'concluidas'
        ? h`<section class="grp"><h3 class="gh">Eventos de hoje<span
      class="n">${events.length}</span></h3>${calendarEventsList(events)}</section>`
        : ''
    }${
      r.length
        ? h`<ul
      class="list">${r.map(taskRow)}</ul>`
        : ''
    }${more}`;
  const G = [
    ['Atrasadas', 'bad', (t) => !t.done && t.dueDate && t.dueDate < tdy],
    ['Hoje', '', (t) => !t.done && t.dueDate === tdy],
    ['Próximas', '', (t) => !t.done && t.dueDate && t.dueDate > tdy],
    ['Sem data', '', (t) => !t.done && !t.dueDate],
    ['Concluídas', '', (t) => t.done && (t.doneAt ? isoDay(t.doneAt) === tdy : t.dueDate === tdy)],
  ];
  return h`<div class="task-results-groups">${G.map(([l, c, fn]) => {
    const it = r.filter(fn);
    const totalInGroup = all.filter(fn).length;
    const ev = l === 'Hoje' ? events : [];
    return it.length || ev.length
      ? h`<section class="grp"><h3 class="gh ${c}">${l}<span
        class="n">${totalInGroup + ev.length}</span></h3>${l === 'Atrasadas' ? overdueActionBar(totalInGroup, false) : ''}${ev.length ? calendarEventsList(ev) : ''}${
          it.length
            ? h`<ul
        class="list">${it.map(taskRow)}</ul>`
            : ''
        }</section>`
      : '';
  })}</div>${more}`;
}
function listItemsOf(name) {
  return S.tasks.filter((task) => task.list === name);
}
function listItemRow(task, lists) {
  const others = lists.filter((list) => list.name !== task.list);
  return h`<li class="list-item ${task.done ? 'done' : ''}" data-k="${task.id}" data-id="${task.id}">
    <button type="button" class="list-check" role="checkbox" aria-checked="${String(task.done)}"
      aria-label="${task.done ? 'Desmarcar' : 'Marcar'}: ${task.title}" data-action="toggle"
      data-id="${task.id}"><span>${icon('check', 13)}</span></button>
    <div class="list-item-body">
      <textarea class="list-item-input" rows="1" maxlength="120" autocomplete="off" enterkeyhint="done"
        aria-label="Item: ${task.title}" data-list-item-field="title" data-id="${task.id}" data-autogrow
        data-keep-focused>${task.title}</textarea>
      <input class="list-item-note" type="text" value="${task.notes || ''}" maxlength="80" autocomplete="off"
        enterkeyhint="done" placeholder="Quantidade ou observação" aria-label="Observação de ${task.title}"
        data-list-item-field="notes" data-id="${task.id}" data-keep-focused>
    </div>
    <details class="task-menu list-item-menu">
      <summary class="ibtn task-menu-trigger" aria-label="Opções de ${task.title}" title="Opções">${icon(
        'more',
        17,
      )}</summary>
      <div class="task-menu-panel" role="group" aria-label="Opções do item">
        ${
          others.length
            ? h`<p class="task-menu-label">Mover para</p>${others.map(
                (list) => h`<button type="button" class="task-menu-item" data-action="planning-list-item-move"
                  data-id="${task.id}" data-list="${list.name}">${icon(simpleListIcon(list.name), 15)}<span>${
                    list.name
                  }</span></button>`,
              )}<hr class="task-menu-sep">`
            : ''
        }
        <button type="button" class="task-menu-item is-danger" data-action="planning-list-item-delete"
          data-id="${task.id}">${icon('trash', 15)}<span>Apagar item</span></button>
      </div>
    </details>
    ${
      task.done
        ? ''
        : h`<button type="button" class="ibtn list-item-handle" data-list-drag data-id="${task.id}"
            aria-label="Reordenar ${task.title}: arraste ou use as setas" title="Arraste para reordenar">${icon(
              'grip',
              16,
            )}</button>`
    }
  </li>`;
}
function listTileStyle(list, index) {
  return raw(`style="--list-c:${simpleListColor(list, index)}"`);
}
function listTile(list, index, activeName) {
  const items = listItemsOf(list.name).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const open = items.filter((task) => !task.done);
  const preview = open.slice(0, 3);
  const active = list.name === activeName;
  return h`<li><button type="button" class="list-tile ${active ? 'is-active' : ''}" ${listTileStyle(list, index)}
    ${active ? raw('aria-current="true"') : ''} data-action="planning-list-select" data-name="${list.name}"
    aria-label="${list.name}: ${
      items.length
        ? open.length
          ? `${open.length} ${plural(open.length, 'item pendente', 'itens pendentes')}`
          : 'tudo marcado'
        : 'vazia'
    }">
    <span class="list-tile-top">
      <span class="list-tile-icon" aria-hidden="true">${icon(simpleListIcon(list.name), 17)}</span>
      <span class="list-tile-count" aria-hidden="true">${
        items.length ? (open.length ? open.length : icon('check', 16)) : ''
      }</span>
    </span>
    <span class="list-tile-name">${list.name}</span>
    <span class="list-tile-preview" aria-hidden="true">${
      preview.length
        ? h`${preview.map((task) => h`<span>${task.title}</span>`)}${
            open.length > preview.length ? h`<span class="more">+${open.length - preview.length}</span>` : ''
          }`
        : h`<span class="muted-line">${items.length ? 'Tudo marcado' : 'Vazia'}</span>`
    }</span>
  </button></li>`;
}
function listsIndex(lists, activeName) {
  return h`<div class="lists-index" aria-label="Suas listas">
    <ul class="list-tiles">
      ${lists.map((list, index) => listTile(list, index, activeName))}
      <li>${
        ui.creatingTaskList
          ? h`<form id="planning-list-create" class="list-tile list-tile-create" data-form="planning-list-create">
              <label class="list-tile-name" for="planning-new-list">Nova lista</label>
              <input id="planning-new-list" name="name" type="text" maxlength="30"
                autocomplete="off" placeholder="Ex.: Feira de sábado" enterkeyhint="done" required>
              <span class="list-tile-create-actions">
                <button type="button" class="btn sm ghost" data-action="planning-list-create-cancel">Cancelar</button>
                <button type="submit" class="btn sm primary">Criar</button>
              </span>
            </form>`
          : h`<button type="button" class="list-tile list-tile-new" data-action="planning-list-create-mode">
              <span class="list-tile-icon" aria-hidden="true">${icon('plus', 18)}</span>
              <span class="list-tile-name">Nova lista</span>
            </button>`
      }</li>
    </ul>
  </div>`;
}
function listDetail(lists, activeName) {
  const index = lists.findIndex((list) => list.name === activeName);
  const list = lists[index];
  const color = simpleListColor(list, index);
  const items = listItemsOf(activeName).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const openItems = items.filter((task) => !task.done);
  const doneItems = items
    .filter((task) => task.done)
    .sort((a, b) => String(b.doneAt || '').localeCompare(String(a.doneAt || '')));
  const pct = items.length ? Math.round((doneItems.length / items.length) * 100) : 0;
  return h`<div class="list-detail" ${listTileStyle(list, index)} aria-label="${activeName}">
    <header class="list-detail-head">
      <button type="button" class="ibtn list-detail-back" data-action="planning-list-back"
        aria-label="Voltar para as listas" title="Voltar">${icon('chevLeft', 20)}</button>
      <span class="list-tile-icon" aria-hidden="true">${icon(simpleListIcon(activeName), 18)}</span>
      <h3 class="list-detail-title"><input class="list-title-input" type="text" value="${activeName}"
        maxlength="30" autocomplete="off" enterkeyhint="done" aria-label="Nome da lista"
        data-list-title-input data-name="${activeName}" data-keep-focused></h3>
      ${
        items.length
          ? h`<span class="list-ring" role="img" aria-label="${doneItems.length} de ${items.length} marcados"
              style="--pct:${pct}"><span>${doneItems.length}/${items.length}</span></span>`
          : ''
      }
      <details class="task-menu list-detail-menu">
              <summary class="ibtn task-menu-trigger" aria-label="Opções da lista ${activeName}"
                title="Opções da lista">${icon('more', 18)}</summary>
              <div class="task-menu-panel" role="group" aria-label="Opções da lista">
                <div class="list-color-picker" role="group" aria-label="Cor da lista">${SIMPLE_LIST_COLORS.map(
                  (option) => h`<button type="button" class="list-swatch" style="--sw:${option.value}"
                    aria-label="Cor ${option.label}" aria-pressed="${String(option.value === color)}"
                    data-action="planning-list-color" data-name="${activeName}"
                    data-color="${option.value}"></button>`,
                )}</div>
                <hr class="task-menu-sep">
                <button type="button" class="task-menu-item" data-action="planning-list-rename-focus">${icon(
                  'pencil',
                  15,
                )}<span>Renomear</span></button>
                ${
                  doneItems.length
                    ? h`<button type="button" class="task-menu-item" data-action="planning-list-reopen-completed"
                        data-name="${activeName}">${icon('undo', 15)}<span>Desmarcar todos</span></button>
                      <button type="button" class="task-menu-item" data-action="planning-list-clear-completed"
                        data-name="${activeName}">${icon('check', 15)}<span>Apagar marcados</span></button>`
                    : ''
                }
                ${
                  lists.length > 1
                    ? h`<hr class="task-menu-sep"><button type="button" class="task-menu-item is-danger"
                        data-action="planning-list-delete" data-name="${activeName}">${icon(
                          'trash',
                          15,
                        )}<span>Excluir lista</span></button>`
                    : ''
                }
              </div>
            </details>
    </header>

    <form class="list-add" data-form="planning-list-item" data-list="${activeName}">
      <label class="sr" for="planning-list-item-title">Adicionar itens em ${activeName}</label>
      <span class="list-add-icon" aria-hidden="true">${icon('plus', 16)}</span>
      <textarea id="planning-list-item-title" name="items" rows="1" maxlength="4000" data-autogrow
        data-enter-submit autocomplete="off" enterkeyhint="done" placeholder="Adicionar item"
        aria-describedby="planning-list-item-hint" required></textarea>
      <button type="submit" class="ibtn list-add-submit" aria-label="Adicionar"
        title="Adicionar">${icon('arrowUp', 18)}</button>
    </form>
    <p id="planning-list-item-hint" class="list-add-hint ${items.length ? 'sr' : ''}">Escreva e aperte Enter.
      Pode colar vários itens de uma vez, um por linha.</p>

    ${
      openItems.length
        ? h`<ul class="list-items" aria-label="Itens para marcar" data-list-sortable="${activeName}">${openItems.map((task) => listItemRow(task, lists))}</ul>`
        : items.length
          ? h`<p class="list-all-done"><span>${icon('check', 18)}</span>Tudo marcado nesta lista.</p>`
          : ''
    }
    ${
      doneItems.length
        ? h`<details class="list-done" ${ui.listDoneOpen === false ? '' : raw('open')} data-list-done>
            <summary>Marcados <span class="n">${doneItems.length}</span>${icon(
              'chevDown',
              16,
              'list-done-chev',
            )}</summary>
            <ul class="list-items">${doneItems.map((task) => listItemRow(task, lists))}</ul>
          </details>`
        : ''
    }
  </div>`;
}
export function taskListsHtml() {
  const lists = S.settings.lists || [];
  const names = lists.map((list) => list.name);
  if (names.length && !names.includes(ui.taskListName)) ui.taskListName = names[0];
  const activeName = names.length ? ui.taskListName : '';
  return h`<section class="lists-view ${ui.taskListOpen && activeName ? 'is-detail' : ''}"
    aria-label="Listas">
    ${listsIndex(lists, activeName)}
    ${activeName ? listDetail(lists, activeName) : ''}
  </section>`;
}
export function viewPlanejar() {
  if (!planningViewBundle) return '';
  const { renderGoogleCalendarPlanPanel, renderPlanningView, renderTaskCalendar } = planningViewBundle;
  return renderPlanningView({
    S,
    ui,
    filterOptions: FILTERS,
    allTags,
    areaPageTitle,
    plural,
    today,
    taskCalendar: () =>
      renderTaskCalendar({
        S,
        ui,
        weekStartDay,
        today,
        connectedGoogleCalendarAccounts,
        cap,
        ymLabel,
        taskRow,
        googleCalendarPlanPanel: () => renderGoogleCalendarPlanPanel(connectedGoogleCalendarAccounts()),
        agendaForMonth: calendarAgenda,
        calendarEventTaskKey,
      }),
    weeklyReviewView,
    taskListHtml,
    taskListsHtml,
  });
}

export function updateAnnualIdeaFilters() {
  const visibleIds = new Set(filterAnnualPlanIdeas(ui.annualIdeaCategory, ui.annualIdeaQuery).map((idea) => idea.id));
  document.querySelectorAll('[data-annual-idea]').forEach((card) => {
    card.hidden = !visibleIds.has(card.dataset.annualIdea);
  });
  document.querySelectorAll('[data-action="annual-idea-category"]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.category === ui.annualIdeaCategory));
  });
  const count = document.querySelector('[data-annual-ideas-count]');
  if (count) count.textContent = `${visibleIds.size} ${plural(visibleIds.size, 'ideia', 'ideias')}`;
  const empty = document.querySelector('.annual-ideas-empty');
  if (empty) empty.hidden = visibleIds.size > 0;
  const clear = document.querySelector('.annual-ideas-filter-status [data-action="annual-ideas-clear"]');
  if (clear)
    clear.hidden =
      visibleIds.size === 0 || (ui.annualIdeaCategory === 'all' && !String(ui.annualIdeaQuery || '').trim());
}
