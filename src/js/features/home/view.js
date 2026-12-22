import { h, raw } from '../../utils/dom.js';
import { brandArcSvg } from '../../utils/brand-mark.js';
import { icon } from '../../utils/icons.js';
import { brl } from '../../utils/currency.js';
import { dayDiff, fullDayLabel, today } from '../../utils/dates.js';
import { dayArc } from '../../utils/day-arc.js';
import { taskIconKey } from '../planning/task-icons.js';
import { diaryMood } from './diary.js';

export function renderHomeView(model, renderers) {
  const {
    name,
    greeting,
    dateLabel,
    daySummary,
    calendarEvents = [],
    pendingCalendarEvents = [],
    calendarLoading = false,
    overdue,
    dueToday,
    completed,
    emptyWorkspace,
    showHomeBlock,
    financeUpcoming = null,
    daySun = null,
    notice = null,
    noticeCount = 0,
    night = false,
    tomorrow = null,
    diary = null,
    needs = [],
    hours = null,
    dayHabits = [],
    dayDues = [],
    weekInvite = '',
    weekFocus = null,
  } = model;
  const { empty, homeFirstSteps, homeHabitCheckins, sampleBanner, calendarEventsList } = renderers;
  const nextTaskInJourney = daySummary.tasks.next;
  const overdueIds = new Set(overdue.map((task) => task.id));
  // Etapa 3: cada coisa uma vez só — a próxima tarefa vive no Próximo passo e não volta na lista de Hoje.
  const nextTaskId = nextTaskInJourney?.id || null;
  const todayOpen = [...overdue, ...dueToday].filter((task) => task.id !== nextTaskId);
  // À noite o herói mostra a primeira tarefa de amanhã, que então não volta na lista de Amanhã.
  const nightHeroTaskId = night ? tomorrow?.tasks?.[0]?.id || null : null;
  // O cartão Resumo do dia só existe quando tem algo próprio para dizer; a próxima tarefa e o
  // próximo compromisso já vivem no Próximo passo, e o resumo do dia vive sob a saudação.
  const summaryHasContent = Boolean(
    financeUpcoming ||
    (daySummary.tasks.total > 0 && daySummary.tasks.done === daySummary.tasks.total) ||
    (!nextTaskInJourney && !pendingCalendarEvents[0]),
  );
  // Herói do próximo passo: de dia, a próxima tarefa (ou o próximo compromisso);
  // à noite, a primeira tarefa de amanhã. Sem próxima tarefa, sem compromisso pendente e sem
  // ser noite, não há herói.
  const hero = night
    ? homeHeroNight(tomorrow, daySun)
    : nextTaskInJourney
      ? homeHeroTask(nextTaskInJourney, overdueIds.has(nextTaskInJourney.id))
      : pendingCalendarEvents[0]
        ? homeHeroEvent(pendingCalendarEvents[0])
        : '';
  // Fechamento do dia: de dia, o resumo só aparece à noite; à noite, o balanço do dia.
  const moodLabel = diary?.entry?.mood ? diaryMood(diary.entry.mood)?.[2] || '' : '';
  const dayClose = homeDayClose({ night, daySun, habits: daySummary.habits, moodLabel, tomorrow });

  const primaryBlocks = {
    summary:
      // O resumo só aparece quando o bloco de hoje está oculto; os números ficam só no bento.
      showHomeBlock('summary') && !showHomeBlock('today') && summaryHasContent
        ? h`<section class="home-day-summary card"
              aria-labelledby="home-day-summary-title">
          <h2 id="home-day-summary-title">Resumo do dia</h2>
          ${
            // Etapa 3: a próxima tarefa e o próximo compromisso não se repetem aqui — eles já vivem no
            // Próximo passo. O cartão guarda só o que é só dele: tudo feito, dia aberto e vencimentos.
            daySummary.tasks.total > 0 && daySummary.tasks.done === daySummary.tasks.total
              ? h`<a class="home-day-next-task" href="/planejar"
                aria-label="Todas as tarefas de hoje concluídas">${icon('check', 18)}<span><small>Tudo feito</small><b>Tarefas de hoje concluídas</b></span>${icon('chevRight', 16)}</a>`
              : nextTaskInJourney || pendingCalendarEvents[0]
                ? ''
                : h`<p class="home-day-next-task is-empty">Nenhuma tarefa atrasada ou para hoje.</p>`
          }
          ${
            financeUpcoming
              ? h`<a class="home-day-upcoming${financeUpcoming.overdue ? ' has-overdue' : ''}" href="/financas"
                aria-label="${financeUpcoming.hidden ? `A vencer em ${financeUpcoming.days} dias: ${financeUpcoming.count} ${financeUpcoming.count === 1 ? 'compromisso, valor oculto' : 'compromissos, valor oculto'}` : `A vencer em ${financeUpcoming.days} dias: ${financeUpcoming.count} ${financeUpcoming.count === 1 ? 'compromisso' : 'compromissos'}, ${brl(financeUpcoming.cents)}`}${financeUpcoming.overdue ? `, ${financeUpcoming.overdue} em atraso` : ''}">
            ${icon('wallet', 16)}<span><small>A vencer em ${financeUpcoming.days} dias</small><b>${financeUpcoming.count} ${financeUpcoming.count === 1 ? 'compromisso' : 'compromissos'}, ${financeUpcoming.hidden ? '••••' : brl(financeUpcoming.cents)}${financeUpcoming.overdue ? `, ${financeUpcoming.overdue} em atraso` : ''}</b></span>${icon('chevRight', 16)}
          </a>`
              : ''
          }
        </section>`
        : '',
    needs: showHomeBlock('needs') && needs.length ? homeNeeds(needs) : '',
    timeline: showHomeBlock('timeline') ? homeHoursList(hours || []) : '',
    notices: showHomeBlock('notices') && notice ? homeNoticeCard(notice, noticeCount) : '',
    today: showHomeBlock('today')
      ? h`<div class="home-today-block">
          <div class="screen-sec"><h2 id="th">${night && overdue.length + dueToday.length ? 'Ficou aberto' : 'Hoje'}</h2>${
            night && overdue.length + dueToday.length
              ? h`<button type="button" class="screen-sec-link" data-action="tasks-move-open-tomorrow">Passar para amanhã</button>`
              : h`<a class="screen-sec-link" href="/planejar">Ver tudo</a>`
          }</div>
          <section class="card home-today-card" aria-labelledby="th">
            ${
              todayOpen.length || completed.length || calendarEvents.length || calendarLoading
                ? h`<ul class="home-rows">${todayOpen.map((task) =>
                    homeTaskRow(task, overdueIds.has(task.id)),
                  )}${completed.map((task) => homeTaskRow(task, false))}</ul>${
                    calendarEvents.length
                      ? h`<section class="home-task-group" aria-label="Eventos da agenda Google">
                <h3>${icon('calendar', 15)}Agenda Google <span>${pendingCalendarEvents.length}</span></h3>
                ${calendarEventsList(calendarEvents)}
              </section>`
                      : calendarLoading
                        ? h`<section class="home-task-group is-loading" aria-label="Eventos da agenda Google" aria-busy="true">
                <h3>${icon('calendar', 15)}Agenda Google</h3>
                <p class="home-calendar-loading" role="status">Carregando eventos…</p>
              </section>`
                        : ''
                  }`
                : empty(
                    emptyWorkspace ? 'Seu Início começa aqui' : 'Seu dia está aberto',
                    emptyWorkspace
                      ? 'Toque no + para adicionar sua primeira tarefa.'
                      : 'Inclua uma prioridade no Planejar.',
                    emptyWorkspace
                      ? ''
                      : h`<a class="btn" href="/planejar">${icon('list', 16)}Ver tarefas no Planejar</a>`,
                    'calendarCheck',
                  )
            }
          </section>
          ${night && tomorrow ? homeTomorrow(tomorrow, nightHeroTaskId) : ''}
        </div>`
      : '',
    diary: showHomeBlock('diary') && diary ? homeDiaryPrompt(diary) : '',
    habits: showHomeBlock('habits') ? h`<div class="home-habits-block">${homeHabitCheckins(false)}</div>` : '',
  };

  // Ordem da tela: saudação → aviso → primeiros passos → sol com o próximo
  // passo → Seu dia (áreas) → Hoje → check-in → Diário → Para fechar o dia (precisa
  // de você). Hábitos, dia em horas e resumo seguem a ordem configurada, logo abaixo.
  const rising = daySun ? sunJustRose(daySun) : false;
  // O arco se desenha só na primeira vez que a tela aparece, não a cada item marcado.
  const entering = !sunShown && Boolean(daySun);
  if (entering) sunShown = true;
  const sunCard =
    daySun || hero
      ? h`<section class="home-sun-card sun-meter card${rising ? ' is-rising' : ''}${entering ? ' is-entering' : ''}" aria-label="Progresso do dia">
      ${daySun ? dayArc({ done: daySun.done, total: daySun.total, label: daySun.label, alive: true }) : ''}
      ${hero}
    </section>`
      : '';
  // Quando o mais importante da semana já é o próximo passo, ele não se repete.
  const showFocus = Boolean(weekFocus) && !(hero && !night && weekFocus.id === nextTaskId);
  // À noite o cartão do alto fala de amanhã, então a próxima tarefa de hoje fica na lista.
  // Direção A: saudação → um aviso → primeiros passos → arco com o próximo passo → a linha do dia.
  return h`
    <header class="screen-head home-head" aria-labelledby="hi">
      <p class="home-date">${dateLabel}</p>
      <h1 id="hi">${greeting}${name ? h`, <span class="proper-name">${name}</span>` : ''}</h1>
    </header>
    ${weekInvite}
    ${
      showFocus
        ? h`<section class="hoje-group" aria-labelledby="hoje-foco"><h2 class="hoje-group-title" id="hoje-foco">O mais importante da semana</h2><ul
      class="card home-rows hoje-rows">${homeTaskRow(weekFocus, overdueIds.has(weekFocus.id), focusDay(weekFocus))}</ul></section>`
        : ''
    }
    <div class="hoje-cols"><div class="hoje-side">${sunCard}
    ${primaryBlocks.notices}
    ${sampleBanner()}
    ${homeFirstSteps()}</div>
    <div class="hoje-main">${homeDayLine({
      tasks: [...overdue, ...dueToday, ...completed].filter(
        (task) => (night || task.id !== nextTaskId) && !(showFocus && task.id === weekFocus.id),
      ),
      overdueIds,
      events: calendarEvents,
      habits: dayHabits,
      dues: dayDues,
      emptyWorkspace,
      openCompleted: model.openCompleted,
    })}
    ${night ? dayClose : ''}
    </div></div>
  `;
}

