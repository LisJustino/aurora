import { h, raw } from '../../utils/dom.js';
import { icon } from '../../utils/icons.js';
import { brl } from '../../utils/currency.js';
import { clockLabel, skyArtSvg, skyForHour } from '../../utils/sky.js';
import { halfSun } from '../../utils/half-sun.js';
import { CHECKIN_ENERGY, CHECKIN_TIME } from './home-today.js';
import { DIARY_MOODS, DIARY_TEXT_MAX } from './diary.js';

export function renderHomeView(model, renderers) {
  const {
    name,
    profileAppearance,
    greeting,
    dateLabel,
    daySummary,
    calendarEvents = [],
    pendingCalendarEvents = [],
    homeMessage,
    lead,
    tt,
    sundayReview,
    overdue,
    dueToday,
    completed,
    nextTask,
    emptyWorkspace,
    openCompleted,
    optionalAreas,
    showHomeBlock,
    homeBlockOrder,
    financeUpcoming = null,
    daySun = null,
    celebrate = false,
    notice = null,
    noticeCount = 0,
    areaSuns = [],
    night = false,
    tomorrow = null,
    checkin = { mode: null },
    essentials = [],
    diary = null,
  } = model;
  const { empty, homeFirstSteps, homeHabitCheckins, profileAvatarMarkup, sampleBanner, calendarEventsList, taskRow } =
    renderers;
  const nextTaskInJourney = daySummary.tasks.next;
  const journeyAction = nextTaskInJourney
    ? h`<button type="button" class="home-journey-action${overdue.some((task) => task.id === nextTaskInJourney.id) ? ' is-overdue' : ''}" data-action="edit-task"
      data-id="${nextTaskInJourney.id}" aria-label="Próxima tarefa: ${nextTaskInJourney.title}">
      <span><small>${overdue.some((task) => task.id === nextTaskInJourney.id) ? 'Atrasada' : 'Próxima tarefa'}</small>
      <b>${nextTaskInJourney.title}</b></span>${icon('chevRight', 18)}</button>`
    : pendingCalendarEvents[0]
      ? h`<a class="home-journey-action" href="/planejar"
        aria-label="Próximo compromisso: ${pendingCalendarEvents[0].title}">
        <span><small>Próximo compromisso</small><b>${pendingCalendarEvents[0].title}</b></span>
        ${icon('chevRight', 18)}</a>`
      : '';
  const journey =
    // O resumo do dia já está no céu; aqui fica só o passo seguinte, quando existe um.
    showHomeBlock('today') && journeyAction
      ? h`<section class="home-journey" aria-labelledby="home-journey-title">
      <h2 id="home-journey-title">Seu dia em movimento</h2>${journeyAction}
    </section>`
      : '';

  const primaryBlocks = {
    summary:
      // O resumo só aparece quando o bloco de hoje está oculto; os números ficam só no bento.
      showHomeBlock('summary') && !showHomeBlock('today')
        ? h`<section class="home-day-summary card"
              aria-labelledby="home-day-summary-title">
          <h2 id="home-day-summary-title">Resumo do dia</h2>
          ${
            daySummary.tasks.next
              ? h`<div class="home-day-next-task has-quick-action${overdue.some((task) => task.id === daySummary.tasks.next.id) ? ' is-overdue' : ''}"><button
                type="button" class="chk p-${daySummary.tasks.next.priority || 'normal'}" role="checkbox"
                aria-checked="false" aria-label="Concluir: ${daySummary.tasks.next.title}" data-action="toggle"
                data-id="${daySummary.tasks.next.id}"><span>${icon('check', 15)}</span></button><button type="button"
                class="home-day-next-task-body" data-action="edit-task" data-id="${daySummary.tasks.next.id}"
                aria-label="Próxima tarefa: ${daySummary.tasks.next.title}"><span><small>${overdue.some((task) => task.id === daySummary.tasks.next.id) ? 'Atrasada' : 'Próxima tarefa'}</small><b>${daySummary.tasks.next.title}</b></span>${icon('chevRight', 16)}</button></div>`
              : pendingCalendarEvents[0]
                ? h`<a class="home-day-next-task" href="/planejar"
                  aria-label="Próximo compromisso: ${pendingCalendarEvents[0].title}">${icon('calendar', 18)}<span><small>Agenda de hoje</small><b>${pendingCalendarEvents[0].title}</b></span>${icon('chevRight', 16)}</a>`
                : daySummary.tasks.total > 0 && daySummary.tasks.done === daySummary.tasks.total
                  ? h`<a class="home-day-next-task" href="/planejar"
                    aria-label="Todas as tarefas de hoje concluídas">${icon('check', 18)}<span><small>Tudo feito</small><b>Tarefas de hoje concluídas</b></span>${icon('chevRight', 16)}</a>`
                  : h`<p class="home-day-next-task is-empty">Nenhuma tarefa atrasada ou para hoje.</p>`
          }
          ${
            financeUpcoming
              ? h`<a class="home-day-upcoming${financeUpcoming.overdue ? ' has-overdue' : ''}" href="/financas"
                aria-label="${financeUpcoming.hidden ? `A vencer em ${financeUpcoming.days} dias: ${financeUpcoming.count} ${financeUpcoming.count === 1 ? 'compromisso, valor oculto' : 'compromissos, valor oculto'}` : `A vencer em ${financeUpcoming.days} dias: ${financeUpcoming.count} ${financeUpcoming.count === 1 ? 'compromisso' : 'compromissos'}, ${brl(financeUpcoming.cents)}`}${financeUpcoming.overdue ? `, ${financeUpcoming.overdue} em atraso` : ''}">
            ${icon('wallet', 16)}<span><small>A vencer em ${financeUpcoming.days} dias</small><b>${financeUpcoming.count} ${financeUpcoming.count === 1 ? 'compromisso' : 'compromissos'} · ${financeUpcoming.hidden ? '••••' : brl(financeUpcoming.cents)}${financeUpcoming.overdue ? ` · ${financeUpcoming.overdue} em atraso` : ''}</b></span>${icon('chevRight', 16)}
          </a>`
              : ''
          }
        </section>`
        : '',
    // O campo rápido saiu: o "+" flutuante é o lugar de adicionar.
    quick: '',
    notices: showHomeBlock('notices') && notice ? homeNoticeCard(notice, noticeCount) : '',
    areas: showHomeBlock('areas') && areaSuns.length ? homeAreaSunsStrip(areaSuns) : '',
    today: showHomeBlock('today')
      ? h`<div class="home-today-block">
          ${journey}
          <section class="home-today-card" aria-labelledby="th"><div class="head"><div><h2 id="th"
            class="type-editorial-title">${night && overdue.length + dueToday.length ? 'Ficou aberto' : 'Hoje'}</h2></div>${
              night && overdue.length + dueToday.length
                ? h`<button type="button" class="btn sm" data-action="tasks-move-open-tomorrow">${icon('chevRight', 16)}Passar para amanhã</button>`
                : ''
            }</div>
            ${
              tt.length || calendarEvents.length
                ? h`<div class="home-task-groups">
              ${
                overdue.length
                  ? h`<section class="home-task-group is-overdue"
                aria-label="Tarefas atrasadas"><h3>${icon('alert', 15)}Atrasadas <span>${overdue.length}</span></h3><ul
                class="list">${overdue.map((task) => taskRow(task, false, task.id === nextTask?.id))}</ul></section>`
                  : ''
              }
              ${
                dueToday.length
                  ? h`<section class="home-task-group"
                aria-label="Tarefas para hoje"><h3>${icon('calendarCheck', 15)}Para hoje <span>${dueToday.length}</span></h3><ul
                class="list">${dueToday.map((task) => taskRow(task, false, task.id === nextTask?.id))}</ul></section>`
                  : ''
              }
              ${
                calendarEvents.length
                  ? h`<section class="home-task-group" aria-label="Eventos da agenda Google">
                <h3>${icon('calendar', 15)}Agenda Google <span>${pendingCalendarEvents.length}</span></h3>
                ${calendarEventsList(calendarEvents)}
              </section>`
                  : ''
              }
              ${
                completed.length
                  ? h`<details class="home-completed"
                id="d-home-completed" ${openCompleted ? raw('open') : ''}><summary>${icon('check', 15)}Concluídas hoje <span
                class="home-completed-count">${completed.length}</span><span class="home-disclosure-indicator"
                aria-hidden="true">${icon('chevDown', 16)}</span></summary><ul
                class="list">${completed.map(taskRow)}</ul></details>`
                  : ''
              }
            </div>`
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
          ${night && tomorrow ? homeTomorrow(tomorrow) : ''}
        </div>`
      : '',
    diary: showHomeBlock('diary') && diary ? homeDiary(diary) : '',
    habits: showHomeBlock('habits') ? h`<div class="home-habits-block">${homeHabitCheckins(false)}</div>` : '',
  };
  const orderedBlocks = (homeBlockOrder || ['quick', 'notices', 'areas', 'today', 'habits', 'summary']).map(
    (id) => primaryBlocks[id] || '',
  );

  return h`
    <header class="home-head is-day-sky" aria-labelledby="hi"><div class="home-sky" aria-hidden="true">${raw(
      skyArtSvg(skyForHour(new Date().getHours()), 'home'),
    )}</div><div class="home-head-inner"><p class="home-head-clock">${clockLabel()}</p><div
      class="home-greeting">${profileAvatarMarkup(profileAppearance, 'home-profile-avatar')}<h1 id="hi"
      class="type-editorial-display">${greeting}${
        name
          ? h`, <span
      class="proper-name">${name}</span>`
          : ''
      }<i>.</i></h1><div class="home-head-controls"><span class="date home-head-date">${dateLabel}</span></div></div><div
      class="home-head-meta">${lead ? h`<p class="lead home-head-line">${lead}</p>` : ''}${
        // O dia aparece como o meio sol sobre o horizonte, a mesma forma da logo: tarefas e hábitos juntos.
        daySun
          ? h`<div class="home-day-sun${daySun.complete ? ' is-complete' : ''}">${halfSun({
              value: daySun.done,
              total: daySun.total,
              size: 'md',
              big: daySun.big,
              small: daySun.small,
              label: daySun.label,
              className: 'home-head-sun',
            })}<p class="home-day-sun-detail" role="status">${daySun.detail}</p>${
              celebrate ? raw(dayPetals()) : ''
            }</div>`
          : ''
      }</div>${
        homeMessage
          ? h`<p
      class="home-personal-message">${homeMessage}</p>`
          : ''
      }</div></header>
    ${homeFirstSteps()}
    ${sampleBanner()}
    <div class="home-dashboard no-optional-areas">
      <div class="home-primary">${homeCheckin(checkin, essentials, taskRow)}${orderedBlocks}</div>
    </div>
    <p class="home-arrange-entry"><button type="button" class="btn ghost sm" data-action="home-arrange-open">${icon('list', 16)}Arrumar o Início</button></p>
    ${optionalAreas ? h`<section class="surface-open home-areas" aria-labelledby="ar">${optionalAreas}</section>` : ''}
    ${
      sundayReview
        ? h`<section class="card home-next-action home-weekly-review"
      aria-labelledby="home-weekly-review-title"><div class="home-next-mark">${icon('chart', 19)}</div><div
      class="grow"><span class="section-kicker">Domingo · sua semana</span><h2
      id="home-weekly-review-title">Um momento para olhar com carinho</h2><p>Veja um retrato simples de tarefas, água e hábitos.</p></div><button
      type="button" class="btn primary" data-action="home-weekly-review">Ver minha semana</button></section>`
        : ''
    }
  `;
}

