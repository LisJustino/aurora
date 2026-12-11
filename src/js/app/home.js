import { h } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { addDays, fullDayLabel, pk, today } from '../utils/dates.js';
import { routePathFor } from '../core/router.js';
import { dailyBudgetRoom, netAccountBalance } from '../features/finance/calculations.js';
import { monthBudgetProgress } from '../features/planning/week-finance.js';
import {
  firstStepsState,
  fullDayInfo,
  homeAreaSuns,
  homeDaySun,
  homeNotices,
  checkinState,
  essentialTasks,
  isHomeNight,
  repeatedFixedExpenses,
  shouldCelebrateDay,
  tomorrowPlan,
  usualDailyCompletions,
} from '../features/home/home-today.js';
import { halfSun } from '../utils/half-sun.js';
import { dayPlanLine, needsYouItems, timelineRows } from '../features/home/home-plus.js';
import { habitInsights } from '../features/habits/insights.js';
import { pillPackDay } from '../features/cycle/goal.js';
import { focusIds } from '../features/planning/day-focus.js';
import { dayModel } from './my-day.js';
import { diaryEntryFor, diaryPromptFor } from '../features/home/diary.js';
import { habitStartedOnOrBefore } from '../features/habits/dates.js';
import { brl } from '../utils/currency.js';
import { todayTasks as selectTodayTasks } from '../features/planning/task-selection.js';
import { cycleDayNumber, cycleStats } from '../features/cycle/calculations.js';
import { hasCurrentCycleDataConsent } from '../services/cycle-consent.js';
import { normalizeProfileAppearance } from '../features/profile/model.js';
import {
  habitColor,
  habitDayOverview,
  habitIconKey,
  habitIsComplete,
  habitIsSkipped,
  isWaterHabit,
} from '../features/habits/model.js';
import { waterGoalForHabit, waterMlForDay } from '../features/habits/water-goal.js';
import { backupReminder } from '../features/backup/reminder.js';
import { renderHomeView } from '../features/home/view.js';
import { createHomeDaySummary } from '../features/home/day-summary.js';
import {
  calendarEventTaskKey,
  calendarEventsList,
  googleCalendarLoading,
  todayCalendarEvents,
} from './google-agenda.js';
import { AREAS, plural } from './core.js';
import { UPCOMING_WINDOW_DAYS, upcomingDueItems } from './finance-view.js';
import { saveSlicesWithRollback, snapshotSlices } from './persistence.js';
import { taskRow } from './render.js';
import { accountMenuControl, areaAvailable, areaOn, empty, profileAvatarMarkup, profileGreeting } from './shell.js';
import { accountSession, plannedTasks, S, settingsView, ui } from './state.js';
import { finMonthOf, finStartDay } from './finance-period.js';

// Páginas: Início, Planejar, Foco
export const todayTasks = () => selectTodayTasks(plannedTasks(), today());
export const habitCompletedFor = (habit, day) => habitIsComplete(habit, day);
const sampleBanner = () =>
  S.settings.prefs.sample && !ui.demo
    ? h`<div class="notice warn sample-banner" role="note">${icon('info', 18)}<div
      class="grow">Alguns itens aqui são exemplos de quando você entrou.</div><button class="btn sm"
      data-action="clear-sample">Apagar exemplos</button></div>`
    : '';

