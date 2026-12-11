import { h, raw } from '../../utils/dom.js';
import { icon } from '../../utils/icons.js';
import { brl } from '../../utils/currency.js';
import { clockLabel, skyArtSvg, skyForHour } from '../../utils/sky.js';
import { halfSun } from '../../utils/half-sun.js';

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
    inbox,
    emptyWorkspace,
    openCompleted,
    optionalAreas,
    showHomeBlock,
    homeBlockOrder,
    financeUpcoming = null,
    backupNotice = null,
  } = model;
  const {
    areaGuideButton,
    empty,
    homeFirstSteps,
    homeHabitCheckins,
    profileAvatarMarkup,
    sampleBanner,
    calendarEventsList,
    taskRow,
  } = renderers;
  const todayTotal = daySummary.tasks.total;
  const todayDone = daySummary.tasks.done;
  const todayPercent = todayTotal ? Math.round((todayDone / todayTotal) * 100) : 0;
  const habitsPercent = daySummary.habits?.total
    ? Math.min(100, Math.round((daySummary.habits.done / daySummary.habits.total) * 100))
    : 0;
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
                  : inbox[0]
                    ? h`<div class="home-day-next-task has-quick-action"><button type="button"
                      class="chk p-${inbox[0].priority || 'normal'}" role="checkbox" aria-checked="false"
                      aria-label="Concluir: ${inbox[0].title}" data-action="toggle"
                      data-id="${inbox[0].id}"><span>${icon('check', 15)}</span></button><button type="button"
                      class="home-day-next-task-body" data-action="edit-task" data-id="${inbox[0].id}"
                      aria-label="Tarefa sem prazo: ${inbox[0].title}"><span><small>Sem prazo, ${inbox.length} ${inbox.length === 1 ? 'pendente' : 'pendentes'}</small><b>${inbox[0].title}</b></span>${icon('chevRight', 16)}</button></div>`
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
    quick: showHomeBlock('quick')
      ? h`<section class="card surface-open home-quick-card"
              aria-labelledby="home-quick-title">
          <div class="home-quick-copy"><div><h2 id="home-quick-title"
            class="type-editorial-title">O que entra no seu dia?</h2><p
            id="home-quick-help">${
              daySummary.balance && daySummary.water
                ? 'Enter adiciona. Vale “amanhã 14h”, “café 12,50” ou “água 300ml”.'
                : daySummary.balance
                  ? 'Enter adiciona. Vale “amanhã 14h” ou “café 12,50”.'
                  : daySummary.water
                    ? 'Enter adiciona. Vale “amanhã 14h” ou “água 300ml”.'
                    : 'Enter adiciona. Vale “amanhã 14h”.'
            }</p></div></div>
          <form class="home-quick-form" data-form="home-quick-task">
            <label class="sr" for="home-quick-title-input">Nova tarefa ou compromisso</label>
            <input id="home-quick-title-input" data-quick-capture name="title" type="text" maxlength="120" autocomplete="off"
              enterkeyhint="done" placeholder="Ex.: revisar apresentação amanhã 14h"
              aria-describedby="home-quick-help home-quick-date-preview" required>
            <button class="btn primary home-quick-submit" type="submit" disabled>${icon('plus', 16)}Adicionar</button>
            <span id="home-quick-date-preview" class="home-quick-date badge" data-quick-preview aria-live="polite">Hoje</span>
          </form>
        </section>`
      : '',
    today: showHomeBlock('today')
      ? h`<div class="home-today-block">
          ${journey}
          <div class="home-bento-strip" aria-label="Pulso de hoje">
            <a class="home-bento-tile home-bento-tile--plan" href="/planejar" style="--bento-pct:${todayPercent}%">
              <div class="home-bento-top"><span class="home-bento-icon" aria-hidden="true">${icon('calendarCheck', 16)}</span><span
                class="home-bento-label">Tarefas</span></div>
              <b class="home-bento-value">${todayDone}/${todayTotal}</b>
              <span class="home-bento-sub">${todayTotal ? `${todayPercent}% concluído hoje` : 'Dia livre'}</span>
              ${todayTotal ? h`<span class="home-bento-progress" aria-hidden="true"><span></span></span>` : ''}
            </a>
            ${
              daySummary.water
                ? h`<a class="home-bento-tile home-bento-tile--water" href="/habitos" style="--bento-pct:${daySummary.water.percent}%">
              <div class="home-bento-top"><span class="home-bento-icon" aria-hidden="true">${icon('water', 16)}</span><span
                class="home-bento-label">Hidratação</span></div>
              <b class="home-bento-value">${daySummary.water.percent}%</b>
              <span class="home-bento-sub">${daySummary.water.total.toLocaleString('pt-BR')} / ${daySummary.water.goal.toLocaleString('pt-BR')} mL</span>
              <span class="home-bento-progress" aria-hidden="true"><span></span></span>
            </a>`
                : ''
            }
            ${
              daySummary.balance
                ? h`<a class="home-bento-tile home-bento-tile--finances" href="/financas">
              <div class="home-bento-top"><span class="home-bento-icon" aria-hidden="true">${icon('wallet', 16)}</span><span
                class="home-bento-label">Saldo atual</span></div>
              <b class="home-bento-value home-bento-value--money">${daySummary.balance.hidden ? '••••' : brl(daySummary.balance.cents)}</b>
              <span class="home-bento-sub">${financeUpcoming ? `${financeUpcoming.count} a vencer em ${financeUpcoming.days}d` : 'Contas em dia'}</span>
            </a>`
                : ''
            }
            ${
              daySummary.cycle
                ? h`<a class="home-bento-tile home-bento-tile--cycle" href="/ciclo">
              <div class="home-bento-top"><span class="home-bento-icon" aria-hidden="true">${icon('heart', 16)}</span><span
                class="home-bento-label">Ciclo</span></div>
              <b class="home-bento-value">${daySummary.cycle.day !== null ? `Dia ${daySummary.cycle.day}` : '—'}</b>
              <span class="home-bento-sub">Acompanhamento ativo</span>
            </a>`
                : ''
            }
            ${
              daySummary.habits
                ? h`<a class="home-bento-tile home-bento-tile--habits" href="/habitos" style="--bento-pct:${habitsPercent}%">
              <div class="home-bento-top"><span class="home-bento-icon" aria-hidden="true">${icon('check', 16)}</span><span
                class="home-bento-label">Hábitos</span></div>
              ${
                daySummary.habits.total
                  ? h`<b class="home-bento-value">${daySummary.habits.done}/${daySummary.habits.total}</b>
              <span class="home-bento-sub">${daySummary.habits.remaining ? `Faltam ${daySummary.habits.remaining}` : 'Todos feitos'}</span>
              <span class="home-bento-progress" aria-hidden="true"><span></span></span>`
                  : h`<b class="home-bento-value is-muted">Nenhum hoje</b>
              <span class="home-bento-sub">Criar hábito</span>`
              }
            </a>`
                : ''
            }
          </div>
          <section class="home-today-card" aria-labelledby="th"><div class="head"><div><h2 id="th"
            class="type-editorial-title">Hoje</h2></div></div>
            ${
              completed.length && !overdue.length && !dueToday.length && !pendingCalendarEvents.length
                ? h`<div class="home-day-complete"
              role="status">${icon('check', 20)}<div><b>Dia concluído</b><p>Você terminou as tarefas de hoje. Amanhã é um novo começo.</p></div></div>`
                : ''
            }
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
                      ? 'Adicione sua primeira tarefa pelo campo “O que entra no seu dia?”.'
                      : 'Inclua uma prioridade no Planejar.',
                    emptyWorkspace
                      ? ''
                      : h`<a class="btn" href="/planejar">${icon('list', 16)}Ver tarefas no Planejar</a>`,
                    'calendarCheck',
                  )
            }
          </section>
        </div>`
      : '',
    habits: showHomeBlock('habits') ? h`<div class="home-habits-block">${homeHabitCheckins(false)}</div>` : '',
  };
  const orderedBlocks = (homeBlockOrder || ['quick', 'today', 'habits', 'summary']).map(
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
      }<i>.</i></h1><div class="home-head-controls"><span class="date home-head-date">${dateLabel}</span>${areaGuideButton('inicio')}</div></div><div
      class="home-head-meta">${lead ? h`<p class="lead home-head-line">${lead}</p>` : ''}${
        // O dia aparece como o meio sol sobre o horizonte, a mesma forma da logo.
        todayTotal
          ? halfSun({
              value: todayDone,
              total: todayTotal,
              size: 'md',
              big: `${todayDone} de ${todayTotal}`,
              small: todayDone === todayTotal ? 'tudo feito' : 'para hoje',
              label:
                todayDone === todayTotal
                  ? `Hoje: ${todayTotal} de ${todayTotal} ${todayTotal === 1 ? 'tarefa feita' : 'tarefas feitas'}. Dia completo.`
                  : `Hoje: ${todayDone} de ${todayTotal} ${todayTotal === 1 ? 'tarefa feita' : 'tarefas feitas'}. ${todayTotal - todayDone === 1 ? 'Falta 1' : `Faltam ${todayTotal - todayDone}`}.`,
              className: 'home-head-sun',
            })
          : ''
      }</div>${
        homeMessage
          ? h`<p
      class="home-personal-message">${homeMessage}</p>`
          : ''
      }</div></header>
    ${homeFirstSteps()}
    ${sampleBanner()}
    ${
      backupNotice
        ? h`<aside class="notice home-backup-reminder"
      role="status">${icon('alert', 18)}<span>${backupNotice.never ? 'Você ainda não fez um backup dos seus dados.' : `Faz ${backupNotice.days} dias desde o seu último backup.`} Uma cópia extra protege contra perdas.</span><span
      class="home-backup-actions"><button type="button" class="btn sm primary"
      data-action="export">Fazer backup</button><button type="button" class="btn sm ghost"
      data-action="backup-snooze">Lembrar em 7 dias</button></span></aside>`
        : ''
    }
    <div class="home-dashboard no-optional-areas">
      <div class="home-primary">${orderedBlocks}</div>
    </div>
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