const DAY_PARTS = [
  ['hoje', 'Para hoje'],
  ['manha', 'Manhã'],
  ['tarde', 'Tarde'],
  ['noite', 'Noite'],
];
const partOfTime = (time) => {
  const hour = Number(String(time || '').split(':')[0]);
  if (!time || !Number.isFinite(hour)) return 'hoje';
  return hour < 12 ? 'manha' : hour < 18 ? 'tarde' : 'noite';
};

const HOJE_EXAMPLES = ['Ligar para a médica às 15h', 'Ler 10 minutos à noite', 'Pagar a luz amanhã'];

// A linha do dia: o que não tem hora em "Para hoje", e o resto em manhã, tarde e noite,
// misturando tarefas, compromissos da agenda, hábitos (pelo momento escolhido) e contas.
function homeDayLine({ tasks, overdueIds, events, habits, dues, emptyWorkspace, openCompleted }) {
  const groups = new Map(DAY_PARTS.map(([id]) => [id, []]));
  for (const task of tasks)
    groups
      .get(overdueIds.has(task.id) ? 'hoje' : partOfTime(task.time))
      .push({ t: task.time || '', done: task.done, row: homeTaskRow(task, overdueIds.has(task.id)) });
  for (const event of events)
    groups
      .get(event.allDay ? 'hoje' : partOfTime(event.time))
      .push({ t: event.time || '', done: event.done, row: homeEventRow(event) });
  for (const habit of habits)
    groups
      .get(['manha', 'tarde', 'noite'].includes(habit.moment) ? habit.moment : 'hoje')
      .push({ t: '99', done: habit.done || habit.skipped, row: homeHabitRow(habit) });
  for (const due of dues) groups.get('hoje').push({ t: '', row: homeDueRow(due) });
  // O que já foi feito sai dos períodos e vai para o fim, recolhido.
  const finished = [...groups.values()].flat().filter((item) => item.done);
  for (const [id, items] of groups)
    groups.set(
      id,
      items.filter((item) => !item.done),
    );
  const filled = DAY_PARTS.filter(([id]) => groups.get(id).length);
  if (!filled.length && !finished.length)
    return h`<section class="card hoje-empty" aria-labelledby="hoje-empty-title">
      <span class="hoje-empty-sun" aria-hidden="true">${raw(brandArcSvg({ size: 72 }))}</span>
      <h2 id="hoje-empty-title">${emptyWorkspace ? 'Seu dia começa aqui' : 'Seu dia está livre'}</h2>
      <p>Toque no + e escreva do seu jeito, com dia e hora se quiser. Ou comece por um destes:</p>
      <div class="hoje-empty-examples" role="group" aria-label="Exemplos para começar">${HOJE_EXAMPLES.map(
        (text) =>
          h`<button type="button" class="hoje-example" data-action="capture-open-with" data-v="${text}">${text}</button>`,
      )}</div>
    </section>`;
  const allDone = !filled.length && finished.length > 0;
  return h`${
    allDone
      ? h`<section class="card hoje-empty hoje-complete" aria-labelledby="hoje-complete-title">
      <span class="hoje-empty-sun" aria-hidden="true">${raw(brandArcSvg({ size: 72 }))}</span>
      <h2 id="hoje-complete-title">Dia concluído</h2>
      <p>Tudo o que estava na lista foi feito. Toque no + para somar mais alguma coisa.</p>
    </section>`
      : ''
  }${filled.map(([id, label]) => {
    const rows = groups.get(id).sort((a, b) => String(a.t).localeCompare(String(b.t)));
    return h`<section class="hoje-group" aria-labelledby="hoje-${id}"><h2 class="hoje-group-title" id="hoje-${id}">${label}</h2><ul
      class="card home-rows hoje-rows">${rows.map((item) => item.row)}</ul></section>`;
  })}${
    finished.length
      ? h`<details class="hoje-group hoje-done" id="d-home-completed" ${openCompleted || allDone ? raw('open') : ''}><summary
      class="hoje-group-title">Feitas (${finished.length})${icon('chevDown', 14)}</summary><ul
      class="card home-rows hoje-rows">${finished.map((item) => item.row)}</ul></details>`
      : ''
  }`;
}

