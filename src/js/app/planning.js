import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { DIAS, pk, today } from '../utils/dates.js';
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
import { calendarAgenda, ymLabel } from './finance-view.js';
import {
  calendarEventRow,
  calendarEventsOn,
  calendarEventTaskKey,
  googleCalendarRestoring,
  connectedGoogleCalendarAccounts,
} from './google-agenda.js';
import { taskRow } from './render.js';
import { ownedShareLine, sharedListsAvailable, sharedListsView } from './shared-lists.js';
import { cap } from './shell.js';
import { plannedTasks, planningViewBundle, S, ui, weekStartDay } from './state.js';
import { dayModel } from './my-day.js';
import { reviewView } from './review-period.js';
import { DEFAULT_DURATION, durationLabel, fitSlot, toTime } from '../features/planning/day-blocks.js';
import {
  CAPTURE_SOMEDAY,
  dayItemCounts,
  dayItems,
  dayLoad,
  normalizePlanCapture,
  weekDayStats,
} from '../features/planning/day-items.js';
import { dayWeather } from '../features/planning/day-weather.js';
import { weekDays } from '../features/planning/week.js';
import { focusTask } from '../features/planning/day-focus.js';
import { repeatLabel, repeatRuleLabel } from '../features/planning/recurrence.js';
import { taskIconKey } from '../features/planning/task-icons.js';

// ---------- Hoje (protótipo "Dia em foco") ----------
// Ordem exata na aba Hoje: busca (oculta), semana em selos, tempo do dia, captura,
// foco + timer, filtro, listas. A busca completa é a Parte 6.

// Paginação das listas longas (tarefas e movimentações): 10 por vez, com "mostrar mais".
// O Hoje novo não pagina (os dias são pequenos), mas Finanças usa para as movimentações.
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

function taskExtras() {
  return S.settings?.prefs?.taskExtras || {};
}

// Tudo o que o Hoje precisa num só lugar: itens do dia (tarefas + eventos da Agenda,
// o mesmo conjunto da lista e dos contadores), semana, foco, captura e tempo do dia.
export function planTodayData() {
  const todayKey = today();
  const day = ui.planDay || todayKey;
  const extras = taskExtras();
  const tasks = plannedTasks();
  const events = calendarEventsOn(day, { respectFilters: false });
  const items = dayItems({ tasks, events, day, extras });
  const counts = dayItemCounts(items);
  const load = dayLoad(items);
  const week = weekDays(day, weekStartDay()).map((weekDay) =>
    weekDayStats({
      tasks,
      events: calendarEventsOn(weekDay, { respectFilters: false }),
      day: weekDay,
      extras,
    }),
  );
  const focus = focusTask(tasks, S.settings.prefs.dayFocus, day);
  const focusDuration = (focus && items.find((item) => item.id === focus.id)?.duration) || DEFAULT_DURATION;
  const capture = normalizePlanCapture(ui.planCapture, day);
  // Hora sugerida = próximo respiro livre do dia (encaixe existente). Sem respiro que
  // caiba, fica vazia. Só vale enquanto a pessoa não digitou a hora dela.
  if (capture.day !== CAPTURE_SOMEDAY && capture.withTime && !capture.timeTouched && !capture.time) {
    const suggested = fitSlot(dayModel(capture.day).slots, capture.duration);
    if (suggested !== null) capture.time = toTime(suggested);
  }
  ui.planCapture = capture;
  return {
    day,
    todayKey,
    items,
    counts,
    load,
    week,
    weekendSelected: [0, 6].includes(pk(day).getDay()),
    focus,
    focusDuration,
    capture,
    weather: dayWeather(day),
  };
}

