import { esc, h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { isWaterHabit } from '../features/habits/model.js';
import {
  captureExampleCards,
  captureExamples,
  capturePlaceholder,
  capturePreviewSentence,
} from '../features/capture/examples.js';
import { filterSearchResults, SEARCH_FILTERS, searchRecords } from '../features/search/search.js';
import { norm } from './core.js';
import { CYC, cycLabel, isBleeding } from './cycle.js';
import { relationalDataWipeScope, SETTINGS_SECTIONS } from './settings.js';
import { areaEmpty, areaOn } from './shell.js';
import { plannedTasks, S, settingsView, ui } from './state.js';
import { homeArrangeList } from '../features/home/arrange.js';
import {
  DIARY_MOOD_ICONS,
  DIARY_MOODS,
  diaryDayLabel,
  diaryEntryFor,
  diaryHistory,
  diaryMood,
} from '../features/home/diary.js';
import { addDays, today } from '../utils/dates.js';
import { HABIT_PAUSE_REASONS } from '../features/habits/model.js';
import { dlgWrap, closeBtn } from './dialogs.js';

function highlightSearchText(value, query) {
  const text = String(value || '');
  const needle = norm(query);
  if (!needle) return h`${text}`;
  const chars = Array.from(text);
  const positions = [];
  let folded = '';
  chars.forEach((character, index) => {
    const normalized = norm(character);
    folded += normalized;
    for (let offset = 0; offset < normalized.length; offset += 1) positions.push(index);
  });
  const tokens = folded.includes(needle)
    ? [needle]
    : [...new Set(needle.split(/\s+/).filter(Boolean))].sort((a, b) => b.length - a.length);
  const ranges = [];
  for (const token of tokens) {
    const idx = folded.indexOf(token);
    if (idx < 0) continue;
    const start = positions[idx];
    const end = positions[idx + token.length - 1] + 1;
    ranges.push([start, end]);
  }
  if (!ranges.length) return h`${text}`;
  ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged = [];
  for (const [start, end] of ranges) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  let out = '';
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) out += esc(chars.slice(cursor, start).join(''));
    out += `<mark>${esc(chars.slice(start, end).join(''))}</mark>`;
    cursor = end;
  }
  if (cursor < chars.length) out += esc(chars.slice(cursor).join(''));
  return raw(out);
}
function globalSearchAreas() {
  return [
    'Planejar',
    ...(areaOn('habits') ? ['Hábitos'] : []),
    'Finanças',
    ...(areaOn('cycle') ? ['Ciclo'] : []),
    'Diário',
    'Ajustes',
  ].join(', ');
}

