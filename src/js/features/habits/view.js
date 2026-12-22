import { areaLinks } from '../../utils/area-tabs.js';
import { areaPage, areaPagePath } from '../area-pages.js';
import { routePathFor } from '../../core/router.js';
import { DIAS, fullDayLabel, longDate, pk, shortDate, today } from '../../utils/dates.js';
import { waterGoalForHabit, waterMlForDay } from './water-goal.js';
import { dayArc } from '../../utils/day-arc.js';
import { habitStartedOnOrBefore } from './dates.js';
import { habitNoteFor } from './extras.js';
import { carriedForwardSummary, habitBestStreak, habitInsights } from './insights.js';
import { h, raw } from '../../utils/dom.js';
import { icon } from '../../utils/icons.js';
import { emptyState } from '../../utils/empty-state.js';
import {
  HABIT_TABS,
  HABIT_GRID_WEEK_MAX,
  HABIT_GRID_WEEK_MIN,
  featuredHabitSuggestions,
  filterSuggestedHabits,
  habitAmountFor,
  habitDayOverview,
  habitGridWeekDays,
  habitIsRestDay,
  habitIsSkipped,
  habitKind,
  habitReminderLabel,
  habitStackSuggestion,
  habitStats,
  habitWeeklyTarget,
  habitWeekQuantity,
  isWaterHabit,
  habitSuggestionTags,
  habitWeekDailyProgress,
  habitWeekOverview,
  habitWeekReview,
  isWeightHabit,
  remainingHabitSuggestions,
  SUGGESTED_HABIT_CATEGORIES,
  SUGGESTED_HABIT_TAGS,
  HABIT_MOMENTS,
  HABIT_MOMENT_KEYS,
} from './model.js';

