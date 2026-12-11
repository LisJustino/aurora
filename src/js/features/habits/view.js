import { DIAS, longDate, pk, today } from '../../utils/dates.js';
import { waterMlForDay } from './water-goal.js';
import { carriedForwardSummary, habitBestStreak, habitInsights } from './insights.js';
import { h, raw } from '../../utils/dom.js';
import { icon } from '../../utils/icons.js';
import { emptyState } from '../../utils/empty-state.js';
import {
  HABIT_TABS,
  featuredHabitSuggestions,
  filterSuggestedHabits,
  habitDayOverview,
  habitIsSkipped,
  habitStats,
  isWaterHabit,
  habitSuggestionTags,
  habitWeekDailyProgress,
  habitWeekOverview,
  habitWeekReview,
  remainingHabitSuggestions,
  SUGGESTED_HABIT_CATEGORIES,
  SUGGESTED_HABIT_TAGS,
  HABIT_MOMENTS,
  HABIT_MOMENT_KEYS,
} from './model.js';

export function renderHabitsView(dependencies) {
  const {
    S,
    ui,
    areaOn,
    areaPageTitle,
    gate,
    habitsTemplate,
    habitsTemplatePromise,
    habitsTemplateError,
    requestHabitsTemplate,
    weekStartDay,
    habitCompletedFor,
    plural,
    habitRow,
    habitManageRow,
    habitManagementRow,
    habitMonthlyHistory,
    habitYearHeat,
    habitWaterTracker,
    habitBodyCard,
    habitColor,
    habitIconKey,
    waterSummary,
    renderHabitsTemplate,
    cyclePhaseIdeas = null,
  } = dependencies;

  if (!areaOn('habits')) return h`${areaPageTitle('habitos', 'Hábitos')}${gate('habits', 'Hábitos')}`;
  if (!habitsTemplate) {
    if (!habitsTemplatePromise && !habitsTemplateError) requestHabitsTemplate();
    return habitsTemplateError
      ? h`${areaPageTitle('habitos', 'Hábitos')}<section class="card"
        role="alert"><p>Não foi possível carregar a área de Hábitos.</p><button class="btn"
        data-action="retry-habits-template">Tentar novamente</button></section>`
      : h`${areaPageTitle('habitos', 'Hábitos')}<section class="card habit-loading" role="status"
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
    ? `${doneN} de ${eligibleToday} ${plural(eligibleToday, 'hábito', 'hábitos')} ${doneN === eligibleToday ? '— tudo feito!' : plural(eligibleToday, 'feito', 'feitos')}${skippedN ? ` · ${skippedN} ${plural(skippedN, 'dia pulado', 'dias pulados')}` : ''}`
    : skippedN
      ? `${skippedN} ${plural(skippedN, 'dia pulado hoje', 'dias pulados hoje')}`
      : 'Nenhum hábito programado para hoje.';
  // A água tem o cartão próprio no topo; a lista de hoje fica só com os outros hábitos.
  const visibleTodays = todays.filter((habit) => !isWaterHabit(habit));
  const checkableToday = visibleTodays.filter(
    (habit) => (habit.status || 'active') === 'active' && !habitIsSkipped(habit, currentDay, currentDay),
  );
  const listDone = checkableToday.filter((habit) => habitCompletedFor(habit, currentDay)).length;
  // Frase que interpreta: a maior sequência em andamento, e se é o recorde.
  const streakLeader = visibleTodays
    .map((habit) => ({
      habit,
      streak: habitStats(habit, currentDay, weekStartDay(), (day) => habitCompletedFor(habit, day)).streak,
    }))
    .sort((a, b) => b.streak - a.streak)[0];
  const streakInsight =
    streakLeader && streakLeader.streak >= 3
      ? h`<p class="screen-insight habit-insight-line" style="--tint-ink:var(--area-habits)">${icon('sparkles', 18)}<span><b>${
          streakLeader.habit.name
        }:</b> ${streakLeader.streak} dias seguidos${
          streakLeader.streak >= habitBestStreak(streakLeader.habit, currentDay)
            ? ', sua maior sequência até agora'
            : ''
        }.</span></p>`.s
      : '';
  const dayComplete = eligibleToday > 0 && doneN === eligibleToday;
  // No primeiro uso as ideias são o único bloco da tela e já vêm abertas.
  const ideasOpen = firstUse || ui.openDetails.ideas ? raw('open') : '';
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
              class="home-habit-icon">${icon('sparkles', 18)}</span><p>Mais constante${insights.solid.length > 1 ? 's' : ''}: <b>${insights.solid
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
    'page-title': h`${areaPageTitle(
      'habitos',
      'Hábitos',
      // Sem nenhum hábito, a tela já oferece as ideias e "Criar um hábito do zero": o "Novo" do topo só repetiria.
      firstUse
        ? ''
        : h`<button type="button" class="btn habit-new-pill" data-action="habit-new" aria-label="Novo hábito">${icon('plus', 16)}Novo</button>`,
    )}`.s,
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
                ? 'Os hábitos pausados e os programados para outros dias ficam em Gerenciar.'
                : 'Crie um novo hábito ou restaure um arquivado na aba Gerenciar.',
            action: firstUse
              ? h`<button type="button" class="btn primary"
                  data-action="habit-new">${icon('plus', 16)}Criar primeiro hábito</button>`
              : h`<button type="button" class="btn"
                  data-action="habit-tab" data-t="gerenciar">${icon('list', 16)}${live.length ? 'Ver hábitos' : 'Ver arquivados'}</button>`,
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
                  ? `${completed} de ${weeklyTarget} na meta semanal · ${planned} ${plural(planned, 'dia programado', 'dias programados')} até hoje`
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
          class="habit-summary-title"><b>${firstUse ? 'Seu primeiro hábito começa pequeno' : 'Ideias de hábitos'}</b></span><small>${firstUse ? 'Toque numa ideia para ajustar do seu jeito, ou crie o seu do zero.' : `Encontre uma ideia e personalize antes de adicionar. ${suggestions.length} ideias.`}</small></span>${icon('chevDown', 18, 'chev')}</summary>
        <div class="habit-idea-tools" ${initialIdeaPreview ? raw('hidden') : ''}>
          <label class="search habit-idea-search"><span
            class="sr">Buscar ideias de hábitos</span>${icon('search', 18)}<input type="search"
            data-input="habit-ideas-search" value="${ui.habitIdeaQuery || ''}"
            placeholder="Buscar por nome ou descrição" autocomplete="off"></label>
          <div class="habit-idea-filter-grid">
            <label class="f"><span>Categoria</span><select data-change="habit-idea-category"
              aria-label="Categoria das ideias">
              <option value="all" ${ui.habitIdeaCategory === 'all' ? raw('selected') : ''}>Todas as categorias</option>
              ${SUGGESTED_HABIT_CATEGORIES.map(
                (category) => h`<option
                value="${category.id}" ${ui.habitIdeaCategory === category.id ? raw('selected') : ''}>${category.title}</option>`,
              )}
            </select></label>
            <label class="f"><span>Contexto</span><select data-change="habit-idea-context"
              aria-label="Contexto das ideias">
              <option value="all" ${ui.habitIdeaTag === 'all' ? raw('selected') : ''}>Qualquer contexto</option>
              ${SUGGESTED_HABIT_TAGS.map(
                (tag) => h`<option
                value="${tag.id}" ${ui.habitIdeaTag === tag.id ? raw('selected') : ''}>${tag.title}</option>`,
              )}
            </select></label>
          </div>
          <p class="small muted">Busque por palavra ou combine categoria e contexto.</p>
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
  const tab = HABIT_TABS.some(([key]) => key === ui.habitTab) ? ui.habitTab : 'hoje';
  const hasAny = S.habits.length > 0;
  // Em "Hoje" a tela fica como no exemplo, sem abas; Histórico e Gerenciar abrem pelos botões no fim.
  const tabs =
    hasAny && tab !== 'hoje'
      ? h`<div class="tabs habit-tabs" role="tablist" aria-label="Seções de Hábitos">${HABIT_TABS.map(
          ([id, name, tabIcon]) => h`<button type="button" class="tab habit-tab" role="tab"
        id="habit-tab-${id}" aria-controls="habit-panel" tabindex="${id === tab ? '0' : '-1'}"
        data-action="habit-tab" data-t="${id}" aria-selected="${id === tab}">${icon(tabIcon, 18)}${name}</button>`,
        )}</div>`.s
      : '';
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
  const reordering = Boolean(ui.habitReordering) && live.length >= 2;
  const reorderSection = reordering
    ? h`<section class="card habit-manage" aria-labelledby="habit-manage-title">
      <header class="habit-today-head"><div><h2 id="habit-manage-title" class="habit-section-title">Reordenar hábitos <span
        class="habit-count">${live.length}</span></h2><p class="small muted">Arraste pelo ícone ou use as setas para mudar a ordem.</p></div><div
        class="habit-today-actions"><button type="button" class="btn primary sm"
        data-action="habit-reorder-toggle">${icon('check', 16)}Concluir</button></div></header>
      <ul class="habit-manage-list" aria-label="Ordem dos hábitos">${live.map((habit) => habitManageRow(habit))}</ul>
    </section>`.s
    : '';
  const waterTracker = waterHabit
    ? habitWaterTracker(waterHabit).s
    : parts['water-tracker']
      ? habitWaterTracker(null).s
      : '';
  // Atalhos da tela logo abaixo do título, numa faixa que rola para o lado (antes ficavam no fim da tela).
  const habitShortcuts = live.length
    ? h`<nav class="screen-shortcuts habit-today-more" aria-label="Mais em Hábitos"><button type="button" class="screen-pill" data-action="habit-other-open">${icon(
        'calendarCheck',
        15,
      )}Registrar outro dia</button><button type="button" class="screen-pill" data-action="habit-tab" data-t="historico">${icon(
        'chart',
        15,
      )}Histórico</button><button type="button" class="screen-pill" data-action="habit-tab" data-t="gerenciar">${icon(
        'list',
        15,
      )}Gerenciar</button>${
        habitBodyCard().s
          ? ''
          : h`<button type="button" class="screen-pill" data-action="body-weight-open">${icon(
              'scale',
              15,
            )}Acompanhar peso</button>`
      }</nav>`.s
    : '';
  // "Hoje" fora do cartão, com "2 de 4 feitos" à direita (como na tela de exemplo).
  const todaySection = h`<div class="screen-sec"><h2 id="habit-today-title">Hoje</h2><span
    class="screen-sec-note">${checkableToday.length ? `${listDone} de ${checkableToday.length} feitos` : raw(parts['today-summary'])}</span></div>
    ${raw(parts['day-complete'])}
    <section class="card habit-today" aria-labelledby="habit-today-title">${raw(parts['todays-habits'])}</section>
    ${raw(streakInsight)}
    ${raw(phaseIdeasCard())}`.s;
  const utilityBar =
    h`<div class="habit-utility-bar" role="group" aria-label="Ações de gerenciamento"><button type="button"
    class="btn sm ghost" data-action="habit-bulk">${icon('note', 15)}Adicionar vários</button>${
      live.length >= 2
        ? h`<button type="button" class="btn sm ghost"
    data-action="habit-reorder-toggle">${icon('grip', 15)}Reordenar</button>`
        : ''
    }${
      activeLive.length
        ? h`<button type="button" class="btn sm ghost"
    data-action="habits-pause-all">${icon('pause', 15)}Pausar todos</button>`
        : ''
    }${
      pausedLive.length
        ? h`<button type="button" class="btn sm ghost"
    data-action="habits-resume-all">${icon('play', 15)}Retomar pausados (${pausedLive.length})</button>`
        : ''
    }</div>`.s;
  const managementSection = h`<div class="habit-management-view">
    <section class="habit-management" aria-labelledby="habit-management-title">
      <header class="habit-today-head"><div><h2 id="habit-management-title">Gerenciar hábitos <span
        class="habit-count">${live.length}</span></h2><p class="small muted">Edite sua rotina, pause hábitos ou organize a lista.</p></div></header>
      ${raw(utilityBar)}
      ${
        live.length
          ? h`<ul class="habit-management-list" aria-label="Hábitos para gerenciar">${live.map((habit) =>
              habitManagementRow(habit),
            )}</ul>`
          : emptyState({
              title: 'Nenhum hábito ativo ou pausado.',
              description: 'Crie um novo hábito pelo botão no topo ou restaure um arquivado abaixo.',
              iconName: 'list',
              headingLevel: 'h3',
            })
      }
    </section>
    ${raw(parts['habit-ideas'])}${raw(parts['archived-habits'])}
  </div>`.s;
  const panels = {
    hoje: `${habitShortcuts}${waterTracker}${firstUse && suggestions.length ? parts['habit-ideas'] : todaySection}${habitBodyCard().s}`,
    historico: live.length
      ? `${parts['week-overview']}${parts['habit-insights']}${historySection}`
      : emptyState({
          title: 'Ainda não há histórico para mostrar.',
          description: 'Quando você tiver hábitos ativos, o calendário de cada um aparece aqui.',
          iconName: 'calendarCheck',
          headingLevel: 'h3',
        }).s,
    gerenciar: reordering ? `${reorderSection}` : managementSection,
  };
  const slots = {
    'page-title': parts['page-title'],
    'habit-tabs': tabs,
    'habit-panel': `<div id="habit-panel" class="habit-panel" role="${hasAny ? 'tabpanel' : 'region'}"${hasAny ? ` aria-labelledby="habit-tab-${tab}"` : ' aria-label="Hábitos"'}>${panels[hasAny ? tab : 'hoje']}</div>`,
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
    .join(' · ');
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