// Marcar fica à esquerda, longe do "+" flutuante; o ícone da linha vai para o fim. Sem o que marcar, o ícone ocupa o começo.
const rowIcon = (name, color) =>
  h`<span class="home-row-dot dot sm" style="--bg:${color}" aria-hidden="true">${icon(name, 18)}</span>`;

// O que o toque em marcar precisa saber do compromisso. Sem identificador da agenda, não dá para guardar a marcação.
const eventToggleAttrs = (event) => h`data-action="google-calendar-event-toggle" data-event-key="${event.key}"
  data-event-title="${event.title}" data-event-day="${event.day}" data-event-time="${event.allDay ? '' : event.time}"
  data-calendar-name="${event.calendarName}" data-account-label="${event.accountLabel}"`;

function homeEventRow(event) {
  return h`<li class="home-row hoje-row${event.done ? ' done' : ''}">${
    event.key
      ? h`<button type="button" class="home-check check-circle${event.done ? ' is-done' : ''}" role="checkbox"
      aria-checked="${String(event.done)}" aria-label="${event.done ? 'Reabrir' : 'Concluir'}: ${event.title}"
      ${eventToggleAttrs(event)} style="--c:var(--area-plan)">${event.done ? icon('check', 14) : ''}</button>`
      : rowIcon('calendar', 'var(--area-plan)')
  }<span class="home-row-body row-body"><span class="home-row-title row-title">${event.title}</span><span
    class="home-row-sub row-sub">${event.allDay ? 'Dia todo' : homeTaskTime(event.time)}, Agenda</span></span>${
      event.key ? rowIcon('calendar', 'var(--area-plan)') : ''
    }</li>`;
}