const habitPageLink = (id, note) => ({
  text: areaPage('habitos', id).title,
  note,
  href: routePathFor(areaPagePath('habitos', id)),
});
export function renderHabitsView(dependencies) {
  const {
    S,
    ui,
    areaOn,
    gate,
    habitsTemplate,
    habitsTemplatePromise,
    habitsTemplateError,
    requestHabitsTemplate,
    weekStartDay,
    habitCompletedFor,
    plural,
    habitRow,
    habitManagementRow,
    habitMonthlyHistory,
    habitYearHeat,
    habitWaterTracker,
    habitBodyCard,
    habitRowMenu,
    habitColor,
    habitIconKey,
    waterSummary,
    waterAmountLabel,
    lastCupLabel,
    renderHabitsTemplate,
    cyclePhaseIdeas = null,
    pageHead = null,
  } = dependencies;
  const head =
    pageHead ||
    h`<header class="screen-head hab-head"><p class="hab-kicker">${fullDayLabel(today())}</p><h1>Hábitos</h1></header>`;

  if (!areaOn('habits')) return h`${head}${gate('habits', 'Hábitos')}`;
  if (!habitsTemplate) {
    if (!habitsTemplatePromise && !habitsTemplateError) requestHabitsTemplate();
    return habitsTemplateError
      ? h`${head}<section class="card"
        role="alert"><p>Não foi possível carregar a área de Hábitos.</p><button class="btn"
        data-action="retry-habits-template">Tentar novamente</button></section>`
      : h`${head}<section class="card habit-loading" role="status"
        aria-label="Carregando Hábitos"><span class="sr">Carregando Hábitos…</span><div
        aria-hidden="true"><span></span><span></span><span></span></div></section>`;
  }
  const suggestions = remainingHabitSuggestions(S.habits);
  const waterHabit = S.habits.find((habit) => (habit.status || 'active') === 'active' && isWaterHabit(habit));
  const hasActiveWaterHabit = Boolean(waterHabit);
  const currentDay = today();
  const waterTodayMl = waterMlForDay(S.water, currentDay);
  const featuredPool =
    !hasActiveWaterHabit && waterTodayMl > 0 ? suggestions.filter((item) => !isWaterHabit(item)) : suggestions;
  const previewIdeas = new Set(featuredHabitSuggestions(featuredPool).map(({ id }) => id));
  const firstUse = S.habits.length === 0;
  const defaultIdeaFilter =
    ui.habitIdeaCategory === 'all' && ui.habitIdeaTag === 'all' && !String(ui.habitIdeaQuery || '').trim();
  const initialIdeaPreview = firstUse && !ui.habitIdeasExpanded && defaultIdeaFilter;
  const live = S.habits.filter((habit) => (habit.status || 'active') !== 'archived');
  const activeLive = live.filter((habit) => (habit.status || 'active') === 'active');
  const pausedLive = live.filter((habit) => habit.status === 'paused');
  const allPaused = activeLive.length === 0 && pausedLive.length > 0;
  const archived = S.habits.filter((habit) => habit.status === 'archived');
  const weekStart = weekStartDay();
  const skippedForDay = (habit, day) => habitIsSkipped(habit, day, currentDay);
  const dailyProgress = habitWeekDailyProgress(live, currentDay, weekStart, habitCompletedFor, skippedForDay);
  const completeDays = dailyProgress.filter(({ day, complete }) => day <= currentDay && complete).length;
  const overview = habitWeekOverview(live, currentDay, weekStart, habitCompletedFor, skippedForDay);
  const weekReview = habitWeekReview(live, currentDay, weekStart, habitCompletedFor, skippedForDay);
  const todayOverview = habitDayOverview(live, today(), habitCompletedFor, (habit, day) =>
    habitIsSkipped(habit, day, today()),
  );
  const todays = todayOverview.scheduled;
  const skippedN = todayOverview.skipped;
  const eligibleToday = todayOverview.planned;
  const doneN = todayOverview.completed;
  const pct = eligibleToday ? Math.round((doneN / eligibleToday) * 100) : 0;
  const todaySummary = eligibleToday
    ? `${doneN} de ${eligibleToday} ${plural(eligibleToday, 'hábito', 'hábitos')} ${doneN === eligibleToday ? '— tudo feito!' : plural(eligibleToday, 'feito', 'feitos')}${skippedN ? `, ${skippedN} ${plural(skippedN, 'dia pulado', 'dias pulados')}` : ''}`
    : skippedN
      ? `${skippedN} ${plural(skippedN, 'dia pulado hoje', 'dias pulados hoje')}`
      : 'Nenhum hábito programado para hoje.';
  // A água tem o cartão próprio no topo; a lista de hoje fica só com os outros hábitos.
  const visibleTodays = todays.filter((habit) => !isWaterHabit(habit));
  // Frase que interpreta: a maior sequência em andamento, e se é o recorde.
  const streakLeader = visibleTodays
    .map((habit) => ({
      habit,
      streak: habitStats(habit, currentDay, weekStartDay(), (day) => habitCompletedFor(habit, day)).streak,
    }))
    .sort((a, b) => b.streak - a.streak)[0];
  const streakInsight =
    streakLeader && streakLeader.streak >= 3
      ? h`<aside class="insight habit-insight-line" style="--tint:var(--hab-soft);--tint-ink:var(--hab-ink)"><span aria-hidden="true">${icon(
          'fillLeaf',
          16,
        )}</span><span><b>${streakLeader.habit.name}:</b> ${streakLeader.streak} dias seguidos${
          streakLeader.streak >= habitBestStreak(streakLeader.habit, currentDay)
            ? ', sua maior sequência até agora'
            : ''
        }.</span></aside>`.s
      : '';
  const dayComplete = eligibleToday > 0 && doneN === eligibleToday;
  // No primeiro uso e em Sugestões as ideias são o único bloco da tela e já vêm abertas.
  const ideasOpen = firstUse || ui.habitTab === 'explorar' || ui.openDetails.ideas ? raw('open') : '';
  const suggestionGroups = SUGGESTED_HABIT_CATEGORIES.map((category) => ({
    ...category,
    habits: suggestions
      .filter((suggestion) => suggestion.category === category.id)
      .map((suggestion) => ({ ...suggestion, tags: habitSuggestionTags(suggestion) })),
  })).filter((category) => category.habits.length);
  const matchingIdeaIds = new Set(
    filterSuggestedHabits(suggestions, ui.habitIdeaCategory, ui.habitIdeaTag, ui.habitIdeaQuery).map(
      (suggestion) => suggestion.id,
    ),
  );
  // Ideias que combinam com a fase do ciclo de hoje (só quando o Ciclo pode aparecer fora dele).
  function phaseIdeasCard() {
    const phase = cyclePhaseIdeas?.(suggestions);
    if (!phase) return '';
    return h`<section class="card habit-phase-ideas" aria-labelledby="habit-phase-title">
      <h2 id="habit-phase-title">${phase.title}</h2>
      <p class="small muted">Hoje: ${phase.label}. ${phase.hint}</p>
      <div class="habit-phase-list">${phase.ideas.map(
        (idea) => h`<button type="button" class="chip" data-action="habit-idea" data-id="${idea.id}"
          aria-label="Personalizar e adicionar: ${idea.name}">${icon(habitIconKey(idea), 16)}${idea.name}</button>`,
      )}</div>
      <p class="fine">Sugestões gentis pelo seu ciclo, não orientação médica.</p>
    </section>`.s;
  }
  const insights = habitInsights(live, currentDay);
  const pct0 = (rate) => `${Math.round(rate * 100)}%`;
  const dayName = (index) => DIAS[index];
  function insightsSection() {
    const hasRate = insights.scheduled >= 8 && insights.rate !== null;
    if (!hasRate && !insights.atRisk.length) return '';
    return h`<section class="surface-open habit-insights" aria-labelledby="habit-insights-title">
      <div><h2 id="habit-insights-title">Como está indo</h2>${
        hasRate
          ? h`<p
        class="small muted">Nos últimos ${insights.windowDays} dias você cumpriu ${insights.completed} de ${insights.scheduled} ${plural(insights.scheduled, 'dia programado', 'dias programados')} (${pct0(insights.rate)}).</p>`
          : ''
      }</div>
      <ul class="habit-insight-list">
        ${insights.atRisk.map(
          ({ habit, streak }) => h`<li class="is-risk" style="--hc:${habitColor(habit)}"><span
          class="home-habit-icon">${icon(habitIconKey(habit), 18)}</span><p><b>${habit.name}</b> está com ${streak} dias seguidos. Marque hoje para manter a sequência.</p></li>`,
        )}
        ${insights.struggling.slice(0, 3).map(
          ({ habit, completed, scheduled, rate }) => h`<li
          style="--hc:${habitColor(habit)}"><span
          class="home-habit-icon">${icon(habitIconKey(habit), 18)}</span><p><b>${habit.name}</b> foi cumprido em ${completed} de ${scheduled} dias (${pct0(rate)}). Que tal reduzir os dias ou a meta?</p><button
          type="button" class="btn sm" data-action="habit-edit-open" data-id="${habit.id}"
          aria-label="Editar ${habit.name}">${icon('pencil', 15)}Ajustar</button></li>`,
        )}
        ${
          insights.hardestWeekday
            ? h`<li><span
          class="home-habit-icon">${icon('calendarCheck', 18)}</span><p>${dayName(insights.hardestWeekday.weekday)} é seu dia mais difícil (${pct0(insights.hardestWeekday.rate)}). ${dayName(insights.easiestWeekday.weekday)} é o melhor (${pct0(insights.easiestWeekday.rate)}).</p></li>`
            : ''
        }
        ${
          insights.solid.length
            ? h`<li><span
              class="home-habit-icon">${icon('flag', 18)}</span><p>Mais constante${insights.solid.length > 1 ? 's' : ''}: <b>${insights.solid
                .slice(0, 3)
                .map(({ habit }) => habit.name)
                .join(', ')}</b>.</p></li>`
            : ''
        }
        ${
          insights.bestStreak && insights.bestStreak.bestStreak >= 7
            ? h`<li><span
          class="home-habit-icon">${icon('flag', 18)}</span><p>Maior sequência: <b>${insights.bestStreak.habit.name}</b>, ${insights.bestStreak.bestStreak} dias seguidos.</p></li>`
            : ''
        }
      </ul>
    </section>`.s;
  }
  const parts = {
    'page-title': head.s,
    'water-tracker': !hasActiveWaterHabit && waterTodayMl > 0 ? waterSummary().s : '',
    'habit-dashboard-class': live.length ? 'has-week' : '',
    'today-summary': h`${todaySummary}`.s,
    'add-button': live.length
      ? h`<div class="habit-today-actions"><button type="button" class="btn sm"
        data-action="habit-other-open">${icon('calendarCheck', 15)}Registrar outro dia</button></div>`.s
      : '',
    'habit-insights': insightsSection(),
    'today-progress': eligibleToday
      ? h`<div class="habit-today-bar" role="progressbar" aria-label="Hábitos concluídos hoje, sem contar dias pulados"
        aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>`.s
      : '',
    'day-complete': dayComplete
      ? h`<div class="habit-day-complete${ui.habitCelebrationDay === today() ? ' is-celebrating' : ''}" role="status"
        aria-live="polite">${icon('check', 20)}<span><b>Dia concluído!</b><small>Você marcou todos os hábitos programados para hoje.</small></span></div>`
          .s
      : '',
    'todays-habits': visibleTodays.length
      ? habitListByMoment(visibleTodays, habitRow)
      : allPaused
        ? h`<div class="habit-pause-banner" role="status">${icon('pause', 20)}<div class="grow"><b>${
            S.settings.prefs.habitPause?.until
              ? `Pausados até ${new Date(`${S.settings.prefs.habitPause.until}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}`
              : 'Modo pausa ativo'
          }</b><p class="small muted">${S.settings.prefs.habitPause?.reason ? `${S.settings.prefs.habitPause.reason}. ` : ''}${
            S.settings.prefs.habitPause?.until ? 'Eles voltam sozinhos depois dessa data. ' : ''
          }As sequências ficam congeladas.</p></div><button type="button" class="btn primary sm" data-action="habits-resume-all">${icon('play', 15)}Voltar antes</button></div>`
            .s
        : emptyState({
            title: firstUse
              ? 'Seu primeiro hábito começa pequeno.'
              : live.length
                ? 'Nada programado para hoje.'
                : 'Nenhum hábito ativo no momento.',
            description: firstUse
              ? 'Escolha uma ideia que combine com você ou crie seu próprio hábito.'
              : live.length
                ? 'Os hábitos pausados ficam em Pausados; os programados para outros dias, na Semana.'
                : 'Crie um novo hábito ou restaure um arquivado na aba Pausados.',
            action: firstUse
              ? h`<button type="button" class="btn primary"
                  data-action="habit-new">${icon('plus', 16)}Criar primeiro hábito</button>`
              : live.length
                ? h`<button type="button" class="btn"
                  data-action="habit-tab" data-t="semana">${icon('grid', 16)}Ver a semana</button>`
                : h`<button type="button" class="btn"
                  data-action="habit-tab" data-t="pausados">${icon('pause', 16)}Ver arquivados</button>`,
            iconName: 'check',
            headingLevel: 'h3',
            className: 'habit-today-empty',
          }).s,
    'week-overview': live.length
      ? h`<section class="card habit-week-overview" aria-labelledby="habit-week-overview-title">
      <div class="habit-week-head">
        <div>
          <h2 id="habit-week-overview-title">Sua semana até agora</h2>
          <p class="small muted">${
            overview.planned
              ? `Você marcou ${overview.completed} de ${overview.planned} ${plural(overview.planned, 'dia programado', 'dias programados')} até hoje.`
              : 'Ainda não há dias ativos programados nesta semana.'
          }</p>
        </div>
        ${
          overview.planned
            ? h`<span class="habit-week-pct">${Math.round((overview.completed / overview.planned) * 100)}%</span>`
            : ''
        }
      </div>
      ${
        overview.planned
          ? h`<progress class="habit-progress-bar" value="${overview.completed}" max="${overview.planned}"
        aria-label="Consistência dos hábitos nesta semana"></progress>`
          : ''
      }
      <div class="habit-week-body">
        <div class="habit-week-chart">
          <h3>Ritmo diário</h3>
          <div class="habit-week-chart-grid">${dailyProgress.map(({ day, completed, planned, progress }) => {
            const percentage = Math.round(progress * 100);
            const isFuture = day > currentDay;
            const label = isFuture
              ? `${longDate(day)}: dia futuro`
              : planned
                ? `${longDate(day)}: ${completed} de ${planned} hábitos concluídos`
                : `${longDate(day)}: nenhum hábito programado`;
            return h`<div class="habit-week-chart-column${day === currentDay ? ' is-today' : ''}${isFuture ? ' is-future' : ''}">
              <span class="habit-week-chart-count" aria-hidden="true">${!isFuture && planned ? `${completed}/${planned}` : '·'}</span>
              <div class="habit-week-chart-bar${day === currentDay ? ' is-today' : ''}" role="img" aria-label="${label}">
                <span style="--week-fill:${percentage}%"></span>
              </div>
              <span class="habit-week-chart-day" aria-hidden="true">${DIAS[pk(day).getDay()]}</span>
            </div>`;
          })}</div>
          <span class="sr">Hábitos: ${completeDays} de 7 dias com todos os hábitos programados concluídos.</span>
        </div>
        ${
          weekReview.length
            ? h`<div class="habit-review">
          <h3>Cada hábito nesta semana</h3>
          <ul aria-label="Resumo semanal por hábito">${weekReview.map(
            ({ habit, completed, planned, weeklyTarget, goalMet }) => {
              const target = weeklyTarget ?? planned;
              const progress = target ? Math.min(completed, target) : 0;
              const summary =
                weeklyTarget !== null
                  ? `${completed} de ${weeklyTarget} na meta semanal, ${planned} ${plural(planned, 'dia programado', 'dias programados')} até hoje`
                  : planned
                    ? `${completed} de ${planned} ${plural(planned, 'dia programado', 'dias programados')} até hoje`
                    : 'Ainda sem dias programados nesta semana.';
              return h`<li style="--hc:${habitColor(habit)}">
              <span class="home-habit-icon">${icon(habitIconKey(habit), 18)}</span>
              <div class="habit-review-copy"><b>${habit.name}</b><p>${summary}</p>
                ${
                  target
                    ? h`<progress class="habit-progress-bar" value="${progress}" max="${target}"
                  aria-label="Progresso de ${habit.name} na meta semanal"></progress>`
                    : ''
                }
                ${goalMet ? h`<small>Meta semanal alcançada</small>` : ''}
              </div>
              <button type="button" class="btn sm ghost" data-action="habit-edit-open" data-id="${habit.id}"
                aria-label="Editar ${habit.name}">${icon('pencil', 15)}Editar</button>
            </li>`;
            },
          )}</ul>
        </div>`
            : ''
        }
      </div>
    </section>`.s
      : '',
    'habit-ideas': suggestions.length
      ? h`<details class="card habit-ideas${firstUse ? ' is-first-use' : ''}" id="${firstUse ? 'd-ideas-first' : 'd-ideas'}" ${ideasOpen}>
        <summary><span class="habit-summary-copy"><span
          class="habit-summary-title"><b>${firstUse ? 'Seu primeiro hábito começa pequeno' : 'Ideias de hábitos'}</b></span><small>${firstUse ? 'Toque numa ideia para ajustar do seu jeito, ou crie o seu do zero.' : 'Toque numa ideia para ajustar antes de adicionar.'}</small></span>${icon('chevDown', 18, 'chev')}</summary>
        <div class="habit-idea-tools" ${initialIdeaPreview ? raw('hidden') : ''}>
          <label class="search habit-idea-search"><span
            class="sr">Buscar ideias de hábitos</span>${icon('search', 18)}<input type="search"
            data-input="habit-ideas-search" value="${ui.habitIdeaQuery || ''}"
            placeholder="Buscar por nome ou descrição" autocomplete="off"></label>
          <div class="habit-idea-filter-grid">
            <label class="f"><span>Categoria</span><select data-change="habit-idea-category"
              aria-label="Categoria das ideias">
              <option value="all" ${ui.habitIdeaCategory === 'all' ? raw('selected') : ''}>Todas</option>
              ${SUGGESTED_HABIT_CATEGORIES.map(
                (category) => h`<option
                value="${category.id}" ${ui.habitIdeaCategory === category.id ? raw('selected') : ''}>${category.title}</option>`,
              )}
            </select></label>
            <label class="f"><span>Contexto</span><select data-change="habit-idea-context"
              aria-label="Contexto das ideias">
              <option value="all" ${ui.habitIdeaTag === 'all' ? raw('selected') : ''}>Qualquer</option>
              ${SUGGESTED_HABIT_TAGS.map(
                (tag) => h`<option
                value="${tag.id}" ${ui.habitIdeaTag === tag.id ? raw('selected') : ''}>${tag.title}</option>`,
              )}
            </select></label>
          </div>
          <div class="habit-idea-filter-status"><p class="small muted" data-habit-idea-count role="status"
            aria-live="polite">${matchingIdeaIds.size} ${plural(matchingIdeaIds.size, 'ideia encontrada', 'ideias encontradas')}</p><button
            type="button" class="btn ghost sm"
            data-action="habit-ideas-clear" ${matchingIdeaIds.size && (ui.habitIdeaCategory !== 'all' || ui.habitIdeaTag !== 'all' || ui.habitIdeaQuery) ? '' : raw('hidden')}>Limpar filtros</button></div>
        </div>
        ${emptyState({
          title: 'Nenhuma ideia encontrada.',
          description: 'Tente outra palavra ou limpe os filtros para ver outras opções.',
          action: h`<button type="button" class="btn primary" data-action="habit-ideas-clear">Limpar filtros</button>`,
          iconName: 'search',
          headingLevel: 'h3',
          className: 'habit-idea-empty',
          hidden: matchingIdeaIds.size > 0,
        })}
        <div class="habit-idea-categories${initialIdeaPreview ? ' is-preview' : ''}"
          id="habit-idea-categories">${suggestionGroups.map((category) => {
            const ideaVisible = (idea) =>
              matchingIdeaIds.has(idea.id) &&
              (ui.habitIdeasExpanded || !defaultIdeaFilter || previewIdeas.has(idea.id));
            return h`<section class="habit-idea-section"
          aria-labelledby="habit-ideas-${category.id}" ${category.habits.some(ideaVisible) ? '' : raw('hidden')}><h3
          id="habit-ideas-${category.id}">${category.title}</h3><div
          class="habit-idea-grid">${category.habits.map((idea) => {
            // Ideia em lista: ícone, nome inteiro e o que ela é. Tocar já abre o hábito preenchido para ajustar.
            return h`<article class="habit-idea"
          data-habit-idea data-preview="${previewIdeas.has(idea.id) ? 'false' : 'true'}"
          data-id="${idea.id}"
          data-tags="${idea.tags.map(({ id }) => id).join(' ')}" ${ideaVisible(idea) ? '' : raw('hidden')}
          style="--hc:${habitColor(idea)}"><button type="button" class="habit-idea-toggle" data-action="habit-idea"
          data-id="${idea.id}" aria-label="Personalizar e adicionar: ${idea.name}"><span
          class="habit-idea-icon">${icon(habitIconKey(idea), 20)}</span><span class="habit-idea-copy"><b>${idea.name}</b><small>${
            idea.description
          }</small></span>${icon('chevRight', 18, 'habit-idea-go')}</button></article>`;
          })}</div></section>`;
          })}</div>
        <button type="button" class="btn ghost sm habit-ideas-expand" data-action="habit-ideas-expand"
          aria-controls="habit-idea-categories"
          aria-expanded="${String(ui.habitIdeasExpanded)}" ${suggestions.length <= 4 || ui.habitIdeaCategory !== 'all' || ui.habitIdeaTag !== 'all' || ui.habitIdeaQuery ? raw('hidden') : ''}>${ui.habitIdeasExpanded ? 'Mostrar menos ideias' : `Ver todas as ${suggestions.length} ideias`}</button>
        ${
          firstUse
            ? h`<div class="habit-ideas-start"><button type="button" class="btn habit-ideas-blank"
          data-action="habit-new">${icon('plus', 16)}Criar um hábito do zero</button></div>`
            : ''
        }
      </details>`.s
      : '',
    'archived-habits': archived.length
      ? h`<details class="card habit-ideas habit-archived" id="d-archived" ${ui.openDetails.archived ? raw('open') : ''}>
        <summary><span class="habit-summary-copy"><span class="habit-summary-title"><b>Levados adiante</b><span
          class="habit-count">${archived.length}</span></span><small>Hábitos encerrados. Encerrar não apaga nada.</small></span>${icon('chevDown', 18, 'chev')}</summary>
        <ul class="habit-list">${archived.map(
          (habit) => h`<li class="habit-row is-off"
        style="--hc:${habitColor(habit)}"><span
        class="habit-circle is-static">${icon(habitIconKey(habit), 22)}</span><div class="habit-main"><span
        class="habit-title">${habit.name}</span><span class="habit-sub">${carriedForwardLine(habit)}</span></div><div
        class="habit-actions habit-actions--archived" role="group" aria-label="Ações de ${habit.name}"><button
        type="button" class="btn sm" data-action="habit-edit-open"
        data-id="${habit.id}">${icon('pencil', 15)}Editar</button><button type="button" class="btn sm"
        data-action="habit-restore" data-id="${habit.id}">${icon('undo', 15)}Voltar a acompanhar</button><button type="button"
        class="btn sm danger" data-action="habit-delete"
        data-id="${habit.id}">${icon('trash', 15)}Excluir</button></div></li>`,
        )}</ul></details>`.s
      : '',
  };
  // Abas antigas (antes da Semana no céu) continuam abrindo a aba certa.
  const legacyTab = { historico: 'constancia', gerenciar: 'hoje' }[ui.habitTab];
  const tab = HABIT_TABS.some(([key]) => key === (legacyTab || ui.habitTab)) ? legacyTab || ui.habitTab : 'hoje';
  const hasAny = S.habits.length > 0;
  const historyHabit = live.find((habit) => habit.id === ui.habitHistoryId) || live[0];
  const historySection = historyHabit
    ? h`<section class="card habit-history" style="--hc:${habitColor(historyHabit)}" aria-labelledby="habit-history-title">
      <div class="habit-history-head">
        <h2 id="habit-history-title" class="habit-section-title">Calendário de cada hábito</h2>
        <div class="habit-history-chips" role="group" aria-label="Escolha o hábito">${live.map(
          (habit) => h`<button type="button" class="chip habit-history-chip" data-action="habit-history-pick"
          data-id="${habit.id}" aria-pressed="${habit.id === historyHabit.id}"
          style="--hc:${habitColor(habit)}">${habit.name}</button>`,
        )}</div>
      </div>
      <div class="habit-history-body">
        ${habitMonthlyHistory(historyHabit)}${habitYearHeat(historyHabit)}
      </div>
    </section>`.s
    : '';
  const waterTracker = waterHabit
    ? habitWaterTracker(waterHabit).s
    : parts['water-tracker']
      ? habitWaterTracker(null).s
      : '';
  // Ações gerais da seção Hoje; cada hábito tem o próprio ⋯ na linha.
  const hojeSecActions =
    h`<details class="habit-menu voce-more"><summary class="iconbtn" aria-label="Mais ações de hábitos"
      title="Mais ações">${icon('more', 20)}</summary><div class="voce-more-panel" role="group" aria-label="Mais ações de hábitos">${
        live.length
          ? h`<button type="button" class="voce-more-item" data-action="habit-other-open">Registrar outro dia</button>${
              habitBodyCard().s
                ? ''
                : h`<button type="button" class="voce-more-item" data-action="body-weight-open">Acompanhar peso</button>`
            }`
          : ''
      }</div></details>`.s;
  // Sol do dia (protótipo): progresso de hoje incluindo a água quando programada.
  const waterGoal = waterHabit ? waterGoalForHabit(waterHabit, S.settings.prefs.waterGoalMl) : 0;
  const waterScheduled =
    Boolean(waterHabit) &&
    waterHabit.days.includes(pk(currentDay).getDay()) &&
    !habitIsSkipped(waterHabit, currentDay, currentDay);
  const waterDone = waterScheduled && waterTodayMl >= waterGoal;
  const heroTotal = eligibleToday + (waterScheduled ? 1 : 0);
  const heroDone = doneN + (waterDone ? 1 : 0);
  // O mesmo meio sol do Início: o arco mostra quantos hábitos do dia já foram feitos.
  const sunCard = h`<section class="card habit-sun-card hero-figure-card sun-meter" aria-label="Progresso de hoje">
    ${dayArc({
      done: heroDone,
      total: heroTotal,
      label: `${heroDone} de ${heroTotal} hábitos concluídos hoje`,
    })}
    <div class="sun-meter-copy"><p class="hero-cap">hábitos concluídos hoje</p></div>
    <span class="sr" role="status">${heroDone} de ${heroTotal} hábitos concluídos hoje.</span>
    ${raw(streakInsight)}
  </section>`;
  // Linha da água dentro da lista de hoje (protótipo): copos rápidos, outro tanto e o círculo da meta.
  const waterRow = waterHabit
    ? h`<div class="row habit-water-row" data-habit-id="${waterHabit.id}">
    <button type="button" class="habit-line-icon dot sm" style="--bg:var(--hab)" data-action="habit-detail-open"
      data-id="${waterHabit.id}" aria-label="Abrir a ficha de ${waterHabit.name}">${icon('droplet', 14)}</button>
    <div class="habit-main row-body"><span class="habit-title row-title">${waterHabit.name}</span><span
      class="habit-sub row-sub" id="water-val">${waterAmountLabel(waterTodayMl)} de ${waterAmountLabel(waterGoal)}, ${
        waterTodayMl >= waterGoal ? 'Meta atingida' : lastCupLabel()
      }</span></div>
    ${
      (waterHabit.status || 'active') === 'active'
        ? habitRowMenu(waterHabit, {
            canSkip: waterHabit.days.includes(pk(currentDay).getDay()) && !habitCompletedFor(waterHabit, currentDay),
            skippedToday: habitIsSkipped(waterHabit, currentDay, currentDay),
          })
        : ''
    }
    <span class="check-circle${waterTodayMl >= waterGoal ? ' is-done' : ''}" style="--c:var(--hab)" role="img"
      aria-label="${waterTodayMl >= waterGoal ? 'Meta de água atingida' : 'Meta de água ainda não atingida'}">${
        waterTodayMl >= waterGoal ? icon('check', 14) : ''
      }</span>
    ${
      ui.waterOther
        ? h`<form class="water-add-form habit-water-other" data-form="water-add" data-id="${waterHabit.id}">
          <label class="sr" for="water-amount-${waterHabit.id}">Quantidade em mL</label>
          <input id="water-amount-${waterHabit.id}" name="amount" type="number" min="1" max="10000" step="1" inputmode="numeric"
            placeholder="Quantos mL?" required data-keep><button type="submit" class="pill-btn primary">Adicionar</button></form>`
        : ''
    }
    <div class="habit-water-cups"><button type="button" class="pill-btn habit-water-pill" data-action="water-quick" data-id="${waterHabit.id}" data-ml="250"
      aria-label="Registrar 250 mL de água">+250ml</button>
    <button type="button" class="pill-btn habit-water-pill" data-action="water-quick" data-id="${waterHabit.id}" data-ml="500"
      aria-label="Registrar 500 mL de água">+500ml</button>
    <button type="button" class="pill-btn habit-water-pill" data-action="water-other"
      aria-expanded="${String(Boolean(ui.waterOther))}" aria-label="Registrar outra quantidade de água">Outro</button>${
        S.water.some((entry) => typeof entry?.at === 'string' && entry.at.startsWith(currentDay))
          ? h`<button type="button" class="habit-water-undo" data-action="water-undo" data-id="${waterHabit.id}" aria-label="Desfazer o último copo"
            title="Desfazer o último copo">${icon('undo', 16)}</button>`
          : ''
      }</div>
  </div>`.s
    : '';
  // "Hoje" (protótipo): sol à esquerda, lista de hoje à direita com a água na primeira linha.
  const todaySection = h`<div class="habit-hoje-grid">
    <div class="habit-col-main">${sunCard}</div>
    <div class="habit-col-side">
      ${raw(parts['day-complete'])}
      <section class="card habit-today" aria-labelledby="habit-today-title"><div class="screen-sec"><h2 id="habit-today-title">Hoje</h2>${raw(hojeSecActions)}</div>${raw(waterRow)}${raw(parts['todays-habits'])}</section>
      ${areaLinks('Mais em Hábitos', [
        habitPageLink('semana', 'Todos os hábitos, dia a dia'),
        habitPageLink('constancia', 'O calendário de cada hábito'),
        habitPageLink('conquistas', 'Sequências e marcos'),
        habitPageLink('pausados', 'Em pausa e arquivados'),
        habitPageLink('sugestoes', 'Ideias para começar'),
      ])}
    </div>
  </div>`.s;
  // Pausados: pausar/retomar em massa, a lista de pausados e os arquivados no fim.
  const pausedSection = h`<div class="habit-paused-view">
    ${
      activeLive.length || pausedLive.length
        ? h`<div class="habit-utility-bar" role="group" aria-label="Pausar ou retomar hábitos">${
            activeLive.length
              ? h`<button type="button" class="btn sm ghost"
        data-action="habits-pause-all">${icon('pause', 15)}Pausar todos</button>`
              : ''
          }${
            pausedLive.length
              ? h`<button type="button" class="btn sm ghost"
        data-action="habits-resume-all">${icon('play', 15)}Retomar pausados (${pausedLive.length})</button>`
              : ''
          }</div>`
        : ''
    }
    ${
      pausedLive.length
        ? h`<section class="card habit-paused" aria-labelledby="habit-paused-title">
      <header class="habit-today-head"><div><h2 id="habit-paused-title" class="habit-section-title">Em pausa <span
        class="habit-count">${pausedLive.length}</span></h2><p class="small muted">Pausa não é desistência. A sequência fica guardada.</p></div></header>
      <ul class="habit-management-list" aria-label="Hábitos pausados">${pausedLive.map((habit) =>
        habitManagementRow(habit),
      )}</ul>
    </section>`
        : emptyState({
            title: 'Nenhum hábito pausado.',
            description: 'Quando pausar um hábito, ele aparece aqui com a data de volta.',
            iconName: 'pause',
            headingLevel: 'h3',
          })
    }
    ${raw(parts['archived-habits'])}
  </div>`.s;
  const conquistasSection = parts['habit-insights']
    ? parts['habit-insights']
    : emptyState({
        title: 'Suas conquistas aparecem aqui.',
        description: 'Marque seus hábitos por alguns dias para ver sequências, marcos e desafios.',
        iconName: 'flag',
        headingLevel: 'h3',
      }).s;
  // Semana no céu: a grade hábitos × 7 dias, agrupada por momento do dia.
  function habitGridSection() {
    const weekStart = weekStartDay();
    const offset = Number.isInteger(ui.habitWeekOffset) ? ui.habitWeekOffset : 0;
    const days = habitGridWeekDays(currentDay, weekStart, offset);
    const mode = ui.habitGridMode === 'skip' || ui.habitGridMode === 'correct' ? ui.habitGridMode : 'mark';
    const gridHabits = activeLive;
    if (!gridHabits.length)
      return emptyState({
        title: 'Nenhum hábito ativo para a grade.',
        description: 'Quando você tiver um hábito ativo, a semana inteira aparece aqui para marcar dia a dia.',
        action: h`<button type="button" class="btn primary"
          data-action="habit-new">${icon('plus', 16)}Criar um hábito</button>`,
        iconName: 'grid',
        headingLevel: 'h3',
      }).s;
    const strip = h`<div class="habit-grid-strip" role="group" aria-label="Semana mostrada na grade">
      <button type="button" class="ibtn habit-grid-nav" data-action="habit-week-nav" data-n="-1"
        aria-label="Semana anterior" ${offset <= HABIT_GRID_WEEK_MIN ? raw('disabled') : ''}>${icon('chevLeft', 18)}</button>
      <div class="habit-grid-days">${days.map((day) => {
        const future = day > currentDay;
        const overview = habitDayOverview(gridHabits, day, habitCompletedFor, (habit, targetDay) =>
          habitIsSkipped(habit, targetDay, currentDay),
        );
        // Sete colunas estreitas no celular: só cabe "3/4". Dia sem hábito ou que ainda vem fica vazio.
        const label = !future && overview.planned ? `${overview.completed}/${overview.planned}` : '';
        return h`<span class="habit-grid-day${day === currentDay ? ' is-today' : ''}${future ? ' is-future' : ''}"><b>${DIAS[pk(day).getDay()]}</b><span>${pk(day).getDate()}</span><small>${label}</small></span>`;
      })}</div>
      <button type="button" class="ibtn habit-grid-nav" data-action="habit-week-nav" data-n="1"
        aria-label="Próxima semana" ${offset >= HABIT_GRID_WEEK_MAX ? raw('disabled') : ''}>${icon('chevRight', 18)}</button>
    </div>`;
    const modes = h`<div class="habit-grid-modes" role="group" aria-label="Modo de toque na grade">${[
      ['mark', 'Marcar'],
      ['skip', 'Hoje não'],
      ['correct', 'Corrigir (−)'],
    ].map(
      ([key, label]) => h`<button type="button" class="habit-grid-mode${mode === key ? ' is-on' : ''}"
        data-action="habit-grid-mode" data-m="${key}" aria-pressed="${mode === key}">${label}</button>`,
    )}</div>`;
    function weekStats(habit) {
      const scheduled = days.filter(
        (day) =>
          habitStartedOnOrBefore(habit, day) &&
          habit.days.includes(pk(day).getDay()) &&
          !habitIsSkipped(habit, day, currentDay),
      );
      const completed = scheduled.filter((day) => habitCompletedFor(habit, day)).length;
      return { scheduled: scheduled.length, completed };
    }
    function habitGridCell(habit, day) {
      const future = day > currentDay;
      const scheduled = habitStartedOnOrBefore(habit, day) && habit.days.includes(pk(day).getDay());
      const rest = scheduled && habitIsRestDay(habit, day);
      const skipped = scheduled && !rest && habitIsSkipped(habit, day, currentDay);
      const done = scheduled && !rest && habitCompletedFor(habit, day);
      const note = scheduled ? habitNoteFor(habit, day) : '';
      const proof = scheduled ? (habit.proofs || []).find((item) => item.day === day) : null;
      const kind = habitKind(habit);
      const water = isWaterHabit(habit);
      const weight = isWeightHabit(habit);
      let disc = '';
      let stateLabel = '';
      if (!scheduled) {
        disc = h`<span class="habit-grid-disc is-off" aria-hidden="true"></span>`;
        stateLabel = 'não programado';
      } else if (rest) {
        disc = h`<span class="habit-grid-disc is-rest" aria-hidden="true">${icon('moon', 16)}</span>`;
        stateLabel = 'descanso programado';
      } else if (skipped) {
        disc = h`<span class="habit-grid-disc is-skipped" aria-hidden="true">–</span>`;
        stateLabel = 'dia pulado';
      } else if (water) {
        const ml = waterMlForDay(S.water, day);
        const goal = waterGoalForHabit(habit, S.settings.prefs.waterGoalMl);
        const cups = Math.floor(ml / 250);
        const targetCups = Math.max(1, Math.round(goal / 250));
        const pct = goal ? Math.round(Math.min(100, (ml / goal) * 100)) : 0;
        disc = h`<span class="habit-grid-disc is-progress" style="--p:${pct}%" aria-hidden="true"><span
          class="habit-grid-inner">${cups}/${targetCups}</span></span>`;
        stateLabel = `${cups} de ${targetCups} copos de água`;
      } else if (kind === 'count') {
        const amount = habitAmountFor(habit, day);
        const target = habit.target || 1;
        const pct = Math.round(Math.min(100, (amount / target) * 100));
        const qty = habit.unit === 'min' ? `${amount}m` : `${amount}/${target}`;
        disc = h`<span class="habit-grid-disc is-progress" style="--p:${pct}%" aria-hidden="true"><span
          class="habit-grid-inner">${qty}</span></span>`;
        stateLabel = `${amount} de ${target}${habit.unit ? ` ${habit.unit}` : ''}`;
      } else if (done) {
        disc = h`<span class="habit-grid-disc is-done" aria-hidden="true">${icon('check', 16)}</span>`;
        stateLabel = 'feito';
      } else {
        disc = h`<span class="habit-grid-disc is-open" aria-hidden="true"></span>`;
        stateLabel = 'em aberto';
      }
      const photoStyle = proof ? ` style="--photo:url(${proof.photo})"` : '';
      const cellLabel = `${habit.name}, ${longDate(day)}: ${stateLabel}${note ? `. Anotação: ${note}` : ''}${
        proof ? '. Com foto de prova' : ''
      }. ${
        mode === 'skip'
          ? 'Tocar para marcar ou desmarcar o pulo.'
          : mode === 'correct'
            ? 'Tocar para corrigir.'
            : 'Tocar para marcar.'
      }`;
      const inner = h`${disc}${note ? h`<i class="habit-grid-note-dot" aria-hidden="true"></i>` : ''}`;
      const disabled = !scheduled || rest || (future && mode !== 'skip') || (weight && day !== currentDay);
      const cls = `habit-grid-cell${day === currentDay ? ' is-today' : ''}${future ? ' is-future' : ''}${proof ? ' has-photo' : ''}`;
      return disabled
        ? h`<span class="${cls}" role="img" aria-label="${cellLabel}"${raw(photoStyle)}>${inner}</span>`
        : h`<button type="button" class="${cls}" data-action="habit-grid-cell" data-id="${habit.id}"
          data-d="${day}" aria-label="${cellLabel}"${raw(photoStyle)}>${inner}</button>`;
    }
    function habitGridRow(habit) {
      const kind = habitKind(habit);
      const water = isWaterHabit(habit);
      const target = habitWeeklyTarget(habit);
      const stats = weekStats(habit);
      const pill = target ? `${stats.completed}/${target}` : `${stats.completed}/${stats.scheduled}`;
      const goalMet = target !== null && stats.completed >= target;

      const total = water
        ? Math.floor(days.reduce((sum, day) => sum + waterMlForDay(S.water, day), 0) / 250)
        : kind === 'count'
          ? habitWeekQuantity(habit, days)
          : 0;
      const totalLabel =
        water && total > 0
          ? `${total} ${plural(total, 'copo', 'copos')} na semana`
          : kind === 'count' && total > 0
            ? `${total}${habit.unit ? ` ${habit.unit}` : ''} na semana`
            : '';
      const metaButton =
        habit.days.length >= 3
          ? h`<button type="button" class="habit-grid-meta-btn" data-action="habit-meta-cycle"
        data-id="${habit.id}" aria-label="Meta semanal de ${habit.name}: ${
          target ? `${target} vezes por semana` : 'não definida'
        }. Tocar para mudar.">${target ? `meta ${target}×/sem` : 'meta semanal'}</button>`
          : '';
      const reminder = habitReminderLabel(habit);
      const subParts = [reminder, metaButton, totalLabel].filter(Boolean);
      let sub = h``;
      subParts.forEach((part, index) => {
        if (index) sub = h`${sub}${raw(', ')}`;
        sub = h`${sub}${part}`;
      });
      return h`<li class="habit-grid-row" data-habit-id="${habit.id}" style="--hc:${habitColor(habit)}">
      <div class="habit-grid-left">
        <span class="habit-drag-handle" tabindex="0" role="button" data-id="${habit.id}"
          aria-label="Arrastar para reordenar ${habit.name}. Setas para cima e para baixo movem o hábito.">${icon('grip', 20)}</span>
        <div class="habit-grid-main">
          <button type="button" class="habit-grid-name" data-action="habit-detail-open"
            data-id="${habit.id}">${habit.name}</button>
          ${sub.s ? h`<span class="habit-grid-sub">${sub}</span>` : ''}
        </div>
        <span class="habit-grid-pill${goalMet ? ' is-met' : ''}" aria-label="${pill} nesta semana">${pill}${goalMet ? icon('check', 13) : ''}</span>
      </div>
      <div class="habit-grid-cells" role="group" aria-label="Dias da semana de ${habit.name}">${days.map((day) => habitGridCell(habit, day))}</div>
    </li>`;
    }
    const groups = [...HABIT_MOMENTS, ['', 'Qualquer hora']]
      .map(([key, label]) => [
        key,
        label,
        gridHabits.filter((habit) => (HABIT_MOMENT_KEYS.includes(habit.moment) ? habit.moment : '') === key),
      ])
      .filter(([, , list]) => list.length);
    return h`<section class="card habit-grid" aria-label="Grade da semana">
      ${strip}
      ${modes}
      <div class="habit-grid-scroll">
        <div class="habit-grid-head" aria-hidden="true">
          <span class="habit-grid-head-left">Hábito</span>
          ${days.map(
            (day) =>
              h`<span class="habit-grid-head-day${day === currentDay ? ' is-today' : ''}">${DIAS[pk(day).getDay()]}</span>`,
          )}
        </div>
        ${groups.map(([key, label, list]) => {
          const doneToday = list.filter((habit) => habitCompletedFor(habit, currentDay)).length;
          return h`<div class="habit-grid-group" data-moment="${key}">
          <h3 class="habit-grid-group-title">${label} <span class="habit-grid-group-count">${doneToday} de ${list.length} hoje</span></h3>
          <ul class="habit-grid-rows" aria-label="Hábitos de ${label}">${list.map((habit) => habitGridRow(habit))}</ul>
        </div>`;
        })}
      </div>
    </section>`.s;
  }
  // Empilhar hábitos: quando o anterior foi feito hoje, a sugestão do próximo aparece.
  function habitGridStackCard() {
    const stack = habitStackSuggestion(live, currentDay, habitCompletedFor, (habit, day) =>
      habitIsSkipped(habit, day, currentDay),
    );
    if (!stack || ui.habitStackDismissed?.[stack.next.id] === currentDay) return '';
    return h`<section class="card habit-grid-stack" aria-label="Sugestão de hábito empilhado">
      <p><b>Depois de ${stack.after.name}, vem ${stack.next.name}.</b></p>
      <p class="small muted">Você empilhou este hábito depois de ${stack.after.name}.</p>
      <div class="habit-grid-stack-actions"><button type="button" class="btn primary sm"
        data-action="habit-stack-mark" data-id="${stack.next.id}">Marcar</button><button type="button"
        class="btn ghost sm" data-action="habit-stack-later" data-id="${stack.next.id}">Depois</button></div>
    </section>`.s;
  }
  // Leitura esperta da semana mostrada: o melhor dia, o hábito que pede atenção e os totais.
  function habitGridReading() {
    const weekStart = weekStartDay();
    const offset = Number.isInteger(ui.habitWeekOffset) ? ui.habitWeekOffset : 0;
    const days = habitGridWeekDays(currentDay, weekStart, offset);
    const thisWeek = offset === 0;
    const dayRates = days
      .filter((day) => day <= currentDay)
      .map((day) => {
        const overview = habitDayOverview(activeLive, day, habitCompletedFor, (habit, targetDay) =>
          habitIsSkipped(habit, targetDay, currentDay),
        );
        return {
          day,
          rate: overview.planned ? overview.completed / overview.planned : null,
          completed: overview.completed,
          planned: overview.planned,
        };
      })
      .filter((entry) => entry.rate !== null);
    const best = dayRates.length ? dayRates.reduce((a, b) => (b.rate > a.rate ? b : a)) : null;
    const attention = activeLive
      .map((habit) => {
        const scheduled = days.filter(
          (day) =>
            habitStartedOnOrBefore(habit, day) &&
            habit.days.includes(pk(day).getDay()) &&
            !habitIsSkipped(habit, day, currentDay),
        );
        const completed = scheduled.filter((day) => habitCompletedFor(habit, day)).length;
        return {
          habit,
          completed,
          planned: scheduled.length,
          rate: scheduled.length ? completed / scheduled.length : null,
        };
      })
      .filter((entry) => entry.rate !== null && entry.rate < 1)
      .sort((a, b) => a.rate - b.rate)[0];
    const totals = activeLive
      .map((habit) => {
        if (isWaterHabit(habit)) {
          const cups = Math.floor(days.reduce((sum, day) => sum + waterMlForDay(S.water, day), 0) / 250);
          return cups > 0 ? { habit, text: `${cups} ${plural(cups, 'copo', 'copos')} na semana` } : null;
        }
        if (habitKind(habit) !== 'count') return null;
        const total = habitWeekQuantity(habit, days);
        return total > 0 ? { habit, text: `${total}${habit.unit ? ` ${habit.unit}` : ''} na semana` } : null;
      })
      .filter(Boolean);
    if (!best && !attention && !totals.length) return '';
    const dayName = (iso) => ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'][pk(iso).getDay()];
    return h`<section class="card habit-grid-reading" aria-labelledby="habit-grid-reading-title">
      <h2 id="habit-grid-reading-title" class="habit-section-title">Leitura da semana</h2>
      <ul class="habit-grid-reading-list">
        ${best ? h`<li><span class="home-habit-icon">${icon('sun', 18)}</span><p><b>${dayName(best.day)} ${thisWeek ? 'está sendo' : 'foi'} o melhor dia</b>: ${best.completed} de ${best.planned} feitos.</p></li>` : ''}
        ${attention ? h`<li><span class="home-habit-icon">${icon('flag', 18)}</span><p><b>${attention.habit.name}</b> pede atenção: ${attention.completed} de ${attention.planned} ${thisWeek ? 'nesta' : 'nessa'} semana.</p></li>` : ''}
        ${totals.map(
          ({ habit, text }) =>
            h`<li><span class="home-habit-icon">${icon(habitIconKey(habit), 18)}</span><p>${text}.</p></li>`,
        )}
      </ul>
    </section>`.s;
  }
  // Em pausa, dentro da Semana: quem está pausado, a volta e o botão de retomar.
  function habitGridPausedCard() {
    if (!pausedLive.length) return '';
    return h`<section class="card habit-grid-paused" aria-labelledby="habit-grid-paused-title">
      <h2 id="habit-grid-paused-title" class="habit-section-title">Em pausa</h2>
      <ul class="habit-grid-paused-list">${pausedLive.map((habit) => {
        const stats = habitStats(habit, currentDay, weekStartDay(), (day) => habitCompletedFor(habit, day));
        const back = habit.pausedUntil ? `volta em ${shortDate(habit.pausedUntil)}` : 'sem prazo';
        return h`<li style="--hc:${habitColor(habit)}"><span class="home-habit-icon">${icon(habitIconKey(habit), 18)}</span><div><b>${habit.name}</b><p class="small muted">${back}${stats.streak >= 2 ? `, sequência de ${stats.streak} dias guardada` : ''}</p></div><button type="button" class="btn sm habit-grid-resume"
          data-action="habit-toggle-pause" data-id="${habit.id}">Retomar agora</button></li>`;
      })}</ul>
      <p class="small muted">Pausa não é desistência. A sequência fica guardada.</p>
    </section>`.s;
  }
  // Novo hábito dentro da própria Semana, com tipo, meta da semana, momento, descanso e lembrete.
  function habitGridNewForm() {
    return h`<section class="card habit-grid-new" aria-labelledby="habit-grid-new-title">
      <h2 id="habit-grid-new-title" class="habit-section-title">Novo hábito na grade</h2>
      <form class="form" data-form="habit-grid-new" novalidate>
        <label class="f full">Nome do hábito<input class="habit-grid-new-name" name="name" type="text"
          maxlength="60" placeholder="Ex.: tomar sol por 10 min" autocomplete="off" required></label>
        <fieldset class="habit-kind full"><legend>Tipo</legend><div class="seg" role="group"
          aria-label="Tipo do hábito">${[
            ['marcar', 'Marcar'],
            ['contar', 'Contar'],
            ['tempo', 'Tempo'],
          ]
            .map(
              ([value, label]) => h`<label class="habit-kind-option"><input type="radio" name="habitType"
            value="${value}" ${value === 'marcar' ? raw('checked') : ''}><span>${label}</span></label>`,
            )
            .join(
              '',
            )}</div><p class="small muted">Tempo é um hábito de contar em minutos (ex.: ler 10 minutos).</p></fieldset>
        <fieldset class="habit-kind full"><legend>Meta da semana</legend><div class="seg" role="group"
          aria-label="Meta da semana">${[3, 5, 7]
            .map(
              (n) => h`<label class="habit-kind-option"><input type="radio" name="weeklyGoal"
            value="${n}" ${n === 5 ? raw('checked') : ''}><span>${n}× por semana</span></label>`,
            )
            .join('')}</div></fieldset>
        <fieldset class="habit-kind full"><legend>Momento do dia</legend><div class="seg habit-grid-new-seg" role="group"
          aria-label="Momento do dia">${[
            ['', 'Qualquer hora'],
            ['morning', 'Manhã'],
            ['afternoon', 'Tarde'],
            ['evening', 'Noite'],
          ]
            .map(
              ([value, label]) => h`<label class="habit-kind-option"><input type="radio" name="moment"
            value="${value}" ${value === '' ? raw('checked') : ''}><span>${label}</span></label>`,
            )
            .join('')}</div></fieldset>
        <fieldset class="habit-schedule full"><legend>Descanso programado</legend><div
          class="habit-weekday-picker">${DIAS.map(
            (day, index) => h`<label><input type="checkbox" name="restDays"
          value="${index}"><span>${day}</span></label>`,
          )}</div><p class="small muted">Dias de descanso não contam como falta e não quebram a sequência.</p></fieldset>
        <label class="f">Lembrete<input name="reminder" type="time" value="09:00"></label>
        <div class="habit-grid-new-actions"><button type="submit" class="btn primary">Adicionar a grade</button>
          <button type="button" class="btn ghost sm" data-action="habit-bulk">${icon('note', 15)}Adicionar vários</button></div>
      </form>
    </section>`.s;
  }
  const panels = {
    hoje: `${waterHabit ? '' : waterTracker}${
      firstUse && suggestions.length ? parts['habit-ideas'] : todaySection
    }${habitBodyCard().s}`,
    explorar: `${phaseIdeasCard()}${parts['habit-ideas']}`,
    semana: `${habitGridSection()}${habitGridStackCard()}${habitGridReading()}${habitGridPausedCard()}${habitGridNewForm()}`,
    constancia: live.length
      ? `${parts['week-overview']}${historySection}`
      : emptyState({
          title: 'Ainda não há histórico para mostrar.',
          description: 'Quando você tiver hábitos ativos, o calendário de cada um aparece aqui.',
          iconName: 'calendarCheck',
          headingLevel: 'h3',
        }).s,
    conquistas: live.length
      ? `${conquistasSection}`
      : emptyState({
          title: 'Ainda não há conquistas para mostrar.',
          description: 'Quando você tiver hábitos ativos, as sequências e os marcos aparecem aqui.',
          iconName: 'flag',
          headingLevel: 'h3',
        }).s,
    pausados: `${pausedSection}`,
  };
  const slots = {
    'page-title': parts['page-title'],
    'habit-panel': `<div id="habit-panel" class="habit-panel" role="${hasAny ? 'tabpanel' : 'region'}" aria-label="Hábitos">${panels[hasAny ? tab : 'hoje']}</div>`,
  };
  return raw(renderHabitsTemplate(habitsTemplate, slots));
}