function homeHabitCheckins(highlightNext = false, onlyNext = false) {
  if (!areaOn('habits')) return '';
  const day = today();
  const overview = habitDayOverview(S.habits, day, habitCompletedFor, (habit, targetDay) =>
    habitIsSkipped(habit, targetDay, day),
  );
  const pending = overview.scheduled.filter(
    (habit) => !habitCompletedFor(habit, day) && !habitIsSkipped(habit, day, day),
  );
  if (!pending.length) return '';
  const nextHabit = highlightNext ? pending[0] : null;
  if (onlyNext && !nextHabit) return '';
  // Sequência de dias seguidos de cada hábito; "para quebrar" quando já passa de 3 dias e hoje ainda está aberto.
  const streaks = new Map(habitInsights(pending, day).habits.map((item) => [item.habit.id, item]));
  return h`<section class="card home-habit-checkins" aria-label="${onlyNext ? 'Próximo passo' : 'Hábitos de hoje'}">
    <div class="head"><h2>${onlyNext ? 'Próximo passo' : 'Hábitos de hoje'}</h2><a class="btn ghost sm"
      href="/habitos">Ver hábitos</a></div>
    <ul class="list">${(onlyNext ? [nextHabit] : pending).map((habit) => {
      const completed = habitCompletedFor(habit, day);
      const skipped = habitIsSkipped(habit, day, day);
      const water = isWaterHabit(habit);
      const waterCurrent = water ? waterMlForDay(S.water, day) : 0;
      const waterTarget = water ? waterGoalForHabit(habit, S.settings.prefs.waterGoalMl) : 0;
      const streak = streaks.get(habit.id);
      const subtitle = completed
        ? 'Concluído hoje'
        : skipped
          ? 'Dia pulado hoje'
          : water
            ? `${waterCurrent.toLocaleString('pt-BR')} de ${waterTarget.toLocaleString('pt-BR')} mL hoje`
            : 'Ainda não marcado';
      const streakNote =
        streak?.streak >= 2
          ? streak.atRisk
            ? `Marque hoje para manter ${streak.streak} dias seguidos`
            : `${streak.streak} dias seguidos`
          : '';
      return h`<li class="home-habit-row${habit.id === nextHabit?.id ? ' is-next' : ''}">
        <span class="home-habit-icon" style="--hc:${habitColor(habit)}">${icon(habitIconKey(habit), 18)}</span>
        <span class="grow"><b>${habit.name}</b><span
          class="small muted">${subtitle}</span>${
            streakNote
              ? h`<span class="home-habit-streak${streak.atRisk ? ' is-at-risk' : ''}">${icon('flame', 14)}${streakNote}</span>`
              : ''
          }${
            habit.id === nextHabit?.id
              ? h`<span
          class="home-next-step-label">Próximo passo</span>`
              : ''
          }</span>
        ${
          water && !completed && !skipped
            ? h`<button type="button" class="btn sm primary" data-action="water-quick" data-id="${habit.id}"
          data-ml="250">${icon('water', 16)}+250 mL</button>`
            : h`<button type="button" class="btn sm ${completed || skipped ? 'back' : 'primary'}"
          data-action="${skipped ? 'habit-skip' : 'habit-check'}" data-id="${habit.id}"
          aria-pressed="${String(completed || skipped)}">${icon(completed ? 'check' : skipped ? 'close' : 'plus', 16)}${completed ? 'Concluído' : skipped ? 'Desfazer pulo' : 'Marcar'}</button>`
        }
      </li>`;
    })}</ul>
  </section>`;
}

let homeFirstStepsSessionKey = '';
let homeFirstStepsRendered = false;
export function homeFirstTaskSlices() {
  const slices = ['tasks'];
  if (!S.tasks.length && homeFirstStepsRendered && !S.settings.prefs.firstStepsStarted) {
    S.settings.prefs.firstStepsStarted = true;
    slices.push('settings');
  }
  return slices;
}
function homeFirstSteps() {
  const sessionKey = accountSession?.user?.id || 'local';
  if (sessionKey !== homeFirstStepsSessionKey) {
    homeFirstStepsSessionKey = sessionKey;
    homeFirstStepsRendered = false;
  }
  const settings = settingsView();
  const prefs = settings.prefs;
  if (ui.preview || prefs.sample || prefs.firstStepsDismissed) return '';
  if (S.tasks.length && !prefs.firstStepsStarted && !homeFirstStepsRendered) return '';
  if (!S.tasks.length && !prefs.firstStepsStarted && !homeFirstStepsRendered) {
    homeFirstStepsRendered = true;
    const snapshot = snapshotSlices(['settings']);
    prefs.firstStepsStarted = true;
    saveSlicesWithRollback(['settings'], snapshot, false, 'o início do cartão de primeiros passos');
  }
  homeFirstStepsRendered = true;

  const state = firstStepsState({
    hasAccount: true,
    hasWaterGoal: S.habits.some((habit) => isWaterHabit(habit) && (habit.status || 'active') === 'active'),
    hasTask: S.tasks.length > 0,
  });
  if (state.complete) {
    const snapshot = snapshotSlices(['settings']);
    prefs.firstStepsDismissed = true;
    if (saveSlicesWithRollback(['settings'], snapshot, false, 'a conclusão dos primeiros passos')) return '';
  }
  const actions = {
    water: { action: 'first-steps-water', hint: 'Escolher quanto beber por dia' },
    task: { action: 'capture-open', hint: 'Toque para escrever' },
  };
  return h`<section class="home-first-steps" aria-labelledby="home-first-steps-title">
    ${halfSun({
      value: state.done,
      total: state.total,
      size: 'sm',
      big: `${state.done} de ${state.total}`,
      label: `Primeiros passos: ${state.done} de ${state.total} feitos.`,
      className: 'home-first-steps-sun',
    })}
    <div class="home-first-steps-body">
      <h2 id="home-first-steps-title">Três primeiros passos</h2>
      <ol class="home-first-steps-list">${state.steps.map((step) =>
        step.done
          ? h`<li class="is-complete"><span class="home-first-steps-mark" aria-hidden="true">${icon('check', 14)}</span><span>${step.label}<span class="sr">: feito</span></span></li>`
          : h`<li><button type="button" class="home-first-steps-action" data-action="${actions[step.id].action}"><span
              class="home-first-steps-mark" aria-hidden="true"></span><span><b>${step.label}</b><small>${actions[step.id].hint}</small></span>${icon('chevRight', 16)}</button></li>`,
      )}</ol>
      <button type="button" class="btn ghost sm home-first-steps-dismiss" data-action="first-steps-dismiss">Dispensar</button>
    </div>
  </section>`;
}