// Telas e opções dos Ajustes também aparecem na busca ("lixeira", "pix", "tema", "baixar dados").
function searchScreenActions() {
  const screens = [
    ['inicio', 'Início', 'início começo hoje resumo'],
    ['planejar', 'Planejar', 'planejar tarefas agenda semana listas'],
    ...(areaOn('finances') ? [['financas', 'Finanças', 'finanças dinheiro gastos contas cartões orçamento']] : []),
    ...(areaOn('habits') ? [['habitos', 'Hábitos', 'hábitos água rotina']] : []),
    ...(areaOn('cycle') ? [['ciclo', 'Ciclo', 'ciclo menstruação período']] : []),
  ].map(([route, title, words]) => ({
    id: `screen:${route}`,
    action: `go:${route}`,
    area: 'Telas',
    title: `Ir para ${title}`,
    detail: 'Abrir a tela',
    aliases: words.split(' '),
  }));
  const settings = SETTINGS_SECTIONS.map(([id, title, , detail, words]) => ({
    id: `settings:${id}`,
    action: `go:config?section=${id}`,
    area: 'Ajustes',
    title,
    detail,
    aliases: String(words || '')
      .split(/\s+/)
      .filter((word) => word.length >= 3),
  }));
  return [...screens, ...settings];
}
export function globalSearchResults(query) {
  const searchAreas = globalSearchAreas();
  const searchableCycleLogs = areaOn('cycle')
    ? Object.fromEntries(
        Object.entries(S.cycleLog).map(([date, value]) => {
          const log = value && typeof value === 'object' ? value : {};
          const searchText = CYC.flatMap(({ id, title }) => {
            const rawValue = log[id];
            const values = Array.isArray(rawValue) ? rawValue : rawValue ? [rawValue] : [];
            return [title, ...values.map((entry) => cycLabel(id, entry))];
          }).join(' ');
          return [
            date,
            { ...log, searchText: `${searchText}${isBleeding(log) ? ' menstruação fluxo menstrual' : ''}` },
          ];
        }),
      )
    : {};
  const filterId = ui.dlg?.type === 'search' ? ui.dlg.d.filter || 'all' : 'all';
  const allResults = searchRecords(
    {
      tasks: S.tasks,
      annualPlans: S.settings.prefs.annualPlans || {},
      transactions: S.finance.tx,
      accounts: S.finance.accounts,
      financeGoals: S.finance.goals || [],
      habits: areaOn('habits') ? S.habits : [],
      water: [],
      cycleLogs: searchableCycleLogs,
      diary: S.diary || [],
      todayIso: today(),
      actions: [
        ...searchScreenActions(),
        {
          id: 'new-task',
          action: 'new-task',
          area: 'Ações',
          title: 'Nova tarefa',
          detail: 'Criar uma tarefa',
          aliases: ['criar tarefa', 'adicionar tarefa'],
        },
        ...(areaOn('habits') && S.habits.some((habit) => isWaterHabit(habit) && habit.status === 'active')
          ? [
              {
                id: 'add-water',
                action: 'add-water',
                area: 'Ações',
                title: 'Registrar água',
                detail: 'Adicionar um registro de hidratação',
                aliases: ['água', 'hidratação', 'beber água'],
              },
            ]
          : []),
      ],
    },
    query,
  );
  const results = filterSearchResults(allResults, filterId);
  if (String(query).trim().length < 2)
    return h`<p class="small muted">Digite pelo menos duas letras para buscar em ${searchAreas}.</p>`;
  if (!results.length && allResults.length)
    return h`<p class="small muted global-search-filter-empty">Nada em ${SEARCH_FILTERS.find(({ id }) => id === filterId)?.label || 'Tudo'}. <button
      type="button" class="link-btn" data-action="search-filter" data-v="all">Ver em Tudo</button></p>`;
  if (!results.length)
    return areaEmpty(
      'Nenhum resultado encontrado.',
      `Tente outra palavra, nome, categoria ou descrição. Áreas pesquisadas: ${searchAreas}.`,
      h`<button type="button" class="btn primary"
        data-action="search-clear">${icon('search', 16)}Limpar busca</button>`,
      'search',
      'h3',
      'global-search-empty',
    );
  const resultIcons = {
    task: 'check',
    'annual-goal': 'target',
    transaction: 'wallet',
    account: 'bank',
    'finance-goal': 'target',
    habit: 'sparkles',
    cycle: 'heart',
    action: 'plus',
    water: 'droplet',
    diary: 'note',
  };
  const queryTerms = norm(query).split(/\s+/).filter(Boolean);
  const groups = [
    ...results.reduce((map, item) => {
      if (!map.has(item.area)) map.set(item.area, []);
      map.get(item.area).push(item);
      return map;
    }, new Map()),
  ];
  return h`<div class="global-search-results">${groups.map(
    ([area, items]) =>
      h`<section class="global-search-group"
        aria-label="Resultados em ${area}"><h3>${area}<span>${items.length}</span></h3><ul class="list">${items.map(
          (item) => {
            const titleText = norm(item.title);
            const detailText = norm(item.detail);
            const titleMatches = queryTerms.some((token) => titleText.includes(token));
            const detailMatches = queryTerms.some((token) => detailText.includes(token));
            const snippet =
              !titleMatches && !detailMatches && item.matchText
                ? highlightSearchText(item.matchText, query)
                : highlightSearchText(item.detail || item.kind, query);
            const taskRecord = item.kind === 'task' ? S.tasks.find((task) => task.id === item.id) : null;
            const txRecord = item.kind === 'transaction' ? S.finance.tx.find((tx) => tx.id === item.id) : null;
            const quickAction = taskRecord
              ? h`<button type="button" class="btn sm ghost global-search-quick" data-action="search-quick-task"
                  data-id="${item.id}" aria-label="${taskRecord.done ? 'Reabrir tarefa' : 'Concluir tarefa'}: ${item.title}">${icon('check', 14)}<span>${taskRecord.done ? 'Reabrir' : 'Concluir'}</span></button>`
              : txRecord && txRecord.type !== 'tr' && txRecord.paid === false
                ? h`<button type="button" class="btn sm ghost global-search-quick" data-action="search-quick-tx"
                    data-id="${item.id}" aria-label="${txRecord.type === 'in' ? 'Marcar como recebido' : 'Marcar como pago'}: ${item.title}">${icon('check', 14)}<span>${txRecord.type === 'in' ? 'Receber' : 'Pagar'}</span></button>`
                : '';
            return h`<li class="global-search-row"><button type="button" class="global-search-result" data-action="search-result"
            data-kind="${item.kind}" data-id="${item.id}" data-command="${item.action || ''}"><span
            class="global-search-kind">${icon(
              item.kind === 'action' && String(item.action).startsWith('go:')
                ? item.area === 'Ajustes'
                  ? 'sliders'
                  : 'arrow'
                : resultIcons[item.kind] || 'search',
              16,
            )}</span><span class="grow"><b
            class="ttl">${highlightSearchText(item.title, query)}</b><small
            class="small muted">${snippet}</small></span>${icon('chevRight', 16)}</button>${quickAction}</li>`;
          },
        )}</ul></section>`,
  )}</div>`;
}
export function dlgSearch() {
  const query = ui.dlg.d.query || '';
  const searchAreas = globalSearchAreas();
  return dlgWrap(
    h`<div class="head global-search-head"><div><h2 id="dt">Buscar no Aurora</h2><p
      class="small muted">${searchAreas}</p></div>${closeBtn}</div>
    <label class="search global-search-input"><span
      class="sr">Buscar em todas as áreas</span>${icon('search', 18)}<input id="f0" type="search" data-dlg="query"
      value="${query}" placeholder="Tarefa, gasto, diário, data ou ajuste" autocomplete="off"></label>
    <div class="global-search-filters" role="group" aria-label="Filtrar resultados">${SEARCH_FILTERS.map(
      ({ id, label }) =>
        h`<button type="button" class="capture-chip global-search-filter" data-action="search-filter" data-v="${id}"
          aria-pressed="${String((ui.dlg.d.filter || 'all') === id)}">${label}</button>`,
    )}</div>
    <div id="global-search-results" aria-live="polite">${globalSearchResults(query)}</div>`,
    h`${
      window.matchMedia?.('(pointer: coarse)').matches
        ? ''
        : h`<span class="small muted">Atalho: Ctrl+K ou ⌘K · Esc para fechar</span>`
    }<button class="btn back" data-action="dlg-close">Fechar</button>`,
  );
}
export function dlgWipe() {
  return dlgWrap(
    h`<div class="head destructive-heading"><span class="destructive-mark"
      aria-hidden="true">${icon('alert', 22)}</span><div><p class="destructive-eyebrow">Ação permanente</p><h2
      id="dt">Apagar os dados salvos?</h2></div>${closeBtn}</div>
    <div class="destructive-summary"><p class="destructive-copy">Serão apagados estes dados:</p>
    ${relationalDataWipeScope()}
    <p class="small muted">Sua conta e seu acesso continuam ativos. Cópias antigas ainda não importadas serão preservadas.</p>
    <aside class="destructive-note"
      role="alert">${icon('alert', 18)}<span><b>Ação irreversível</b><small>Não será possível recuperar os dados apagados.</small></span></aside></div>`,
    h`<button type="button" class="btn back" data-action="dlg-close">Cancelar e manter os dados</button><button
      type="button" class="btn danger" data-action="wipe">Apagar permanentemente</button>`,
    'destructive-dialog',
  );
}
export function dlgWipeComplete() {
  const warning = ui.dlg.d.warning;
  return dlgWrap(
    h`<div class="wipe-complete"><span class="wipe-complete-mark"
      aria-hidden="true">${icon(warning ? 'alert' : 'check', 24)}</span><div class="wiz-h"><span
      class="eyebrow">${warning ? 'Ação parcial' : 'Tudo pronto'}</span><h2
      id="dt">Seus dados foram apagados</h2><p>${warning || 'As cópias antigas ainda não importadas foram preservadas. Sua conta continua ativa e você pode começar novamente.'}</p></div></div>`,
    h`<button type="button" class="btn primary" data-action="wipe-home">Ir para o Início</button>`,
    'wipe-complete-dialog',
  );
}

