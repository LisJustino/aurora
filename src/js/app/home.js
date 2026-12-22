import { h } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { addDays, fullDayLabel, pk, today } from '../utils/dates.js';
import { routePathFor } from '../core/router.js';
import { dailyBudgetRoom, netAccountBalance } from '../features/finance/calculations.js';
import { monthBudgetProgress } from '../features/planning/week-finance.js';
import {
  FIRST_STEPS_VERSION,
  firstStepsState,
  fullDayInfo,
  homeAreaSuns,
  homeDaySun,
  homeNotices,
  checkinState,
  essentialTasks,
  isHomeNight,
  repeatedFixedExpenses,
  tomorrowPlan,
  usualDailyCompletions,
} from '../features/home/home-today.js';
import { hoursRows, needsYouItems } from '../features/home/home-plus.js';
import { habitInsights } from '../features/habits/insights.js';
import { pillPackDay } from '../features/cycle/goal.js';
import { dayModel } from './my-day.js';
import { weekFocusTask } from '../features/planning/week-prep.js';
import { weekInvite } from './week-prep.js';
import { diaryEntryFor, diaryPromptFor } from '../features/home/diary.js';
import { habitStartedOnOrBefore } from '../features/habits/dates.js';
import { brl } from '../utils/currency.js';
import { todayTasks as selectTodayTasks } from '../features/planning/task-selection.js';
import { cycleDayNumber, cycleStats } from '../features/cycle/calculations.js';
import { cyclePhaseDetails } from '../features/cycle/phases.js';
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
import { AREAS } from './core.js';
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
  if (ui.preview || prefs.sample) return '';

  const state = firstStepsState({
    hasTask: S.tasks.length > 0,
    hasExpense: S.finance.tx.length > 0,
    hasWaterGoal: S.habits.some((habit) => isWaterHabit(habit) && (habit.status || 'active') === 'active'),
    hasAccent: Boolean(settings.theme && settings.theme !== 'rose'),
    hasProfile: Boolean(S.settings.profile.preferredName?.trim()),
  });
  if (state.complete) {
    homeFirstStepsRendered = true;
    if (!prefs.firstStepsDismissed || prefs.firstStepsDismissedVersion !== FIRST_STEPS_VERSION) {
      const snapshot = snapshotSlices(['settings']);
      prefs.firstStepsDismissed = true;
      prefs.firstStepsDismissedVersion = FIRST_STEPS_VERSION;
      saveSlicesWithRollback(['settings'], snapshot, false, 'a conclusão dos primeiros passos');
    }
    return '';
  }
  if (prefs.firstStepsDismissed) {
    if (prefs.firstStepsDismissedVersion === FIRST_STEPS_VERSION) return '';
    // Passos novos desde a dispensa: reexibir uma vez, já registrando a versão atual.
    const snapshot = snapshotSlices(['settings']);
    prefs.firstStepsDismissed = false;
    prefs.firstStepsDismissedVersion = FIRST_STEPS_VERSION;
    saveSlicesWithRollback(['settings'], snapshot, false, 'a reexibição dos primeiros passos');
  }
  homeFirstStepsRendered = true;
  const actions = {
    task: { action: 'capture-open', hint: 'Anote algo do seu dia, do seu jeito', cta: 'Adicionar' },
    expense: { action: 'first-steps-finance', hint: 'Categoria e cartão, se quiser', cta: 'Lançar' },
    water: { action: 'first-steps-water', hint: 'E registre com um toque', cta: 'Beber água' },
    accent: { action: 'first-steps-appearance', hint: 'Em Ajustes › Personalização', cta: 'Personalizar' },
    profile: { action: 'first-steps-profile', hint: 'Foto e como quer ser chamada', cta: 'Completar' },
  };
  return h`<section class="home-first-steps card" aria-labelledby="home-first-steps-title">
    <div class="home-first-steps-body">
      <div class="home-first-steps-heading"><h2 id="home-first-steps-title">Primeiros passos</h2><span
        class="home-first-steps-progress">${state.done} de ${state.total}</span></div>
      <p class="home-first-steps-sub">Coisinhas para o Aurora ir ficando com a sua cara:</p>
      <ol class="home-first-steps-list">${state.steps.map((step) =>
        step.done
          ? h`<li class="is-complete"><span class="home-first-steps-mark" aria-hidden="true">${icon('check', 14)}</span><span>${step.label}<span class="sr">: feito</span></span></li>`
          : h`<li><button type="button" class="home-first-steps-action" data-action="${actions[step.id].action}"><span
              class="home-first-steps-mark" aria-hidden="true"></span><span><b>${step.label}</b><small>${actions[step.id].hint}</small></span><span
              class="home-first-steps-cta">${actions[step.id].cta}</span></button></li>`,
      )}</ol>
      <button type="button" class="btn ghost sm home-first-steps-dismiss" data-action="first-steps-dismiss">Dispensar por enquanto</button>
    </div>
  </section>`;
}

