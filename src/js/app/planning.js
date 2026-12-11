import { teachingEmptyState } from '../utils/empty-state.js';
import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { fullDayLabel, isoDay, today } from '../utils/dates.js';
import { renderWeekStrip, weekStripDays } from '../features/planning/week-strip.js';
import { groupListSections, splitListQuantity } from '../features/planning/list-sections.js';
import { filteredTasks as selectFilteredTasks } from '../features/planning/task-selection.js';
import { filterAnnualPlanIdeas } from '../features/planning/annual-plan.js';
import {
  SIMPLE_LIST_COLORS,
  SIMPLE_LIST_FOLDERS,
  SIMPLE_LIST_TEMPLATE_CATEGORIES,
  SIMPLE_LIST_TEMPLATES,
  simpleListColor,
  simpleListIcon,
  simpleListNameKey,
  simpleListPlaceholders,
  simpleListSuggestions,
} from '../features/planning/simple-lists.js';
import { norm, orderOf, plural } from './core.js';
import { cyclePhasesOutside } from './cycle-outside.js';
import { calendarAgenda, ymLabel } from './finance-view.js';
import {
  calendarEventsOn,
  calendarEventTaskKey,
  calendarEventsList,
  connectedGoogleCalendarAccounts,
  googleCalendarLoading,
  todayCalendarEvents,
} from './google-agenda.js';
import { taskRow } from './render.js';
import { ownedShareLine, sharedListsAvailable, sharedListsView } from './shared-lists.js';
import { areaEmpty, areaPageTitle, cap } from './shell.js';
import { allTags, plannedTasks, planningViewBundle, S, ui, weekStartDay } from './state.js';
import { myDayBanner, myDayView } from './my-day.js';
import { reviewView } from './review-period.js';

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
// Dia escolhido na faixa da semana: tudo o que há nele (eventos da agenda, contas e ciclo, tarefas), no mesmo
// título e cartão de "Hoje". "Ver no calendário" abre este dia no Calendário.
function planDayHtml(day) {
  const tdy = today();
  const tasks = plannedTasks()
    .filter((task) => task.dueDate === day && !String(task.groupId || '').startsWith('google-calendar:'))
    .sort((a, b) => Number(a.done) - Number(b.done) || String(a.time || '99').localeCompare(String(b.time || '99')));
  const events = calendarEventsOn(day, { respectFilters: false });
  const agenda = calendarAgenda(day.slice(0, 7))[day] || [];
  const loading = !events.length && googleCalendarLoading();
  const empty = !tasks.length && !events.length && !agenda.length;
  const title = day === tdy ? 'Hoje' : fullDayLabel(day, tdy);
  return h`<section class="grp plan-grp plan-day-list" aria-labelledby="plan-day-title"><div
    class="screen-sec plan-grp-head"><h2 id="plan-day-title" class="gh">${title}</h2><button type="button"
    class="screen-sec-link" data-action="plan-day-calendar" data-v="${day}">Ver no calendário</button></div><div
    class="card plan-grp-card">${events.length ? calendarEventsList(events) : ''}${
      agenda.length
        ? h`<ul class="agenda-day-list plan-day-agenda">${agenda.map(
            (item) =>
              h`<li class="agenda-${item.kind}"><span class="agenda-day-icon">${icon(
                item.kind === 'cycle' ? 'heart' : 'wallet',
                16,
              )}</span><span class="grow">${item.label}</span>${item.amount ? h`<b>${item.amount}</b>` : ''}</li>`,
          )}</ul>`
        : ''
    }${tasks.length ? h`<ul class="list">${tasks.map((task) => taskRow(task, false, false, { hideTodayBadge: day === tdy }))}</ul>` : ''}${
      empty
        ? h`<p class="plan-day-empty" role="status">${loading ? 'Carregando a agenda deste dia…' : 'Nada marcado para este dia.'}</p>`
        : ''
    }<button type="button" class="plan-day-add" data-action="task-new" data-due="${day}">${icon('plus', 16)}Adicionar tarefa neste dia</button></div></section>`;
}
export function taskListHtml() {
  if (ui.planDay) return planDayHtml(ui.planDay);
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
    // Sem nenhuma tarefa e sem filtro: a tela ensina com exemplos que abrem o "+" já preenchido.
    if (!hasTasks && !hasFilters) {
      return teachingEmptyState({
        title: 'Anote o que precisa fazer',
        text: 'Escreva do seu jeito. Dia e hora no texto já viram data.',
        examples: ['dentista amanhã 14h', 'pagar boleto sexta', 'ligar para a mãe'].map((label) => ({
          label,
          action: 'capture-open-with',
          data: { v: label },
        })),
        button: { label: 'Criar minha primeira tarefa', action: 'task-new' },
        iconName: 'calendarCheck',
      });
    }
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
    // Tarefas sem data ficam em "Algum dia", no fim; não aparecem no Início.
    ['Algum dia', 'someday', (t) => !t.done && !t.dueDate],
    ['Concluídas', '', (t) => t.done && (t.doneAt ? isoDay(t.doneAt) === tdy : t.dueDate === tdy)],
  ];
  return h`<div class="task-results-groups">${G.map(([l, c, fn]) => {
    const it = r.filter(fn);
    const totalInGroup = all.filter(fn).length;
    const ev = l === 'Hoje' ? events : [];
    return it.length || ev.length
      ? h`<section class="grp plan-grp"><div class="screen-sec plan-grp-head"><h2 class="gh ${c}">${l}</h2><span
        class="screen-sec-note n">${totalInGroup + ev.length}</span></div><div class="card plan-grp-card">${l === 'Atrasadas' ? overdueActionBar(totalInGroup, false) : ''}${ev.length ? calendarEventsList(ev) : ''}${
          it.length
            ? h`<ul
        class="list">${it.map((task) => taskRow(task, false, false, { hideTodayBadge: l === 'Hoje' }))}</ul>`
            : ''
        }</div></section>`
      : '';
  })}</div>${more}`;
}
function listItemsOf(name) {
  return S.tasks.filter((task) => task.list === name);
}
function listItemRow(task, lists) {
  const others = lists.filter((list) => list.name !== task.list);
  const starred = task.priority === 'alta';
  const notePlaceholder = simpleListPlaceholders(task.list).note;
  // Quantidade separada do texto ("queijo 300g"): fica num campo curto à direita.
  const { name, qty } = splitListQuantity(task.title);
  return h`<li class="list-item ${task.done ? 'done' : ''} ${starred ? 'is-starred' : ''}" data-k="${task.id}" data-id="${task.id}">
    <button type="button" class="list-check" role="checkbox" aria-checked="${String(task.done)}"
      aria-label="${task.done ? 'Desmarcar' : 'Marcar'}: ${task.title}" data-action="toggle"
      data-id="${task.id}"><span>${icon('check', 13)}</span></button>
    <div class="list-item-body">
      <div class="list-item-title-row">
        ${starred ? h`<span class="list-item-star" title="Em destaque" aria-label="Em destaque">${icon('sparkles', 13)}</span>` : ''}
        <textarea class="list-item-input" rows="1" maxlength="120" autocomplete="off" enterkeyhint="done"
          aria-label="Item: ${task.title}" data-list-item-field="title" data-id="${task.id}" data-autogrow
          data-keep-focused>${name}</textarea>
        <input class="list-item-qty${qty ? '' : ' is-empty'}" type="text" value="${qty}" maxlength="16" autocomplete="off"
          enterkeyhint="done" placeholder="qtd." aria-label="Quantidade de ${name}" data-list-item-field="qty"
          data-id="${task.id}" data-keep-focused>
      </div>
      <input class="list-item-note" type="text" value="${task.notes || ''}" maxlength="80" autocomplete="off"
        enterkeyhint="done" placeholder="${notePlaceholder}" aria-label="Observação de ${task.title}"
        data-list-item-field="notes" data-id="${task.id}" data-keep-focused>
    </div>
    <details class="task-menu list-item-menu">
      <summary class="ibtn task-menu-trigger" aria-label="Opções de ${task.title}" title="Opções">${icon(
        'more',
        17,
      )}</summary>
      <div class="task-menu-panel" role="group" aria-label="Opções do item">
        <button type="button" class="task-menu-item" data-action="planning-list-item-star"
          data-id="${task.id}">${icon('sparkles', 15)}<span>${starred ? 'Remover destaque' : 'Destacar item'}</span></button>
        <button type="button" class="task-menu-item" data-action="planning-list-item-to-task"
          data-id="${task.id}">${icon('calendarCheck', 15)}<span>Enviar para Tarefas</span></button>
        <hr class="task-menu-sep">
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
  const preview = open.slice(0, 2);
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
    <span class="list-tile-icon" aria-hidden="true">${icon(simpleListIcon(list.name), 16)}</span>
    <span class="list-tile-copy">
      <span class="list-tile-name">${list.name}</span>
      <span class="list-tile-preview" aria-hidden="true">${
        preview.length
          ? h`${preview.map((task) => h`<span>${task.title}</span>`)}${
              open.length > preview.length ? h`<span class="more">+${open.length - preview.length}</span>` : ''
            }`
          : h`<span class="muted-line">${items.length ? 'Tudo marcado' : 'Vazia'}</span>`
      }</span>
    </span>
    ${
      items.length
        ? h`<span class="list-tile-count" aria-hidden="true">${open.length ? open.length : icon('check', 13)}</span>`
        : ''
    }
  </button></li>`;
}
function listsIndex(lists, activeName) {
  const hasFolders = lists.some((list) => Boolean(list.folder));
  const groups = [];
  if (hasFolders) {
    const byFolder = new Map();
    lists.forEach((list, idx) => {
      const key = list.folder || 'Geral';
      if (!byFolder.has(key)) byFolder.set(key, []);
      byFolder.get(key).push({ list, idx });
    });
    byFolder.forEach((entries, label) => groups.push({ label, entries }));
  } else {
    groups.push({ label: 'Suas listas', entries: lists.map((list, idx) => ({ list, idx })) });
  }
  return h`<aside class="lists-index" aria-label="Suas listas">
    ${groups.map(
      (group) => h`<div class="lists-rail-group">
        <p class="lists-rail-label">${group.label}</p>
        <ul class="list-tiles list-switcher">
          ${group.entries.map(({ list, idx }) => listTile(list, idx, activeName))}
        </ul>
      </div>`,
    )}
    <div class="list-tile-new-item">
      <button type="button" class="list-tile list-tile-new" data-action="planning-list-create-mode">
        <span class="list-tile-icon" aria-hidden="true">${icon('plus', 16)}</span>
        <span class="list-tile-copy"><span class="list-tile-name">Nova lista</span></span>
      </button>
    </div>
  </aside>`;
}
function listCreateCard() {
  return h`<form id="planning-list-create" class="list-create-card" data-form="planning-list-create">
    <div class="list-create-head">
      <label class="list-create-title" for="planning-new-list">Nova lista</label>
      <button type="button" class="ibtn list-create-close" data-action="planning-list-create-cancel"
        aria-label="Cancelar nova lista" title="Fechar">${icon('close', 18)}</button>
    </div>
    <div class="list-create-row">
      <input id="planning-new-list" name="name" type="text" maxlength="30"
        autocomplete="off" placeholder="Ex.: Livros de verão, Desejos, Feira…" enterkeyhint="done" required>
      <label class="list-create-folder-field"><span class="sr">Pasta</span><select name="folder" aria-label="Pasta opcional">
        <option value="">Sem pasta</option>
        ${SIMPLE_LIST_FOLDERS.map((folder) => h`<option value="${folder}">${folder}</option>`)}
      </select></label>
      <button type="submit" class="btn sm primary">Criar</button>
    </div>
    <p class="list-create-foot">
      <span>Prefere começar de algo pronto?</span>
      <button type="button" class="link-btn" data-action="planning-lists-tab" data-tab="modelos">Ver modelos prontos</button>
    </p>
  </form>`;
}
function templateCard(tpl, existing) {
  const exists = existing.has(simpleListNameKey(tpl.name));
  const open = ui.listTemplateOpen === tpl.id;
  const count = `${tpl.items.length} ${plural(tpl.items.length, 'item', 'itens')}`;
  // Cartão compacto em grade; os itens e o botão de usar aparecem só ao tocar, para caberem vários modelos na tela.
  return h`<article class="list-template-card${open ? ' is-open' : ''}" style="--list-c:${tpl.color}">
    <button type="button" class="list-template-toggle" data-action="planning-list-template-preview"
      data-template="${tpl.id}" aria-expanded="${String(open)}" aria-controls="list-template-${tpl.id}">
      <span class="list-template-icon" aria-hidden="true">${icon(simpleListIcon(tpl.name), 17)}</span>
      <span class="list-template-card-title">
        <span class="list-template-name">${tpl.name}</span>
        <span class="list-template-card-meta">${exists ? 'Já está nas suas listas' : `${tpl.folder} · ${count}`}</span>
      </span>
    </button>
    ${
      open
        ? h`<div class="list-template-detail" id="list-template-${tpl.id}">
          <ul class="list-template-preview" aria-label="Itens incluídos">
            ${tpl.items.map((item) => h`<li>${item}</li>`)}
          </ul>
          <div class="list-template-card-foot">
            <button type="button" class="btn back" data-action="planning-list-template-preview"
              data-template="${tpl.id}">Fechar</button>
            <button type="button" class="btn ${exists ? 'back' : 'primary'}" data-action="planning-list-template"
              data-template="${tpl.id}">${exists ? 'Abrir lista' : `Usar modelo (${count})`}</button>
          </div>
        </div>`
        : ''
    }
  </article>`;
}
function listsTemplatesView(lists) {
  const existing = new Set(lists.map((list) => simpleListNameKey(list.name)));
  const activeCat = ui.listTemplateCategory || 'all';
  const templates =
    activeCat === 'all' ? SIMPLE_LIST_TEMPLATES : SIMPLE_LIST_TEMPLATES.filter((tpl) => tpl.category === activeCat);
  return h`<section class="lists-templates-view" id="list-templates-gallery" aria-label="Modelos prontos de listas">
    <div class="lists-templates-bar">
      <div class="chips" role="group" aria-label="Filtrar modelos por tema">
        ${SIMPLE_LIST_TEMPLATE_CATEGORIES.map(
          (cat) => h`<button type="button" class="chip" data-action="planning-list-template-category"
            data-category="${cat.id}" aria-pressed="${String(activeCat === cat.id)}">${cat.label}</button>`,
        )}
      </div>
    </div>
    <div class="list-template-cards">
      ${templates.map((tpl) => templateCard(tpl, existing))}
    </div>
  </section>`;
}
function listsEmptyState(lists) {
  const existing = new Set(lists.map((list) => simpleListNameKey(list.name)));
  const featuredIds = new Set(['livros', 'mercado', 'viagem']);
  const featured = SIMPLE_LIST_TEMPLATES.filter((tpl) => featuredIds.has(tpl.id));
  return h`<div class="lists-empty-stack">
    <section class="card lists-empty-card">
      <div class="lists-empty-head">
        <span class="lists-empty-icon" aria-hidden="true">${icon('note', 24)}</span>
        <div class="lists-empty-copy">
          <h2>Sua primeira lista começa aqui</h2>
          <p>Guarde livros, filmes, lugares, desejos, viagens, mercado ou ideias — tudo separado das suas tarefas.</p>
        </div>
        <div class="lists-empty-actions">
          <button type="button" class="btn sm primary" data-action="planning-list-create-mode">${icon(
            'plus',
            16,
          )}Criar lista</button>
        </div>
      </div>
    </section>
    <div class="lists-featured-section">
      <div class="lists-featured-head">
        <h3>Comece em um toque</h3>
        <button type="button" class="btn sm ghost" data-action="planning-lists-tab" data-tab="modelos">Ver todos os ${SIMPLE_LIST_TEMPLATES.length} modelos</button>
      </div>
      <div class="list-template-cards">
        ${featured.map((tpl) => templateCard(tpl, existing))}
      </div>
    </div>
  </div>`;
}
export function listItemsBodyHtml(activeName) {
  const lists = S.settings.lists || [];
  const items = listItemsOf(activeName).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const needle = norm(ui.listQuery || '');
  const filterStarred = ui.listFilter === 'starred';
  const filtered = items.filter((task) => {
    if (filterStarred && task.priority !== 'alta') return false;
    if (!needle) return true;
    return norm(task.title).includes(needle) || norm(task.notes || '').includes(needle);
  });
  const openItems = filtered.filter((task) => !task.done);
  const doneItems = filtered
    .filter((task) => task.done)
    .sort((a, b) => String(b.doneAt || '').localeCompare(String(a.doneAt || '')));
  const suggestions = items.length ? [] : simpleListSuggestions(activeName);
  const hasFilter = Boolean(needle || filterStarred);

  if (!items.length) {
    return h`<div class="list-suggestions" aria-label="Sugestões para começar">
      <p class="list-suggestions-label">Toque para adicionar rápido</p>
      <div class="list-suggestions-chips">
        ${suggestions.map(
          (suggestion) => h`<button type="button" class="chip list-suggestion-chip"
            data-action="planning-list-suggest-add" data-list="${activeName}"
            data-item="${suggestion}">${icon('plus', 14)}<span>${suggestion}</span></button>`,
        )}
      </div>
      ${
        ui.creatingTaskList
          ? ''
          : h`<button type="button" class="btn ghost sm list-templates-trigger"
              data-action="planning-lists-tab" data-tab="modelos">${icon('sparkles', 15)}<span>Explorar modelos prontos</span></button>`
      }
    </div>`;
  }
  if (hasFilter && !filtered.length) {
    return h`<div class="list-empty-filter">
      <p class="small muted">Nenhum item encontrado com esse filtro.</p>
      <button type="button" class="btn ghost sm" data-action="planning-list-search-clear">Mostrar todos os itens</button>
    </div>`;
  }
  // Lista de compras ganha seções automáticas pelo nome do item (Hortifrúti, Padaria...).
  const sections = hasFilter ? null : groupListSections(openItems);
  return h`${
    openItems.length
      ? sections
        ? h`<div class="list-sections">${sections.map(
            (group) => h`<section class="list-section"><h4 class="list-section-title">${group.section}</h4><ul
              class="list-items" aria-label="${group.section}">${group.items.map((task) => listItemRow(task, lists))}</ul></section>`,
          )}</div>`
        : h`<ul class="list-items" aria-label="Itens para marcar" data-list-sortable="${activeName}">${openItems.map((task) => listItemRow(task, lists))}</ul>`
      : h`<p class="list-all-done"><span>${icon('check', 18)}</span>Tudo marcado nesta lista.</p>`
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
          <button type="button" class="btn ghost sm list-clear-done" data-action="planning-list-clear-completed"
            data-name="${activeName}">${icon('trash', 15)}Limpar feitos</button>
        </details>`
      : ''
  }`;
}
function listDetail(lists, activeName) {
  const index = lists.findIndex((list) => list.name === activeName);
  const list = lists[index];
  const color = simpleListColor(list, index);
  const items = listItemsOf(activeName).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const doneItems = items.filter((task) => task.done);
  const starredCount = items.filter((task) => task.priority === 'alta').length;
  const pct = items.length ? Math.round((doneItems.length / items.length) * 100) : 0;
  const placeholders = simpleListPlaceholders(activeName);
  const showToolbar = items.length >= 5 || starredCount > 0 || Boolean(ui.listQuery);
  return h`<div class="list-detail" ${listTileStyle(list, index)} aria-label="${activeName}">
    <header class="list-detail-head">
      <span class="list-detail-icon" aria-hidden="true">${icon(simpleListIcon(activeName), 18)}</span>
      <div class="list-detail-heading">
        <h3 class="list-detail-title"><input class="list-title-input" type="text" value="${activeName}"
          maxlength="30" autocomplete="off" enterkeyhint="done" aria-label="Nome da lista"
          data-list-title-input data-name="${activeName}" data-keep-focused></h3>
        ${list.folder ? h`<span class="list-folder-tag">${icon('folder', 12)}<span>${list.folder}</span></span>` : ''}
        ${sharedListsAvailable() ? ownedShareLine(activeName) : ''}
      </div>
      ${
        items.length
          ? h`<span class="list-progress-count" aria-label="${doneItems.length} de ${items.length} marcados">${
              doneItems.length
            }/${items.length}</span>
            <button type="button" class="btn ghost sm list-copy-btn" data-action="planning-list-copy"
              data-name="${activeName}" aria-label="Copiar lista ${activeName}" title="Copiar para WhatsApp">${icon(
                'copy',
                15,
              )}<span class="list-copy-label">Copiar</span></button>`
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
          <p class="task-menu-label">Pasta</p>
          <div class="list-menu-folders" role="group" aria-label="Pasta da lista">
            ${SIMPLE_LIST_FOLDERS.map(
              (folder) => h`<button type="button" class="list-menu-folder-chip" data-action="planning-list-set-folder"
                data-name="${activeName}" data-folder="${folder}"
                aria-pressed="${String(list.folder === folder)}">${folder}</button>`,
            )}
            ${
              list.folder
                ? h`<button type="button" class="list-menu-folder-chip" data-action="planning-list-set-folder"
                    data-name="${activeName}" data-folder="">Sem pasta</button>`
                : ''
            }
          </div>
          <hr class="task-menu-sep">
          <button type="button" class="task-menu-item" data-action="planning-list-rename-focus">${icon(
            'pencil',
            15,
          )}<span>Renomear</span></button>
          ${
            index > 0
              ? h`<button type="button" class="task-menu-item" data-action="planning-list-pin"
                  data-name="${activeName}">${icon('arrowUp', 15)}<span>Fixar no topo</span></button>`
              : ''
          }
          ${
            sharedListsAvailable()
              ? h`<button type="button" class="task-menu-item" data-action="list-share-open"
                  data-name="${activeName}">${icon('user', 15)}<span>Compartilhar</span></button>`
              : ''
          }
          <button type="button" class="task-menu-item" data-action="planning-list-duplicate"
            data-name="${activeName}">${icon('copy', 15)}<span>Duplicar lista</span></button>
          ${
            items.length
              ? h`<button type="button" class="task-menu-item" data-action="planning-list-copy"
                  data-name="${activeName}">${icon('list', 15)}<span>Copiar texto</span></button>`
              : ''
          }
          ${
            doneItems.length
              ? h`<button type="button" class="task-menu-item" data-action="planning-list-reopen-completed"
                  data-name="${activeName}">${icon('undo', 15)}<span>Desmarcar todos</span></button>
                <button type="button" class="task-menu-item" data-action="planning-list-clear-completed"
                  data-name="${activeName}">${icon('check', 15)}<span>Apagar marcados</span></button>`
              : ''
          }
          <hr class="task-menu-sep"><button type="button" class="task-menu-item is-danger"
            data-action="planning-list-delete" data-name="${activeName}">${icon(
              'trash',
              15,
            )}<span>Excluir lista</span></button>
        </div>
      </details>
      ${
        items.length
          ? h`<span class="list-progress-track" aria-hidden="true"><span class="list-progress-fill" style="width:${pct}%"></span></span>`
          : ''
      }
    </header>

    <form class="list-add" data-form="planning-list-item" data-list="${activeName}">
      <label class="sr" for="planning-list-item-title">Adicionar itens em ${activeName}</label>
      <span class="list-add-icon" aria-hidden="true">${icon('plus', 16)}</span>
      <textarea id="planning-list-item-title" name="items" rows="1" maxlength="4000" data-autogrow
        data-enter-submit autocomplete="off" enterkeyhint="done" placeholder="${placeholders.add}"
        aria-describedby="planning-list-item-hint" required></textarea>
      <button type="submit" class="ibtn list-add-submit" aria-label="Adicionar"
        title="Adicionar">${icon('arrowUp', 18)}</button>
    </form>
    <p id="planning-list-item-hint" class="list-add-hint ${items.length ? 'sr' : ''}">Escreva e aperte Enter.
      Você também pode colar uma lista inteira de uma vez.</p>

    ${
      showToolbar
        ? h`<div class="list-detail-toolbar">
            <label class="search list-search-field"><span class="sr">Buscar nesta lista</span>${icon('search', 16)}<input
              type="search" data-input="list-search" data-keep value="${ui.listQuery || ''}"
              placeholder="Buscar em ${activeName}…"></label>
            ${
              starredCount
                ? h`<div class="list-filter-pills" role="group" aria-label="Filtrar itens">
                    <button type="button" class="list-folder-chip" data-action="planning-list-filter"
                      data-filter="all" aria-pressed="${String(ui.listFilter !== 'starred')}">Todos</button>
                    <button type="button" class="list-folder-chip" data-action="planning-list-filter"
                      data-filter="starred" aria-pressed="${String(ui.listFilter === 'starred')}">${icon('sparkles', 12)}<span>Destaques (${starredCount})</span></button>
                  </div>`
                : ''
            }
          </div>`
        : ''
    }

    <div id="list-items-body">${listItemsBodyHtml(activeName)}</div>
  </div>`;
}
export function taskListsHtml() {
  const lists = S.settings.lists || [];
  const shareOn = sharedListsAvailable();
  const activeTab =
    ui.listsTab === 'modelos' ? 'modelos' : ui.listsTab === 'compartilhadas' && shareOn ? 'compartilhadas' : 'minhas';
  const names = lists.map((list) => list.name);
  if (names.length && !names.includes(ui.taskListName)) ui.taskListName = names[0];
  if (!names.length) ui.taskListName = '';
  const activeName = ui.taskListName;
  const subnav = h`<div class="lists-subnav" role="group" aria-label="Visão de Listas">
    <button type="button" class="chip" data-action="planning-lists-tab" data-tab="minhas"
      aria-pressed="${String(activeTab === 'minhas')}">${icon('list', 15)}<span>Minhas listas</span>${
        lists.length ? h`<span class="lists-tab-count">${lists.length}</span>` : ''
      }</button>
    <button type="button" class="chip" data-action="planning-lists-tab" data-tab="modelos"
      aria-pressed="${String(activeTab === 'modelos')}">${icon('sparkles', 15)}<span>Modelos prontos</span></button>
    ${
      shareOn
        ? h`<button type="button" class="chip" data-action="planning-lists-tab" data-tab="compartilhadas"
      aria-pressed="${String(activeTab === 'compartilhadas')}">${icon('user', 15)}<span>Compartilhadas</span>${
        ui.sharedLists?.memberOf?.length
          ? h`<span class="lists-tab-count">${ui.sharedLists.memberOf.length}</span>`
          : ''
      }</button>`
        : ''
    }
  </div>`;
  if (activeTab === 'compartilhadas') {
    return h`<div class="lists-page-section">${subnav}${sharedListsView()}</div>`;
  }
  if (activeTab === 'modelos') {
    return h`<div class="lists-page-section">${subnav}${listsTemplatesView(lists)}</div>`;
  }
  if (!names.length) {
    return h`<div class="lists-page-section">${subnav}<section class="lists-view is-empty" aria-label="Minhas listas">
      <div class="lists-workspace">
        ${ui.creatingTaskList ? listCreateCard() : listsEmptyState(lists)}
      </div>
    </section></div>`;
  }
  return h`<div class="lists-page-section">${subnav}<section class="lists-view" aria-label="Minhas listas">
    ${listsIndex(lists, activeName)}
    <div class="lists-workspace">
      ${ui.creatingTaskList ? listCreateCard() : ''}
      ${activeName ? listDetail(lists, activeName) : ''}
    </div>
  </section></div>`;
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
        googleCalendarPlanPanel: () =>
          renderGoogleCalendarPlanPanel(connectedGoogleCalendarAccounts(), {
            restoring: Boolean(ui.googleCalendar.restoring),
            restoreFailed: Boolean(ui.googleCalendar.restoreFailed),
          }),
        agendaForMonth: calendarAgenda,
        calendarEventTaskKey,
      }),
    weeklyReviewView: reviewView,
    taskListHtml,
    taskListsHtml,
    myDayView,
    myDayBanner,
    weekStrip: () =>
      renderWeekStrip(
        weekStripDays({
          tasks: plannedTasks(),
          anchor: ui.planWeek || today(),
          today: today(),
          weekStart: weekStartDay(),
          phaseOf: cyclePhasesOutside()?.phaseOf,
        }),
        ui.planDay,
      ),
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