// "De 3 de março a 20 de novembro · 180 dias feitos · maior sequência de 21 · 74% dos dias"
function carriedForwardLine(habit) {
  const summary = carriedForwardSummary(habit);
  if (!summary.done) return 'Nenhum dia marcado.';
  const day = (key) =>
    new Date(`${key}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
  return [
    summary.from === summary.to ? day(summary.from) : `De ${day(summary.from)} a ${day(summary.to)}`,
    `${summary.done} ${summary.done === 1 ? 'dia feito' : 'dias feitos'}`,
    summary.best >= 2 ? `maior sequência de ${summary.best}` : '',
    `${summary.percent}% dos dias`,
  ]
    .filter(Boolean)
    .join(', ');
}

// Com algum hábito marcado para um momento do dia, a lista de hoje se divide em Manhã, Tarde, Noite e Qualquer hora.
function habitListByMoment(habits, habitRow) {
  const hasMoment = habits.some((habit) => HABIT_MOMENT_KEYS.includes(habit.moment));
  if (!hasMoment)
    return h`<ul class="habit-list" aria-label="Hábitos de hoje">${habits.map((habit) => habitRow(habit))}</ul>`.s;
  const groups = [...HABIT_MOMENTS, ['', 'Qualquer hora']]
    .map(([key, label]) => [
      label,
      habits.filter((habit) => (HABIT_MOMENT_KEYS.includes(habit.moment) ? habit.moment : '') === key),
    ])
    .filter(([, list]) => list.length);
  return groups
    .map(
      ([label, list]) =>
        h`<h3 class="habit-moment-title">${label}</h3><ul class="habit-list"
      aria-label="Hábitos de hoje: ${label}">${list.map((habit) => habitRow(habit))}</ul>`.s,
    )
    .join('');
}