function homeHabitRow(habit) {
  const done = habit.done || habit.skipped;
  const rowDot = rowIcon(habit.iconKey, habit.color);
  const body = h`<a class="home-row-body row-body" href="/habitos"><span class="home-row-title row-title">${habit.name}</span><span
    class="home-row-sub row-sub">${
      habit.skipped ? 'Dia pulado' : habit.water ? habit.waterLabel : habit.done ? 'Feito hoje' : 'Hábito'
    }</span></a>`;
  if (habit.water && !done)
    return h`<li class="home-row hoje-row">${rowDot}${body}<button type="button" class="btn sm hoje-water"
      data-action="water-quick" data-id="${habit.id}" data-ml="250" aria-label="Registrar 250 mL de água">+250 ml</button></li>`;
  return h`<li class="home-row hoje-row${done ? ' done' : ''}"><button type="button"
    class="home-check check-circle${done ? ' is-done' : ''}" role="checkbox" aria-checked="${String(Boolean(habit.done))}"
    aria-label="${habit.done ? 'Desmarcar' : 'Marcar'}: ${habit.name}" data-action="${habit.skipped ? 'habit-skip' : 'habit-check'}"
    data-id="${habit.id}" style="--c:${habit.color}">${done ? icon('check', 14) : ''}</button>${body}${rowDot}</li>`;
}