// Exemplos das áreas que a pessoa usa (gasto só com uma conta criada, água só com Hábitos).
export function currentCaptureExamples() {
  return captureExamples({
    finances: areaOn('finances') && S.finance.accounts.length > 0,
    water: areaOn('habits'),
  });
}

// O que o "+" oferece primeiro em cada tela: os registros mais comuns ali, num toque.
function captureScreenActions(route = ui.route) {
  const finances = areaOn('finances');
  const habits = areaOn('habits');
  const water = { label: 'Água', icon: 'droplet', action: 'capture-water' };
  const task = { label: 'Tarefa', icon: 'check', action: 'task-new' };
  const expense = { label: 'Gasto', icon: 'arrowDown', action: 'quick-action-finance', kind: 'out' };
  if (route === 'planejar') {
    const listOpen = ui.planView === 'listas' && ui.taskListOpen && ui.taskListName;
    return [
      task,
      ...(listOpen ? [{ label: `Item em ${ui.taskListName}`, icon: 'list', action: 'capture-list-item' }] : []),
    ];
  }
  if (route === 'financas' && finances) {
    return [
      expense,
      { label: 'Entrada', icon: 'arrowUp', action: 'quick-action-finance', kind: 'in' },
      { label: 'Gasto no cartão', icon: 'card', action: 'quick-action-finance', kind: 'card' },
      { label: 'Transferência', icon: 'transfer', action: 'quick-action-finance', kind: 'tr' },
      { label: 'Extrato do banco', icon: 'upload', action: 'fin-import-open' },
    ];
  }
  if (route === 'habitos' && habits) {
    return [water, { label: 'Novo hábito', icon: 'plus', action: 'quick-action-habit' }];
  }
  if (route === 'ciclo' && areaOn('cycle')) {
    return [
      { label: 'Registrar o dia', icon: 'calendar', action: 'cyc-open' },
      { label: 'Menstruação', icon: 'droplet', action: 'cyc-period-open' },
    ];
  }
  return [
    task,
    ...(finances ? [expense] : []),
    ...(habits ? [water] : []),
    { label: 'Diário de hoje', icon: 'note', action: 'capture-diary' },
  ];
}