// ---------- Semana em mini-sóis ----------
// Faixa da semana do protótipo: nome do dia, número e mini-arco de progresso
// (feitas/todas do dia). Tocar escolhe o dia; as contagens completas vão no aria-label.
function planWeekSealsHtml(data) {
  const { week, day, todayKey } = data;
  return h`<section class="plan-week-seals week-strip" aria-label="Semana">
    ${week.map((stat) => {
      const date = pk(stat.day);
      const pct = stat.total > 0 ? Math.min(100, Math.round((stat.done / stat.total) * 100)) : 0;
      const countNoun = stat.total === 1 ? 'coisa' : 'coisas';
      const weekday = DIAS[date.getDay()];
      return h`<button type="button" class="plan-week-seal day-pill${stat.day === todayKey ? ' is-today' : ''}${
        stat.day === day ? ' is-selected' : ''
      }"
        data-action="plan-day" data-v="${stat.day}" aria-pressed="${String(stat.day === day)}"
        aria-label="${weekday}, ${date.getDate()}: ${stat.total} ${countNoun}, ${stat.done} ${
          stat.done === 1 ? 'feita' : 'feitas'
        }, carga ${durationLabel(stat.load) || '0 min'}${stat.weekend ? ', fim de semana, sem teto' : ''}">
        <span aria-hidden="true">${weekday.charAt(0).toUpperCase() + weekday.slice(1)}</span>
        <span class="d-num num" aria-hidden="true">${date.getDate()}</span>
        <svg class="${stat.total ? '' : 'is-empty'}" width="24" height="14" viewBox="0 0 24 14" aria-hidden="true"><path d="M3 12 A 9 9 0 0 1 21 12" fill="none" class="day-pill-track"/>${
          pct > 0
            ? raw(
                `<path d="M3 12 A 9 9 0 0 1 21 12" fill="none" class="day-pill-fill" pathLength="100" stroke-dasharray="${pct} 100"/>`,
              )
            : ''
        }</svg>
      </button>`;
    })}
  </section>`;
}

function planDayListSection({ id, title, items, empty, collapsed = false }) {
  const rows = items.map((item) =>
    item.kind === 'event' ? calendarEventRow(item.event) : taskRow(item.task, false, false, { hideTodayBadge: true }),
  );
  // As feitas ficam recolhidas, como no Hoje.
  if (collapsed)
    return h`<details class="plan-day-list plan-day-done" id="d-plan-done" ${ui.openDetails['plan-done'] ? raw('open') : ''}>
    <summary class="plan-day-list-head"><h3 id="${id}">${title} (${items.length})</h3>${icon('chevDown', 16)}</summary>
    <ul class="list">${rows}</ul>
  </details>`;
  return h`<section class="plan-day-list" aria-labelledby="${id}">
    <div class="plan-day-list-head"><h3 id="${id}">${title}</h3><span
      class="plan-day-list-count">${items.length}</span></div>
    ${items.length ? h`<ul class="list">${rows}</ul>` : h`<p class="plan-day-list-empty" role="status">${empty}</p>`}
  </section>`;
}

export function taskListHtml(data = null) {
  const d = data || planTodayData();
  const q = norm((ui.filters.q || '').trim());
  const items = q
    ? d.items.filter((item) => {
        if (norm(item.title).includes(q)) return true;
        const task = item.task;
        if (!task) return false;
        return norm(task.notes || '').includes(q) || (task.tags || []).some((tag) => norm(tag).includes(q));
      })
    : d.items;
  const filter = ui.planDayFilter || '';
  const timed = items.filter((item) => item.time && !item.done);
  const untimed = items.filter((item) => !item.time && !item.done);
  const done = items.filter((item) => item.done);
  // Só os grupos com algo aparecem; sem nada no dia, um vazio só, apontando para o "+".
  const sections = [
    ['plan-list-timed', 'Com hora', timed, 'timed'],
    ['plan-list-untimed', 'Sem hora', untimed, 'untimed'],
    ['plan-list-done', 'Feitas', done, 'done'],
  ].filter(([, , list, key]) => list.length && (!filter || filter === key));
  if (!sections.length)
    return h`<p class="plan-day-list-empty card" role="status">Nada marcado para este dia. Toque no + para adicionar.</p>`;
  return h`${sections.map(([id, title, list]) => planDayListSection({ id, title, items: list, empty: '', collapsed: !filter && id === 'plan-list-done' }))}`;
}

// Um dia (protótipo): as coisas sem data, em lista limpa.
export function planSomedayHtml() {
  const tasks = plannedTasks().filter((task) => !task.done && !task.dueDate);
  return h`<section class="card list plan-someday-list" aria-label="Um dia: coisas sem data">
    ${
      tasks.length
        ? h`<ul class="plan-someday-rows">${tasks.map(
            (
              task,
            ) => h`<li class="row plan-someday-row" data-k="${task.id}"><span class="dot sm" style="--bg:var(--terracota)" aria-hidden="true">${icon(
              taskIconKey(task.icon) || 'lightbulb',
              14,
            )}</span><button type="button" class="row-body" data-action="edit-task" data-id="${task.id}"><span
              class="row-title">${task.title}</span><span class="row-sub">Sem data${
                task.groupTitle ? ` · ${task.groupTitle}` : ''
              }</span></button><button type="button" class="check-circle" style="--c:var(--terracota)" role="checkbox"
              aria-checked="false" aria-label="Concluir: ${task.title}" data-action="toggle" data-id="${task.id}"></button></li>`,
          )}</ul>`
        : h`<p class="plan-someday-empty" role="status">Nada por aqui. Coisas sem data aparecem neste espaço.</p>`
    }
  </section>`;
}