function homeDueRow(due) {
  return h`<li class="home-row hoje-row">${rowIcon('wallet', 'var(--area-finances)')}<span class="home-row-body row-body"><span class="home-row-title row-title">${due.label}</span><span
    class="home-row-sub row-sub${due.late ? ' is-late' : ''}">${due.late ? 'Atrasada' : 'Vence hoje'}, ${due.value}</span></span><a
    class="btn sm" href="/financas">Ver</a></li>`;
}

// Um aviso por vez, abaixo do sol. "+N avisos" mostra o seguinte; fechar tira este até amanhã.
function homeNoticeCard(notice, total) {
  const rest = total - 1;
  return h`<aside class="home-notice is-${notice.tone}${notice.banner ? ' is-banner' : ''}" aria-label="Aviso" data-notice="${notice.id}">
    <span class="home-notice-icon" aria-hidden="true">${icon(notice.icon, 18)}</span>
    <p class="home-notice-text">${notice.title ? h`<b>${notice.title}</b><span>${notice.text}</span>` : notice.text}</p>
    <div class="home-notice-actions">${notice.actions.map((item, index) =>
      item.href
        ? h`<a class="btn sm ghost" href="${item.href}">${item.label}</a>`
        : h`<button type="button" class="btn sm ghost" data-action="${item.action}"
          data-id="${notice.id}">${item.label}</button>`,
    )}${
      rest > 0
        ? h`<button type="button" class="home-notice-more" data-action="home-notice-next"
          aria-label="Ver o próximo aviso. ${rest === 1 ? 'Há mais 1 aviso' : `Há mais ${rest} avisos`}">+${rest} ${rest === 1 ? 'aviso' : 'avisos'}</button>`
        : ''
    }</div>
    <button type="button" class="ibtn home-notice-close" data-action="home-notice-close" data-id="${notice.id}"
      aria-label="Fechar este aviso">${icon('close', 16)}</button>
  </aside>`;
}