// O "+": primeiro o que dá para registrar nesta tela, depois o campo de escrever com a frase do que vai ser
// criado. Depois de adicionar, a folha fica aberta e vazia, com o que entrou agora, para anotar várias coisas.
export function dlgCapture() {
  const examples = currentCaptureExamples();
  const actions = captureScreenActions();
  const added = ui.captureAdded || [];
  return dlgWrap(
    h`<div class="head capture-head"><h2 id="dt">O que quer guardar?</h2><button type="button" class="pill-btn capture-close" data-action="dlg-close">Fechar</button></div>
    ${
      actions.length
        ? h`<div class="capture-actions" role="group" aria-label="Nesta tela">${actions.map(
            (item) =>
              h`<button type="button" class="capture-action" data-action="${item.action}"${
                item.kind ? raw(` data-kind="${esc(item.kind)}"`) : ''
              }>${icon(item.icon, 20)}<span>${item.label}</span></button>`,
          )}</div>`
        : ''
    }
    <form class="capture-form" data-form="home-quick-task" autocomplete="off">
      <label class="capture-label" for="capture-input">Ou escreva do seu jeito</label>
      <input id="capture-input" class="capture-input" data-quick-capture name="title" type="text" maxlength="120"
        enterkeyhint="done" placeholder="${capturePlaceholder(examples[0])}" aria-describedby="capture-preview">
      <p id="capture-preview" class="capture-preview" data-quick-preview data-style="sentence"
        aria-live="polite">${capturePreviewSentence({ kind: 'empty' })}</p>
      <div class="capture-examples" data-quick-examples role="group" aria-label="Exemplos">${captureExampleCards(
        examples,
      ).map(
        ({ example, label, icon: kindIcon }) =>
          h`<button type="button" class="capture-chip" data-action="capture-example" data-v="${example}"
            aria-label="${label}: ${example}"><span class="capture-chip-kind">${icon(kindIcon, 14)}${label}</span><span
            class="capture-chip-text">${example}</span></button>`,
      )}</div>
      <button class="btn primary capture-submit" type="submit" disabled>Salvar no Aurora</button>
    </form>
    ${
      added.length
        ? h`<section class="capture-added" aria-label="Adicionado agora"><h3>Adicionado agora</h3><ul>${added.map(
            (item) => h`<li>${icon('check', 14)}<span>${item}</span></li>`,
          )}</ul></section>`
        : ''
    }`,
    '',
    'capture-body',
  );
}