export function viewInicio() {
  const todayKey = today();
  const name = (S.settings.profile.preferredName || S.settings.profile.name).trim();
  const profileAppearance = normalizeProfileAppearance(settingsView().prefs.profileAppearance);
  const greeting = profileGreeting(profileAppearance.greeting);
  const tt = todayTasks(),
    pend = tt.filter((t) => !t.done);
  const calendarEvents = todayCalendarEvents({ respectFilters: false }).map((event) => {
    const key = calendarEventTaskKey(event);
    return {
      ...event,
      done: Boolean(key && S.tasks.find((task) => task.groupId === key)?.done),
    };
  });
  const pendingCalendarEvents = calendarEvents.filter((event) => !event.done);
  const calendarLoading = !calendarEvents.length && googleCalendarLoading();
  const overdue = pend.filter((t) => t.dueDate < todayKey);
  const dueToday = pend.filter((t) => t.dueDate === todayKey);
  const completed = tt.filter((t) => t.done);
  const optionalAreas = areaTiles();
  const homePrefs = settingsView().prefs;
  const homeLayout = homePrefs.homeLayout;
  const homeMessage = homePrefs.homeMessage;
  const sundayReview = pk(todayKey).getDay() === 0;
  const showHomeBlock = (id) => homeLayout.visible.includes(id);
  const homeBlockOrder = homeLayout.order;
  const emptyWorkspace =
    !S.tasks.length && !S.habits.some((habit) => (habit.status || 'active') === 'active') && !S.finance.accounts.length;
  const nextTask = showHomeBlock('today') ? overdue[0] || dueToday[0] : null;
  const habitsOverview = habitDayOverview(areaOn('habits') ? S.habits : [], todayKey, habitCompletedFor, (habit, day) =>
    habitIsSkipped(habit, day, todayKey),
  );
  const habitsToday = habitsOverview.scheduled;
  const habitsLeft = habitsOverview.planned - habitsOverview.completed;
  const hasOtherDayItems = tt.length > 0 || calendarEvents.length > 0;
  const habitNote = habitsToday.length
    ? habitsLeft && hasOtherDayItems
      ? ` ${plural(habitsLeft, 'Falta', 'Faltam')} ${habitsLeft} ${plural(habitsLeft, 'hábito', 'hábitos')}.`
      : habitsLeft
        ? ''
        : ' Hábitos de hoje em dia.'
    : '';
  const taskSummary = [
    overdue.length ? `${overdue.length} ${plural(overdue.length, 'tarefa atrasada', 'tarefas atrasadas')}` : '',
    dueToday.length ? `${dueToday.length} ${plural(dueToday.length, 'tarefa para hoje', 'tarefas para hoje')}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const lead =
    ((taskSummary && habitNote ? `${taskSummary}.` : taskSummary) ||
      (pendingCalendarEvents.length
        ? `${pendingCalendarEvents.length} ${plural(pendingCalendarEvents.length, 'evento pendente', 'eventos pendentes')} na agenda hoje.`
        : habitsLeft
          ? hasOtherDayItems
            ? 'Tarefas e agenda em dia.'
            : `Ainda há ${habitsLeft} ${plural(habitsLeft, 'hábito', 'hábitos')} para concluir hoje.`
          : !hasOtherDayItems
            ? 'Nada marcado para hoje.'
            : 'Tudo concluído por hoje. Aproveite o resto do dia.')) + habitNote;
  const waterTotal = waterMlForDay(S.water, todayKey);
  const waterHabit =
    S.habits.find((habit) => (habit.status || 'active') === 'active' && isWaterHabit(habit)) ||
    S.habits.find(isWaterHabit);
  const waterGoal = waterGoalForHabit(waterHabit, S.settings.prefs.waterGoalMl);
  const showWaterSummary =
    areaOn('habits') && (S.habits.some((habit) => isWaterHabit(habit) && habit.status === 'active') || waterTotal > 0);
  const showCycleSummary =
    !ui.preview && !S.settings.prefs.sample && areaOn('cycle') && hasCurrentCycleDataConsent(accountSession?.user);
  const showFinanceSummary = areaOn('finances') && S.finance.accounts.length > 0;
  const daySummary = createHomeDaySummary({
    todayTasks: tt,
    overdueTasks: overdue,
    dueTodayTasks: dueToday,
    calendarEvents,
    habits: areaOn('habits') ? habitsOverview : null,
    water: showWaterSummary ? { total: waterTotal, goal: waterGoal } : null,
    balance: showFinanceSummary
      ? {
          cents: netAccountBalance(S.finance.accounts, S.finance.tx),
          hidden: S.settings.prefs.financeValuesHidden,
        }
      : null,
    cycle: showCycleSummary
      ? {
          day: S.settings.prefs.cycleDiscreet
            ? null
            : cycleDayNumber(todayKey, cycleStats(S.cycleLog, S.cycle, todayKey).starts),
        }
      : null,
  });
  const upcomingDue = showFinanceSummary ? upcomingDueItems() : [];
  const financeUpcoming = upcomingDue.length
    ? {
        count: upcomingDue.length,
        cents: upcomingDue.reduce((sum, item) => sum + item.cents, 0),
        overdue: upcomingDue.filter((item) => item.date < todayKey).length,
        days: UPCOMING_WINDOW_DAYS,
        hidden: Boolean(S.settings.prefs.financeValuesHidden),
      }
    : null;
  const backupNotice =
    !ui.preview && !S.settings.prefs.sample
      ? backupReminder({
          lastBackup: S.settings.prefs.lastBackup,
          snoozedUntil: S.settings.prefs.backupReminderSnoozedUntil,
          recordCount: S.tasks.length + S.finance.tx.length + S.habits.length + Object.keys(S.cycleLog).length,
        })
      : null;

  // Sol do dia: tarefas + hábitos juntos. As pétalas caem só quando o último item é fechado aqui.
  const daySun = homeDaySun({ tasks: daySummary.tasks, habits: daySummary.habits });
  const sunNow = { day: todayKey, complete: Boolean(daySun?.complete), total: daySun?.total || 0 };
  const celebrate = shouldCelebrateDay(ui.homeSunLast, sunNow);
  ui.homeSunLast = sunNow;

  // Avisos: um por vez, na ordem de prioridade; o que foi fechado hoje não volta até amanhã.
  if (ui.homeNotices.day !== todayKey) ui.homeNotices = { day: todayKey, dismissed: [], index: 0 };
  const month = finMonthOf(todayKey);
  const budget = showFinanceSummary
    ? monthBudgetProgress(S.finance.tx, S.finance.budgets, month, undefined, finStartDay())
    : null;
  const notices = homeNotices({
    billsDueToday: upcomingDue.filter((item) => item.date === todayKey).length,
    billsOverdue: financeUpcoming?.overdue || 0,
    tasksOverdue: overdue.length,
    budgetsOver: budget?.over || [],
    monthName: pk(todayKey).toLocaleDateString('pt-BR', { month: 'long' }),
    billsUpcoming: financeUpcoming,
    backup: backupNotice,
    release: ui.releaseStrip,
    releaseCount: ui.releaseNotes?.total || 0,
    repeatedFixed: showFinanceSummary
      ? repeatedFixedExpenses({ recurring: S.finance.recurring, tx: S.finance.tx, month: todayKey.slice(0, 7) })
      : [],
    fullDay: fullDayInfo(overdue.length + dueToday.length, usualDailyCompletions(S.tasks, todayKey)),
    // Contas de hoje, vencidas e tarefas atrasadas ficam no bloco "Precisa de você hoje" quando ele aparece.
    dismissed: [
      ...ui.homeNotices.dismissed,
      ...(showHomeBlock('needs') ? ['bills-today', 'bills-overdue', 'tasks-overdue'] : []),
    ],
  });
  const noticeIndex = notices.length ? ui.homeNotices.index % notices.length : 0;

  // Noite: a partir das 20h ou com tudo feito, o Início mostra o que ficou aberto e a lista de amanhã.
  const night = isHomeNight(new Date().getHours(), Boolean(daySun?.complete));
  const tomorrowKey = addDays(todayKey, 1);
  const tomorrow = night
    ? tomorrowPlan({
        tasks: plannedTasks(),
        habits: areaOn('habits') ? S.habits : [],
        tomorrowKey,
        weekday: pk(tomorrowKey).getDay(),
        startedBy: habitStartedOnOrBefore,
      })
    : null;

  // Check-in da manhã: energia e tempo livre. Com pouco tempo, sugere as 3 essenciais.
  const checkin =
    ui.preview || S.settings.prefs.sample
      ? { mode: null }
      : checkinState({
          hour: new Date().getHours(),
          todayKey,
          checkins: S.checkins,
        });
  const essentials = checkin.mode === 'tight' ? essentialTasks(plannedTasks(), todayKey) : [];

  // Sóis pequenos das áreas ligadas; tocar abre a área.
  const budgetRoom = showFinanceSummary
    ? dailyBudgetRoom(S.finance.budgets, S.finance.tx, month, todayKey, finStartDay())
    : null;
  const areaSuns = homeAreaSuns({
    habits: daySummary.habits,
    water: daySummary.water,
    finance: showFinanceSummary
      ? {
          spentTodayCents: S.finance.tx
            .filter((item) => item.type === 'out' && item.date === todayKey)
            .reduce((sum, item) => sum + (Number.isFinite(item.cents) ? item.cents : 0), 0),
          perDayCents: budgetRoom?.hasLimits ? budgetRoom.perDayCents : 0,
          monthLimitCents: budgetRoom?.hasLimits ? budgetRoom.limitCents : 0,
          monthSpentCents: budgetRoom?.hasLimits ? budgetRoom.spentCents : 0,
          hidden: Boolean(S.settings.prefs.financeValuesHidden),
          format: brl,
        }
      : null,
    cycle: daySummary.cycle
      ? {
          day: daySummary.cycle.day,
          length: cycleStats(S.cycleLog, S.cycle, todayKey).avg,
          discreet: Boolean(S.settings.prefs.cycleDiscreet),
        }
      : null,
  });
  // O que precisa de você hoje: contas, fatura fechando, pílula, consulta e tarefas atrasadas.
  const cycleGoal = daySummary.cycle ? S.settings.prefs.cycleGoal || null : null;
  const pillToday = cycleGoal?.pill ? pillPackDay(cycleGoal.pill, todayKey) : null;
  const needs = showHomeBlock('needs')
    ? needsYouItems({
        todayKey,
        dues: upcomingDue.filter((item) => item.date <= todayKey),
        cards: showFinanceSummary
          ? S.finance.accounts
              .filter((account) => account.type === 'credit' && account.closingDay)
              .map((card) => ({ id: card.id, name: card.name, closingDay: card.closingDay }))
          : [],
        pill:
          pillToday && !pillToday.beforeStart && !pillToday.inPause && S.cycleLog[todayKey]?.medicationTaken !== true
            ? pillToday
            : null,
        appointments: cycleGoal?.appointments || [],
        overdueTasks: overdue.filter((task) => !String(task.groupId || '').startsWith('google-calendar:')),
        hidden: Boolean(S.settings.prefs.financeValuesHidden),
        money: brl,
      })
    : [];

  // A frase do dia pela hora: plano de manhã, o que vem à tarde e o balanço à noite.
  const nowDate = new Date();
  const nowTime = `${String(nowDate.getHours()).padStart(2, '0')}:${String(nowDate.getMinutes()).padStart(2, '0')}`;
  const ownTasks = tt.filter((task) => !String(task.groupId || '').startsWith('google-calendar:'));
  const taskById = new Map(plannedTasks().map((task) => [task.id, task]));
  const dayPlan = dayPlanLine({
    hour: nowDate.getHours(),
    now: nowTime,
    events: calendarEvents,
    tasks: ownTasks,
    habits: daySummary.habits,
    focus: focusIds(homePrefs.dayFocus, todayKey)
      .map((id) => taskById.get(id))
      .filter((task) => task && !task.done)
      .map((task) => task.title),
  });

  // Seu dia em horas: o que ainda vem hoje e os horários livres.
  let timeline = null;
  if (showHomeBlock('timeline')) {
    const model = dayModel(todayKey);
    const nowMinute = nowDate.getHours() * 60 + nowDate.getMinutes();
    const { rows, past } = timelineRows(model.blocks, model.slots, nowMinute);
    timeline = {
      rows,
      past,
      allDay: model.allDay.map((event) => event.title),
    };
  }

  // Registro de um toque: água, humor, sintoma e gasto.
  const quickLog = showHomeBlock('log')
    ? {
        water: areaOn('habits') && waterHabit && (waterHabit.status || 'active') === 'active' ? waterHabit.id : '',
        waterLabel: waterGoal
          ? `${(waterTotal / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} de ${(waterGoal / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L`
          : '',
        mood: diaryEntryFor(S.diary, todayKey)?.mood ?? null,
        symptom: Boolean(daySummary.cycle),
        expense: showFinanceSummary,
      }
    : null;

  return renderHomeView(
    {
      name,
      needs,
      // À noite o bloco Hoje já tem "Passar para amanhã"; a frase de cima não repete o botão.
      dayPlan: night && dayPlan?.action?.action === 'tasks-move-open-tomorrow' ? { ...dayPlan, action: null } : dayPlan,
      timeline,
      quickLog,
      profileAppearance,
      greeting,
      dateLabel: fullDayLabel(today()),
      daySummary,
      calendarEvents,
      pendingCalendarEvents,
      calendarLoading,
      homeMessage,
      // Com o dia completo, o sol já diz "Dia completo. Bom descanso."; a frase de cima não repete.
      lead: showHomeBlock('summary') && !daySun?.complete ? lead : '',
      tt,
      sundayReview,
      optionalAreas,
      overdue,
      dueToday,
      completed,
      nextTask,
      emptyWorkspace,
      openCompleted: ui.openDetails['home-completed'],
      financeAccountsCount: S.finance.accounts.length,
      financeUpcoming,
      daySun,
      celebrate,
      night,
      tomorrow,
      checkin,
      essentials,
      diary: {
        entry: diaryEntryFor(S.diary, todayKey),
        revealed: ui.diaryRevealed === todayKey,
        prompt: diaryPromptFor(todayKey, ui.diaryPrompt),
        day: todayKey,
        hasHistory: S.diary.some((entry) => entry.date < todayKey),
      },
      notice: notices[noticeIndex] || null,
      noticeCount: notices.length,
      areaSuns,
      showHomeBlock,
      homeBlockOrder,
    },
    {
      empty,
      homeFirstSteps,
      homeHabitCheckins,
      calendarEventsList,
      profileAvatarMarkup,
      sampleBanner,
      taskRow,
      accountMenu: accountMenuControl('home-account-menu').s,
    },
  );
}
function areaTiles() {
  const defs = [
    ['finances', 'wallet'],
    ['cycle', 'heart'],
  ].filter(([a]) => areaAvailable(a) && !areaOn(a));
  if (!defs.length) return '';
  return h`<div class="head"><h2 id="ar">Áreas opcionais</h2><a class="btn ghost sm"
    href="${routePathFor('config')}">Gerenciar</a></div><div class="tiles">${defs.map(
      ([a, ic]) => h`<button
    class="tile off" data-action="enable-area" data-area="${a}"><span class="mk"
    data-area="${a}">${icon(ic, 22)}</span><h3>${AREAS[a][0]}</h3><span class="v">Ativar</span><span
    class="s">${AREAS[a][1]}</span></button>`,
    )}</div>`;
}