// Herói do próximo passo: cartão de vidro com rótulo, título, texto e o botão de concluir.
// A hora do rótulo usa o formato do app ("9h", "9h30").
// A linha de texto só diz "Prioridade alta" quando for o caso; a tarefa não tem descrição no modelo.
function homeHeroTask(task, isOverdue) {
  const when = isOverdue ? homeTaskSub(task, true) : task.time ? `Às ${homeTaskTime(task.time)}` : '';
  const sub = [when, task.priority === 'high' ? 'Prioridade alta' : ''].filter(Boolean).join(', ') || 'Próximo passo';
  return h`<section class="home-hero${isOverdue ? ' is-overdue' : ''}" aria-label="Próximo passo">
    <div class="home-hero-copy row-body"><h3 class="home-hero-title row-title">${task.title}</h3>
    <p class="home-hero-sub row-sub">${sub}</p></div>
    <button type="button" class="home-hero-btn pill-btn primary" data-action="toggle" data-id="${task.id}"
      aria-label="Concluir: ${task.title}">Feito</button>
  </section>`;
}

// Sem próxima tarefa, o herói usa o primeiro compromisso pendente da agenda.
function homeHeroEvent(event) {
  const label = event.time ? `Próximo compromisso, ${homeTaskTime(event.time)}` : 'Próximo compromisso';
  return h`<section class="home-hero" aria-label="Próximo compromisso">
    <div class="home-hero-copy row-body"><h3 class="home-hero-title row-title">${event.title}</h3>
    <p class="home-hero-sub row-sub">${label}, Agenda Google</p></div>
    ${
      event.key
        ? h`<button type="button" class="home-hero-btn pill-btn primary" ${eventToggleAttrs(event)}
      aria-label="Concluir: ${event.title}">Feito</button>`
        : h`<a class="home-hero-btn pill-btn primary" href="/planejar">Abrir agenda</a>`
    }
  </section>`;
}

// À noite, o herói mostra a primeira tarefa de amanhã (já ordenada por hora).
function homeHeroNight(tomorrow, daySun) {
  const first = tomorrow?.tasks?.[0] || null;
  if (!first) {
    return h`<section class="home-hero" aria-label="Amanhã">
      <div class="home-hero-copy row-body"><h3 class="home-hero-title row-title">Nada marcado para amanhã</h3>
      <p class="home-hero-sub row-sub">Um dia em branco também é bom.</p></div>
      <a class="home-hero-btn pill-btn primary" href="/planejar">Ver amanhã</a>
    </section>`;
  }
  const label = first.time ? `Amanhã, primeira coisa, ${homeTaskTime(first.time)}` : 'Amanhã, primeira coisa';
  const text = daySun
    ? `Hoje fechou em ${daySun.done} de ${daySun.total}. Amanhã a gente recomeça, sem pressa.`
    : 'Hoje fechou. Amanhã a gente recomeça, sem pressa.';
  return h`<section class="home-hero" aria-label="Amanhã">
    <div class="home-hero-copy row-body"><h3 class="home-hero-title row-title">${first.title}</h3>
    <p class="home-hero-sub row-sub">${label}</p><p class="home-hero-sub row-sub">${text}</p></div>
    <a class="home-hero-btn pill-btn primary" href="/planejar">Ver amanhã</a>
  </section>`;
}

// Fechamento do dia, logo após as áreas. De dia, o resumo só aparece à noite;
// à noite, o balanço com os números reais do dia. Não há fileira de estatísticas aqui.
function homeDayClose({ night, daySun, habits, moodLabel, tomorrow }) {
  if (!night) return '';
  const done = daySun?.done ?? 0;
  const total = daySun?.total ?? 0;
  const title = !daySun
    ? 'Dia completo, bom descanso.'
    : daySun.complete
      ? `${done} de ${total}. Dia completo, bom descanso.`
      : `${done} de ${total}. ${total - done === 1 ? 'Ainda falta' : 'Ainda faltam'} ${total - done}.`;
  const parts = [];
  if (moodLabel) parts.push(`Humor ${moodLabel}`);
  if (habits && habits.total > 0) parts.push(`hábitos ${habits.done} de ${habits.total}`);
  const first = tomorrow?.tasks?.[0] || null;
  if (first) {
    parts.push(
      first.time ? `amanhã começa às ${homeTaskTime(first.time)}, ${first.title}` : `amanhã começa com ${first.title}`,
    );
  } else {
    parts.push('amanhã ainda em branco');
  }
  return h`<section class="home-close" aria-labelledby="home-close-title">
    <p class="home-close-kicker">Fechamento do dia</p>
    <h3 id="home-close-title" class="home-close-title">${title}</h3>
    <p class="home-close-text">${parts.join(', ')}</p>
  </section>`;
}