// "Dia cheio": a pessoa escolhe o que passa para amanhã. Começa com nada marcado.
export function dlgTomorrowPick() {
  const todayKey = today();
  const open = plannedTasks()
    .filter(
      (task) =>
        !task.done &&
        typeof task.dueDate === 'string' &&
        task.dueDate <= todayKey &&
        !String(task.groupId || '').startsWith('google-calendar:'),
    )
    .sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
  return dlgWrap(
    h`<div class="head"><h2 id="dt">O que fica para amanhã?</h2>${closeBtn}</div>
    <p class="tomorrow-pick-help">Marque as tarefas que podem esperar. As outras continuam hoje.</p>
    <ul id="tomorrow-pick-list" class="tomorrow-pick-list">${open.map(
      (task) =>
        h`<li><label><input type="checkbox" value="${task.id}"><span>${task.title}${
          task.dueDate < todayKey ? h`<small>Atrasada</small>` : task.time ? h`<small>${task.time}</small>` : ''
        }</span></label></li>`,
    )}</ul>`,
    h`<button type="button" class="btn ghost" data-action="dlg-close">Deixar assim</button><button
      type="button" class="btn primary" data-action="tomorrow-pick-apply">Passar para amanhã</button>`,
  );
}

// Dias anteriores do diário: data, humor, 📷 e o começo do texto. Tocar abre o dia inteiro.
export function dlgDiaryList() {
  const day = today();
  const open = ui.dlg?.d?.day || '';
  const history = diaryHistory(S.diary, day);
  if (open) {
    const entry = diaryEntryFor(S.diary, open);
    const mood = diaryMood(entry?.mood);
    return dlgWrap(
      h`<div class="head"><button type="button" class="btn ghost sm" data-action="diary-day-back">${icon('chevLeft', 16)}Dias</button>${closeBtn}</div>
      <h2 id="dt" class="diary-day-title">${diaryDayLabel(open, day)}</h2>
      ${mood ? h`<p class="diary-day-mood" data-mood="${mood[0]}">${icon(DIARY_MOOD_ICONS[mood[0]], 18)} ${mood[2]}</p>` : ''}
      <div class="diary-day-text">${(entry?.text || '').split(/\n{2,}/).map((part) => h`<p>${part}</p>`)}</div>`,
      entry
        ? h`<button type="button" class="btn ghost diary-day-delete" data-action="diary-day-delete"
          data-v="${open}">${icon('trash', 16)}Apagar este dia</button>`
        : '',
    );
  }
  return dlgWrap(
    h`<div class="head"><h2 id="dt">Dias anteriores</h2>${closeBtn}</div>
    ${
      history.length
        ? h`<ul class="diary-list">${history.map(
            (
              item,
            ) => h`<li><button type="button" class="diary-list-item" data-action="diary-day-open" data-v="${item.date}">
              <span class="diary-list-date">${diaryDayLabel(item.date, day)}${
                item.mood
                  ? h` <span class="diary-list-mood" data-mood="${item.mood[0]}" role="img" aria-label="${item.mood[2]}">${icon(DIARY_MOOD_ICONS[item.mood[0]], 16)}</span>`
                  : ''
              }${item.photo ? h` <span aria-label="Com foto">📷</span>` : ''}</span>
              <span class="diary-list-preview">${item.preview || 'Só o humor do dia.'}</span></button></li>`,
          )}</ul>`
        : h`<p class="muted">Os dias que você escrever aparecem aqui.</p>`
    }`,
    '',
  );
}