// Um aviso por vez, abaixo do sol. "+N avisos" mostra o seguinte; fechar tira este até amanhã.
function homeNoticeCard(notice, total) {
  const rest = total - 1;
  return h`<aside class="home-notice is-${notice.tone}" aria-label="Aviso" data-notice="${notice.id}">
    <span class="home-notice-icon" aria-hidden="true">${icon(notice.icon, 18)}</span>
    <p class="home-notice-text">${notice.text}</p>
    <div class="home-notice-actions">${notice.actions.map((item, index) =>
      item.href
        ? h`<a class="btn sm${index === 0 ? ' primary' : ' ghost'}" href="${item.href}">${item.label}</a>`
        : h`<button type="button" class="btn sm${index === 0 ? ' primary' : ' ghost'}" data-action="${item.action}"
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

// Faixa de sóis pequenos das áreas ligadas. Cada sol é um link para a área.
function homeAreaSunsStrip(suns) {
  return h`<nav class="home-area-suns" aria-label="Suas áreas hoje">${suns.map(
    (sun) =>
      h`<a class="home-area-sun" href="${sun.href}" data-area="${sun.id}">${halfSun({
        value: sun.value,
        total: sun.total,
        size: 'sm',
        big: sun.big,
        small: sun.small || '',
        label: sun.label,
        color: `var(--area-${sun.id}, var(--p))`,
      })}<span class="home-area-sun-name">${sun.name}</span></a>`,
  )}</nav>`;
}

// Pétalas que caem uma vez quando o dia fica completo. Com "reduzir movimento", o CSS esconde.
function dayPetals() {
  const petals = Array.from({ length: 14 }, (_, index) => {
    const left = (index * 37) % 100;
    const delay = ((index * 0.17) % 1.4).toFixed(2);
    const turn = (index % 2 ? 1 : -1) * (120 + ((index * 53) % 200));
    return `<span style="--petal-x:${left}%;--petal-delay:${delay}s;--petal-turn:${turn}deg"></span>`;
  }).join('');
  return `<div class="day-petals" aria-hidden="true">${petals}</div>`;
}

// À noite: o que vem amanhã, tarefas com hora primeiro e os hábitos previstos.
function homeTomorrow({ tasks, habits }) {
  const empty = !tasks.length && !habits.length;
  return h`<section class="home-tomorrow" aria-labelledby="home-tomorrow-title">
    <h2 id="home-tomorrow-title" class="type-editorial-title">Amanhã</h2>
    ${
      empty
        ? h`<p class="home-tomorrow-empty">Nada marcado ainda. Um dia em branco também é bom.</p>`
        : h`<ul class="home-tomorrow-list">${tasks.map(
            (task) => h`<li><span class="home-tomorrow-time">${task.time || 'Sem hora'}</span><button type="button"
              class="home-tomorrow-task" data-action="edit-task" data-id="${task.id}">${task.title}</button></li>`,
          )}${habits.map(
            (habit) =>
              h`<li class="is-habit"><span class="home-tomorrow-time">Hábito</span><span>${habit.name}</span></li>`,
          )}</ul>`
    }
  </section>`;
}

// Check-in da manhã: duas perguntas opcionais. Com pouco tempo livre, vira "Dia apertado" com as 3 essenciais.
function homeCheckin(checkin, essentials, taskRow) {
  if (checkin.mode === 'tight') {
    return h`<section class="home-checkin is-tight" aria-labelledby="home-checkin-title">
      <div class="home-checkin-head"><h2 id="home-checkin-title">Dia apertado. Que tal focar nestas ${essentials.length || 3}?</h2>
        <button type="button" class="ibtn" data-action="checkin-dismiss" aria-label="Fechar sugestão">${icon('close', 16)}</button></div>
      ${
        essentials.length
          ? h`<ul class="list">${essentials.map((task) => taskRow(task, false))}</ul>`
          : h`<p class="home-checkin-empty">Nada para hoje. Aproveite o tempo que tiver.</p>`
      }
    </section>`;
  }
  if (checkin.mode !== 'ask') return '';
  const record = checkin.record || {};
  const group = (field, title, options) =>
    h`<div class="home-checkin-group" role="group" aria-label="${title}"><span class="home-checkin-label">${title}</span>
      <div class="home-checkin-options">${options.map(
        ([value, label]) => h`<button type="button" class="home-checkin-option" data-action="checkin-answer"
          data-field="${field}" data-v="${value}" aria-pressed="${String(record[field] === value)}">${label}</button>`,
      )}</div></div>`;
  return h`<section class="home-checkin" aria-labelledby="home-checkin-title">
    <div class="home-checkin-head"><h2 id="home-checkin-title">Como está seu dia?</h2>
      <button type="button" class="btn ghost sm" data-action="checkin-dismiss">Pular</button></div>
    ${group('energy', 'Energia', CHECKIN_ENERGY)}
    ${group('time', 'Tempo livre', CHECKIN_TIME)}
  </section>`;
}

// Diário de hoje: página em branco que salva sozinha. Com texto já escrito, o Início esconde o texto
// até a pessoa tocar em "Mostrar" (no app instalado, o desbloqueio do celular entra aqui).
function homeDiary({ entry, revealed, prompt, hasHistory }) {
  const text = entry?.text || '';
  const hidden = Boolean(text.trim()) && !revealed;
  return h`<section class="home-diary" aria-labelledby="home-diary-title">
    <div class="home-diary-head"><h2 id="home-diary-title" class="type-editorial-title">Diário de hoje</h2>${
      hasHistory
        ? h`<button type="button" class="btn ghost sm" data-action="diary-list-open">Dias anteriores</button>`
        : ''
    }</div>
    ${
      hidden
        ? h`<div class="home-diary-locked"><p>Seu texto de hoje está guardado.</p><button type="button" class="btn sm"
            data-action="diary-reveal">${icon('eye', 16)}Mostrar</button></div>`
        : h`${prompt ? h`<p class="home-diary-prompt">${prompt}</p>` : ''}<label class="sr" for="diary-text">Diário de hoje</label><textarea
            id="diary-text" class="home-diary-text" data-keep data-change="diary-text" maxlength="${DIARY_TEXT_MAX}" rows="4"
            placeholder="Escreva algo sobre hoje…">${text}</textarea>
          <div class="home-diary-foot">
            <div class="home-diary-moods" role="group" aria-label="Como foi o dia (opcional)">${DIARY_MOODS.map(
              ([
                value,
                symbol,
                label,
              ]) => h`<button type="button" class="home-diary-mood" data-action="diary-mood" data-v="${value}"
                aria-pressed="${String(entry?.mood === value)}" aria-label="${label}" title="${label}"><span aria-hidden="true">${symbol}</span></button>`,
            )}</div>
            ${prompt ? '' : h`<button type="button" class="home-diary-ask" data-action="diary-prompt">Sem ideia? Ver uma pergunta</button>`}
          </div>`
    }
  </section>`;
}