// À noite: o que vem amanhã, tarefas com hora primeiro e os hábitos previstos.
// A primeira tarefa some daqui quando o herói noturno já a mostra.
function homeTomorrow({ tasks, habits }, heroTaskId = null) {
  const shownTasks = heroTaskId ? tasks.filter((task) => task.id !== heroTaskId) : tasks;
  const empty = !shownTasks.length && !habits.length;
  return h`<section class="home-tomorrow" aria-labelledby="home-tomorrow-title">
    <h2 id="home-tomorrow-title" class="type-editorial-title">Amanhã</h2>
    ${
      empty
        ? h`<p class="home-tomorrow-empty">Nada marcado ainda. Um dia em branco também é bom.</p>`
        : h`<ul class="home-tomorrow-list">${shownTasks.map(
            (task) => h`<li><span class="home-tomorrow-time">${task.time || 'Sem hora'}</span><button type="button"
              class="home-tomorrow-task" data-action="edit-task" data-id="${task.id}">${task.title}</button></li>`,
          )}${habits.map(
            (habit) =>
              h`<li class="is-habit"><span class="home-tomorrow-time">Hábito</span><span>${habit.name}</span></li>`,
          )}</ul>`
    }
  </section>`;
}

// Atalho do Diário no Início: pergunta do dia e um botão para escrever em Bem-estar.
// A escrita em si mora em Bem-estar › Diário, com o mesmo salvamento automático.
function homeDiaryPrompt({ entry, prompt }) {
  const hasEntry = Boolean(entry?.text?.trim() || entry?.mood);
  return h`<div class="home-diary-block">
    <div class="screen-sec"><h2 id="home-diary-title">Diário de hoje</h2><a class="screen-sec-link" href="/ciclo">Abrir Bem-estar</a></div>
    <section class="card home-diary-prompt-card" aria-labelledby="home-diary-title">
      <div class="home-diary-prompt-copy"><p class="home-diary-prompt-q">${prompt || 'Como você começa esta terça?'}</p>
      <p class="home-diary-prompt-sub">${
        hasEntry
          ? 'Seu registro de hoje já está guardado — toque para ver ou editar.'
          : 'Registre humor, nota rápida ou foto do dia'
      }</p></div>
      <a class="btn primary home-diary-write" href="/ciclo">Escrever</a>
    </section>
  </div>`;
}

// "Atrasada desde ontem", "Prioridade alta" ou nada; a hora vai à direita.
function homeTaskSub(task, isOverdue) {
  if (task.done) return '';
  if (isOverdue) {
    if (!task.dueDate) return 'Atrasada';
    const days = -dayDiff(task.dueDate, today());
    if (days === 1) return 'Atrasada desde ontem';
    return `Atrasada desde ${fullDayLabel(task.dueDate, today()).split(', ')[1] || task.dueDate}`;
  }
  if (task.priority === 'high') return 'Prioridade alta';
  return '';
}
function homeTaskTime(time) {
  if (!time) return '';
  const [hours, minutes] = String(time).split(':');
  return minutes && minutes !== '00' ? `${Number(hours)}h${minutes}` : `${Number(hours)}h`;
}

// Linha simples do "Hoje": círculo de marcar, título, apoio e o ícone da tarefa. Hora entra no apoio, antes do atraso/prioridade.
// O mais importante da semana diz o dia, porque aparece em Hoje antes dele.
const focusDay = (task) =>
  task.dueDate > today() ? fullDayLabel(task.dueDate, today()).split(', ')[0] || '' : task.dueDate ? '' : 'Sem data';