// Pausar todos os hábitos: até quando e o motivo (opcional). Voltam sozinhos no dia seguinte.
export function dlgHabitsPause() {
  const d = ui.dlg?.d || {};
  const quick = [
    [3, '3 dias'],
    [7, '1 semana'],
    [14, '2 semanas'],
  ];
  return dlgWrap(
    h`<div class="head"><h2 id="dt">Pausar hábitos</h2>${closeBtn}</div>
    <p class="habits-pause-help">As sequências ficam congeladas e os hábitos voltam sozinhos depois da data.</p>
    <div class="habits-pause-quick" role="group" aria-label="Por quanto tempo">${quick.map(
      ([days, label]) => h`<button type="button" class="chip" data-action="habits-pause-until" data-days="${days}"
        aria-pressed="${String(d.until === addDays(today(), days))}">${label}</button>`,
    )}</div>
    <label class="field"><span>Até</span><input id="habits-pause-date" type="date" min="${today()}" value="${d.until || ''}"></label>
    <div class="habits-pause-reasons" role="group" aria-label="Motivo (opcional)"><span>Motivo (opcional)</span>${HABIT_PAUSE_REASONS.map(
      (reason) => h`<button type="button" class="chip" data-action="habits-pause-reason" data-v="${reason}"
        aria-pressed="${String(d.reason === reason)}">${reason}</button>`,
    )}</div>`,
    h`<button type="button" class="btn ghost" data-action="dlg-close">Cancelar</button><button type="button"
      class="btn primary" data-action="habits-pause-confirm">Pausar todos</button>`,
  );
}

// Humor de hoje (Início → Registrar com um toque): a pílula é o botão só do
// protótipo ("Humor / bem, hoje"); tocar nela abre esta folha com os 5 humores em
// botões grandes, um toque cada. São os mesmos botões do diário (data-action
// "diary-mood"), então marcar aqui salva no registro do dia e a folha fecha.
export function dlgHomeMood() {
  const mood = diaryEntryFor(S.diary, today())?.mood ?? null;
  return dlgWrap(
    h`<div class="head"><h2 id="dt">Humor de hoje</h2>${closeBtn}</div>
    <div class="home-mood-list" role="group" aria-label="Humor de hoje">${DIARY_MOODS.map(
      ([
        value,
        ,
        label,
      ]) => h`<button type="button" class="home-diary-mood" data-mood="${value}" data-action="diary-mood"
        data-v="${value}" aria-pressed="${String(mood === value)}" aria-label="${label}"><span class="home-mood-symbol"
        aria-hidden="true">${icon(DIARY_MOOD_ICONS[value], 30)}</span><span class="home-mood-name">${label}</span></button>`,
    )}</div>
    <p class="small muted">Um toque marca o humor do dia. Toque de novo no mesmo para tirar.</p>`,
    h`<button type="button" class="btn primary" data-action="dlg-close">Pronto</button>`,
    'home-mood-sheet',
  );
}

// "Arrumar o Início": esconder, mostrar e mudar a ordem dos blocos. O sol fica sempre no topo.
export function dlgHomeArrange() {
  return dlgWrap(
    h`<div class="head"><h2 id="dt">Arrumar o Início</h2>${closeBtn}</div>
    <p class="home-arrange-help">O sol do dia fica sempre no topo. Os outros blocos você esconde ou muda de lugar.</p>
    ${homeArrangeList(settingsView().prefs.homeLayout)}`,
    h`<button type="button" class="btn ghost" data-action="home-layout-reset">Voltar ao padrão</button><button
      type="button" class="btn primary" data-action="dlg-close">Pronto</button>`,
  );
}