export function viewInicio() {
  const todayKey = today();
  const name = (S.settings.profile.preferredName || S.settings.profile.name).trim();
  const profileAppearance = normalizeProfileAppearance(settingsView().prefs.profileAppearance);
  const greeting = profileGreeting(profileAppearance.greeting);
  const calendarEvents = todayCalendarEvents({ respectFilters: false }).map((event) => {
    const key = calendarEventTaskKey(event);
    return {
      ...event,
      key,
      done: Boolean(key && S.tasks.find((task) => task.groupId === key)?.done),
    };
  });
  // Marcar um evento como feito cria uma tarefa-espelho. Com o evento na lista, ela não aparece de novo
  // nem conta duas vezes: quem conta é o próprio evento.
  const eventKeys = new Set(calendarEvents.map(calendarEventTaskKey).filter(Boolean));
  const tt = todayTasks().filter((task) => !eventKeys.has(task.groupId)),
    pend = tt.filter((t) => !t.done);
  const pendingCalendarEvents = calendarEvents.filter((event) => !event.done);
  const calendarLoading = !calendarEvents.length && googleCalendarLoading();
  const overdue = pend.filter((t) => t.dueDate < todayKey);
  const dueToday = pend.filter((t) => t.dueDate === todayKey);
  const completed = tt.filter((t) => t.done);
  const optionalAreas = areaTiles();
  const homePrefs = settingsView().prefs;
  const homeLayout = homePrefs.homeLayout;
  const weekFocus = weekFocusTask(S.settings.prefs.weekPlan, plannedTasks());
  const showHomeBlock = (id) => homeLayout.visible.includes(id);
  const homeBlockOrder = homeLayout.order;
  const emptyWorkspace =
    !S.tasks.length && !S.habits.some((habit) => (habit.status || 'active') === 'active') && !S.finance.accounts.length;
  // Etapa 3: cada coisa uma vez só — a próxima tarefa vive no Próximo passo e não volta em "Precisa de você hoje".
  const nextTaskId = (overdue[0] || dueToday[0])?.id || null;
  const habitsOverview = habitDayOverview(areaOn('habits') ? S.habits : [], todayKey, habitCompletedFor, (habit, day) =>
    habitIsSkipped(habit, day, todayKey),
  );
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

  // Sol do dia: tarefas + hábitos juntos.
  // Eventos da agenda contam como coisas do dia: com um compromisso ainda pela frente, o dia não está completo.
  const daySun = homeDaySun({
    tasks: {
      total: daySummary.tasks.total + daySummary.calendarEvents.total,
      done: daySummary.tasks.done + daySummary.calendarEvents.done,
    },
    habits: daySummary.habits,
  });

  // Avisos: um por vez, na ordem de prioridade; o que foi fechado hoje não volta até amanhã.
  if (ui.homeNotices.day !== todayKey) ui.homeNotices = { day: todayKey, dismissed: [], index: 0 };
  const month = finMonthOf(todayKey);
  const budget = showFinanceSummary
    ? monthBudgetProgress(
        S.finance.tx,
        S.finance.budgets,
        month,
        undefined,
        finStartDay(),
        S.settings.prefs.financeBudgetSettings,
      )
    : null;
  const usualCompletions = usualDailyCompletions(S.tasks, todayKey);
  const openTodayCount = overdue.length + dueToday.length;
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
    fullDay: fullDayInfo(openTodayCount, usualCompletions),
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
    ? dailyBudgetRoom(
        S.finance.budgets,
        S.finance.tx,
        month,
        todayKey,
        finStartDay(),
        S.settings.prefs.financeBudgetSettings,
      )
    : null;
  // Fase do ciclo para a linha do Ciclo: a mesma fonte da tela do Ciclo (cyclePhaseDetails),
  // em minúsculo; sem fase estimada, a linha usa "dia do ciclo".
  const cyclePhaseWord = (() => {
    if (!daySummary.cycle?.day) return null;
    const details = cyclePhaseDetails({
      day: todayKey,
      cycleDay: daySummary.cycle.day,
      stats: cycleStats(S.cycleLog, S.cycle, todayKey),
    });
    return (
      {
        menstruation: 'menstrual',
        follicular: 'folicular',
        fertile: 'fértil',
        ovulation: 'ovulação',
        luteal: 'lútea',
      }[details?.key] || null
    );
  })();
  const areaSuns = homeAreaSuns({
    tasks: daySummary.tasks,
    habits: daySummary.habits,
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
          phase: cyclePhaseWord,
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
        overdueTasks: overdue.filter(
          (task) => task.id !== nextTaskId && !String(task.groupId || '').startsWith('google-calendar:'),
        ),
        hidden: Boolean(S.settings.prefs.financeValuesHidden),
        money: brl,
      })
    : [];

  // Seu dia em horas: tarefas e eventos com hora, em lista, incluindo as concluídas.
  let hours = null;
  if (showHomeBlock('timeline')) {
    const model = dayModel(todayKey);
    hours = hoursRows(model.blocks);
  }

  // Registro de um toque: humor, sintoma e gasto. Sem água aqui: a água
  // continua no hábito de água, com +250 mL.
  const quickLog = showHomeBlock('log')
    ? {
        mood: diaryEntryFor(S.diary, todayKey)?.mood ?? null,
        symptom: Boolean(daySummary.cycle),
        expense: showFinanceSummary,
      }
    : null;

  // Linha do dia (direção A): hábitos de hoje (com o momento) e contas de hoje ou atrasadas.
  const dayHabits = areaOn('habits')
    ? habitsOverview.scheduled.map((habit) => {
        const water = isWaterHabit(habit);
        return {
          id: habit.id,
          name: habit.name,
          moment: habit.moment || '',
          color: habitColor(habit),
          iconKey: habitIconKey(habit),
          done: habitCompletedFor(habit, todayKey),
          skipped: habitIsSkipped(habit, todayKey, todayKey),
          water,
          waterLabel: water
            ? `${(waterTotal / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} de ${(waterGoal / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L`
            : '',
        };
      })
    : [];
  const dayDues = upcomingDue
    .filter((item) => item.date <= todayKey)
    .map((item) => ({
      id: item.id || item.cardId,
      label: item.label,
      late: item.date < todayKey,
      value: S.settings.prefs.financeValuesHidden ? '••••' : brl(item.cents),
    }));

  return renderHomeView(
    {
      dayHabits,
      dayDues,
      name,
      needs,
      hours,
      quickLog,
      profileAppearance,
      greeting,
      dateLabel: fullDayLabel(today()),
      daySummary,
      calendarEvents,
      pendingCalendarEvents,
      calendarLoading,
      tt,
      weekInvite: emptyWorkspace ? '' : weekInvite(),
      weekFocus,
      optionalAreas,
      overdue,
      dueToday,
      completed,
      emptyWorkspace,
      openCompleted: ui.openDetails['home-completed'],
      financeAccountsCount: S.finance.accounts.length,
      financeUpcoming,
      daySun,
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
      usualCompletions,
      fullDay: fullDayInfo(openTodayCount, usualCompletions),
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