function homeTaskRow(task, isOverdue, note = '') {
  const sub = note || homeTaskSub(task, isOverdue);
  const time = task.done ? '' : homeTaskTime(task.time);
  const support = [time, sub].filter(Boolean).join(', ');
  const tone = task.done ? 'done' : isOverdue || task.priority === 'high' ? 'bad' : 'plan';
  return h`<li class="task home-row is-${tone}${task.done ? ' done' : ''}" data-k="${task.id}"><button type="button"
    class="home-check check-circle${task.done ? ' is-done' : ''}" role="checkbox" aria-checked="${String(Boolean(task.done))}"
    aria-label="${task.done ? 'Desmarcar' : 'Concluir'}: ${task.title}" data-action="toggle" data-id="${task.id}">${
      task.done ? icon('check', 14) : ''
    }</button><button type="button" class="home-row-body row-body" data-action="edit-task" data-id="${task.id}"><span
    class="home-row-title row-title">${task.title}</span>${
      support ? h`<span class="home-row-sub row-sub${isOverdue && !task.done ? ' is-late' : ''}">${support}</span>` : ''
    }</button>${rowIcon(taskIconKey(task.icon) || 'list', 'var(--terracota)')}</li>`;
}

// Seu dia em horas em lista: hora, título e o check de concluir. Eventos de agenda
// não têm check — mostram um íconezinho de calendário no lugar. Sem linhas, o estado vazio.
function homeHoursList(rows) {
  return h`<div class="home-hours-block">
    <section class="home-hours" aria-labelledby="home-hours-title">
      <div class="home-hours-head"><h3 id="home-hours-title">Seu dia em horas</h3><button type="button"
        class="home-hours-open" data-action="home-open-my-day">Abrir Meu dia</button></div>
      ${
        rows.length
          ? h`<ol class="home-hours-list">${rows.map((row) =>
              row.kind === 'event'
                ? h`<li class="home-hours-row is-event"><span class="home-hours-time">${clockLabel(row.start)}</span><span
                    class="home-hours-title">${row.title}</span><span class="home-hours-event" aria-hidden="true">${icon('calendar', 14)}</span></li>`
                : h`<li class="home-hours-row is-task${row.done ? ' is-done' : ''}"><span class="home-hours-time">${clockLabel(
                    row.start,
                  )}</span><span class="home-hours-title">${row.title}</span><button type="button"
                    class="home-hours-check" role="checkbox" aria-checked="${String(Boolean(row.done))}"
                    aria-label="${row.done ? 'Desmarcar' : 'Concluir'}: ${row.title}" data-action="toggle" data-id="${row.id}">${
                      row.done ? icon('check', 13) : ''
                    }</button></li>`,
            )}</ol>`
          : h`<p class="home-hours-empty">Nada com hora hoje. Dê uma hora às tarefas no Meu dia.</p>`
      }
    </section>
  </div>`;
}

// Precisa de você hoje: um cartão só, do mais urgente ao menos urgente.
function homeNeeds(items) {
  return h`<div class="home-needs-block">
    <div class="screen-sec"><h2 id="home-needs-title">Para fechar o dia</h2></div>
    <section class="card home-needs" aria-labelledby="home-needs-title"><ul class="home-needs-list">${items.map(
      (item) =>
        h`<li class="home-need is-${item.tone}"><span class="home-need-icon" aria-hidden="true">${icon(
          item.icon,
          18,
        )}</span><span class="home-need-copy"><b>${item.text}</b>${
          item.detail ? h`<small>${item.detail}</small>` : ''
        }</span>${
          item.href
            ? h`<a class="btn sm ghost home-need-cta" href="${item.href}" aria-label="${item.cta}: ${item.text}">${item.cta}</a>`
            : h`<button type="button" class="btn sm home-need-cta" data-action="${item.action}"
              aria-label="${item.cta}: ${item.text}">${item.cta}</button>`
        }</li>`,
    )}</ul></section>
  </div>`;
}

const clockLabel = (minutes) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h${String(rest).padStart(2, '0')}` : `${hours}h`;
};

// O sol nasce uma vez só: quando o último item do dia é marcado com o Início aberto.
// Abrir o app com o dia já completo não repete o movimento.
let lastSun = { day: '', complete: false };
let sunShown = false;
function sunJustRose({ done, total }) {
  const day = today();
  const complete = total > 0 && done >= total;
  const rose = complete && lastSun.day === day && !lastSun.complete;
  lastSun = { day, complete };
  return rose;
}