// Rotinas (protótipo): tarefas recorrentes abertas, com o ritmo de cada uma.
export function planRoutinesHtml() {
  const tasks = plannedTasks().filter((task) => !task.done && task.repeat && task.repeat !== 'none');
  return h`<section class="card list plan-routines-list" aria-label="Rotinas">
    ${
      tasks.length
        ? h`<ul class="plan-routines-rows">${tasks.map(
            (
              task,
            ) => h`<li class="row plan-routine-row" data-k="${task.id}"><span class="dot sm" style="--bg:var(--terracota)" aria-hidden="true">${icon(
              'repeat',
              14,
            )}</span><button type="button" class="row-body" data-action="edit-task" data-id="${task.id}"><span
              class="row-title">${task.title}</span><span class="row-sub">${
                repeatRuleLabel(task.repeatRule) || repeatLabel(task.repeat, task.dueDate) || ''
              }${task.time ? ` · ${task.time.replace(':', 'h')}` : ''}</span></button></li>`,
          )}</ul>`
        : h`<p class="plan-routines-empty" role="status">Nenhuma rotina ainda. Tarefas que se repetem aparecem aqui.</p>`
    }
  </section>`;
}

export function planTodayPanelHtml(data) {
  // Direção A: a semana em faixa e a lista do dia (com hora, sem hora, feitas). O foco, o timer e
  // o campo de adicionar saíram: adicionar fica no "+" da barra de baixo.
  return h`${planWeekSealsHtml(data)}<div id="task-results" aria-live="polite" tabindex="-1">${taskListHtml(
    data,
  )}</div>`;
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
  return h`<div class="lists-empty-stack">
    <section class="card lists-empty-card">
      <div class="lists-empty-head">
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
    ${listsTemplatesView(lists)}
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
  if (activeTab === 'compartilhadas') {
    return h`<div class="lists-page-section">${sharedListsView()}</div>`;
  }
  if (activeTab === 'modelos') {
    return h`<div class="lists-page-section">${listsTemplatesView(lists)}</div>`;
  }
  if (!names.length) {
    return h`<div class="lists-page-section"><section class="lists-view is-empty" aria-label="Minhas listas">
      <div class="lists-workspace">
        ${ui.creatingTaskList ? listCreateCard() : listsEmptyState(lists)}
      </div>
    </section></div>`;
  }
  return h`<div class="lists-page-section"><section class="lists-view" aria-label="Minhas listas">
    ${listsIndex(lists, activeName)}
    <div class="lists-workspace">
      ${ui.creatingTaskList ? listCreateCard() : ''}
      ${activeName ? listDetail(lists, activeName) : ''}
    </div>
  </section></div>`;
}
export function viewPlanejar() {
  if (!planningViewBundle) return '';
  const { renderAnnualPlanView, renderGoogleCalendarPlanPanel, renderPlanningView, renderTaskCalendar } =
    planningViewBundle;
  const todayData = planTodayData();
  return renderPlanningView({
    S,
    ui,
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
            restoring: googleCalendarRestoring(),
            restoreFailed: Boolean(ui.googleCalendar.restoreFailed),
          }),
        agendaForMonth: calendarAgenda,
        calendarEventTaskKey,
      }),
    weeklyReviewView: reviewView,
    todayData,
    todayPanel: () => planTodayPanelHtml(todayData),
    somedayPanel: () => planSomedayHtml(),
    routinesPanel: () => planRoutinesHtml(),
    annualPanel: () => (renderAnnualPlanView ? renderAnnualPlanView({ S, ui, plural, today }) : ''),
    listsPanel: () => taskListsHtml(),
    listsViews: [
      ['minhas', 'Minhas listas'],
      ['modelos', 'Modelos prontos'],
      ...(sharedListsAvailable() ? [['compartilhadas', 'Compartilhadas']] : []),
    ],
    listsView:
      ui.listsTab === 'modelos' || (ui.listsTab === 'compartilhadas' && sharedListsAvailable())
        ? ui.listsTab
        : 'minhas',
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
