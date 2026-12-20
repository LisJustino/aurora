import { viewPicker } from '../utils/view-picker.js';
import { HABIT_TABS } from '../features/habits/model.js';
import { voceHead } from './voce.js';
import { halfSun } from '../utils/half-sun.js';
import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { addDays, DIAS, isoDay, longDate, MESES, pk, shortDate, today } from '../utils/dates.js';
import { habitStartedOnOrBefore } from '../features/habits/dates.js';
import {
  filterSuggestedHabits,
  habitAmountFor,
  habitColor,
  habitEntryForDay,
  habitEntryType,
  habitIconKey,
  habitIsSkipped,
  habitKind,
  habitMonthDays,
  habitMonthStats,
  habitStats,
  habitMilestone,
  habitRestNote,
  habitWeeklyTarget,
  isWaterHabit,
  isWeightHabit,
  remainingHabitSuggestions,
} from '../features/habits/model.js';
import { waterGoalForHabit, waterGoalReached, waterMlForDay } from '../features/habits/water-goal.js';
import { habitAvoidRun, habitChallenge, habitNoteFor } from '../features/habits/extras.js';
import { phaseHabitIdeas } from '../features/cycle/ahead.js';
import { plural, preserveCopyTerms } from './core.js';
import { cyclePhasesOutside } from './cycle-outside.js';
import { ymLabel } from './finance-view.js';
import { habitCompletedFor } from './home.js';
import { saveSlicesWithRollback, snapshotSlices } from './persistence.js';
import { render } from './render.js';
import { toast } from './samples-backup.js';
import { areaOn, areaPageTitle, cap, gate } from './shell.js';
import {
  habitsTemplate,
  habitsTemplateError,
  habitsTemplatePromise,
  loadHabitsTemplate,
  renderHabitsTemplate,
  renderHabitsView,
  S,
  setHabitsTemplate,
  setHabitsTemplateError,
  setHabitsTemplatePromise,
  setLoadHabitsTemplate,
  setRenderHabitsTemplate,
  setRenderHabitsView,
  ui,
  weekStartDay,
} from './state.js';

function habitDaysLabel(habit) {
  const target = habitWeeklyTarget(habit);
  const base =
    habit.days.length === 7
      ? 'Todos os dias'
      : [...habit.days]
          .sort((a, b) => a - b)
          .map((day) => DIAS[day])
          .join(', ');
  return target ? `${base} · meta de ${target}x por semana` : base;
}
export function habitMonthlyHistory(habit) {
  const days = habitMonthDays(ui.habitMonth, weekStartDay());
  const stats = habitMonthStats(habit, ui.habitMonth, today(), (day) => habitCompletedFor(habit, day));
  return h`<section class="habit-month" id="habit-month-cal" tabindex="-1" aria-label="Calendário mensal de ${habit.name}">
    <div class="mnav"><button class="ibtn" type="button" data-action="habit-month" data-n="-1"
      aria-label="Mês anterior">${icon('chevLeft', 18)}</button><b>${cap(ymLabel(ui.habitMonth))}</b><button
      class="ibtn" type="button" data-action="habit-month" data-n="1"
      aria-label="Próximo mês" ${ui.habitMonth >= today().slice(0, 7) ? raw('disabled') : ''}>${icon('chevRight', 18)}</button></div>
    <p class="small muted">${stats.completed} de ${stats.scheduled} ${plural(stats.scheduled, 'dia programado concluído', 'dias programados concluídos')} até hoje neste mês.</p>
    <div class="habit-month-grid" role="group" aria-label="Calendário de ${habit.name} em ${ymLabel(ui.habitMonth)}">
      ${Array.from({ length: 7 }, (_, index) => DIAS[(weekStartDay() + index) % 7]).map(
        (day) => h`<span
        class="habit-month-weekday">${day}</span>`,
      )}
      ${days.map((day) => {
        if (!day) return h`<span class="habit-month-empty" aria-hidden="true"></span>`;
        const started = habitStartedOnOrBefore(habit, day);
        const scheduled = started && habit.days.includes(pk(day).getDay());
        const completed = started && habitCompletedFor(habit, day);
        const skipped = started && habitIsSkipped(habit, day, today());
        const future = day > today();
        const note = habitNoteFor(habit, day);
        const label = `${longDate(day)}: ${skipped ? 'dia pulado' : completed ? 'concluído' : scheduled ? (future ? 'programado' : 'não concluído') : 'não programado'}${note ? `. Anotação: ${note}` : ''}`;
        const cls = `habit-month-day${completed ? ' is-done' : ''}${skipped ? ' is-skipped' : ''}${!scheduled ? ' is-off' : ''}${future ? ' is-future' : ''}${day === today() ? ' is-today' : ''}`;
        const editable = S.habits.includes(habit) && (habit.status || 'active') === 'active' && scheduled && !future;
        return editable
          ? h`<button type="button" class="${cls}" data-action="habit-day" data-id="${habit.id}" data-d="${day}"
            aria-pressed="${completed}"
            aria-label="${label}"><b>${pk(day).getDate()}</b>${completed ? icon('check', 12) : ''}${
              note ? h`<i class="habit-month-note" aria-hidden="true"></i>` : ''
            }</button>`
          : h`<span class="${cls}"
            aria-label="${label}"><b>${pk(day).getDate()}</b>${completed ? icon('check', 12) : ''}${
              note ? h`<i class="habit-month-note" aria-hidden="true"></i>` : ''
            }</span>`;
      })}
    </div>
    <p class="small muted">Toque em um dia programado que já passou para marcar ou desmarcar. O pontinho mostra que o dia tem anotação.</p>
  </section>`;
}
export function habitYearHeat(habit) {
  const end = today();
  let done = 0,
    planned = 0;
  const months = Array.from({ length: 12 }, (_, index) => {
    const first = pk(end);
    first.setDate(1);
    first.setMonth(first.getMonth() - (11 - index));
    const month = isoDay(first).slice(0, 7);
    const lead = (first.getDay() - weekStartDay() + 7) % 7;
    const cells = [];
    for (let day = isoDay(first); day.startsWith(month) && day <= end; day = addDays(day, 1)) {
      const started = habitStartedOnOrBefore(habit, day);
      const scheduled = started && habit.days.includes(pk(day).getDay());
      const completed = started && habitCompletedFor(habit, day);
      const skipped = started && habitIsSkipped(habit, day, end);
      if (scheduled && !skipped) planned += 1;
      if (completed) done += 1;
      cells.push({ day, scheduled, completed, skipped });
    }
    const label = `${MESES[first.getMonth()]}${first.getMonth() === 0 ? ` ${first.getFullYear()}` : ''}`;
    return { label, month, lead, cells };
  });
  return h`<section class="habit-year" aria-label="Últimos 12 meses de ${habit.name}">
    <h3>Últimos 12 meses</h3>
    <p class="small muted">${done} de ${planned} ${plural(planned, 'dia programado concluído', 'dias programados concluídos')} nos últimos 12 meses.</p>
    <div class="habit-year-months" role="group"
      aria-label="Calendário de 12 meses de ${habit.name}: ${done} de ${planned} dias programados concluídos. Toque num mês para abrir">${months.map(
        ({ label, month, lead, cells }) => h`<button type="button" class="habit-year-month${
          month === ui.habitMonth ? ' is-current' : ''
        }" data-action="habit-month-pick" data-ym="${month}" aria-label="Abrir ${ymLabel(month)}: ${
          cells.filter((cell) => cell.completed).length
        } ${plural(cells.filter((cell) => cell.completed).length, 'dia feito', 'dias feitos')}"><b>${label}</b><div
        class="habit-year-grid">${Array.from({ length: lead }, () => h`<span class="habit-year-pad"></span>`)}${cells.map(
          (cell) => h`<span
        class="habit-year-cell${cell.completed ? ' is-done' : cell.skipped ? ' is-skipped' : cell.scheduled ? ' is-missed' : ''}"
        aria-hidden="true"></span>`,
        )}</div></button>`,
      )}</div>
    <p class="habit-year-legend small muted">
      <span class="habit-year-legend-item"><span class="habit-year-cell"></span>sem meta</span>
      <span class="habit-year-legend-item"><span class="habit-year-cell is-missed"></span>não feito</span>
      <span class="habit-year-legend-item"><span class="habit-year-cell is-skipped"></span>pulado</span>
      <span class="habit-year-legend-item"><span class="habit-year-cell is-done"></span>feito</span>
    </p>
  </section>`;
}
export function updateHabitIdeaFilters() {
  const remaining = remainingHabitSuggestions(S.habits);
  const suggestions = filterSuggestedHabits(remaining, ui.habitIdeaCategory, ui.habitIdeaTag, ui.habitIdeaQuery);
  const visibleIds = new Set(suggestions.map((suggestion) => suggestion.id));
  const defaultView =
    ui.habitIdeaCategory === 'all' && ui.habitIdeaTag === 'all' && !String(ui.habitIdeaQuery || '').trim();
  const previewOnly = defaultView && !ui.habitIdeasExpanded;
  const firstUsePreview = S.habits.length === 0 && previewOnly;
  document.querySelectorAll('[data-habit-idea]').forEach((button) => {
    button.hidden = !visibleIds.has(button.dataset.id) || (previewOnly && button.dataset.preview === 'true');
  });
  const ideaTools = document.querySelector('.habit-idea-tools');
  if (ideaTools) ideaTools.hidden = firstUsePreview;
  const ideaCategories = document.querySelector('.habit-idea-categories');
  if (ideaCategories) ideaCategories.classList.toggle('is-preview', firstUsePreview);
  document.querySelectorAll('.habit-idea-section').forEach((section) => {
    section.hidden = !section.querySelector('[data-habit-idea]:not([hidden])');
  });
  const count = document.querySelector('[data-habit-idea-count]');
  if (count)
    count.textContent = `${suggestions.length} ${plural(suggestions.length, 'ideia encontrada', 'ideias encontradas')}`;
  const empty = document.querySelector('.habit-idea-empty');
  if (empty) empty.hidden = suggestions.length > 0;
  const clearButton = document.querySelector('[data-action="habit-ideas-clear"]');
  if (clearButton) clearButton.hidden = defaultView || suggestions.length === 0;
  const expandButton = document.querySelector('[data-action="habit-ideas-expand"]');
  if (expandButton) {
    expandButton.hidden = !defaultView || suggestions.length <= 4;
    expandButton.setAttribute('aria-expanded', String(ui.habitIdeasExpanded));
    expandButton.textContent = ui.habitIdeasExpanded
      ? 'Mostrar menos ideias'
      : `Ver todas as ${suggestions.length} ideias`;
  }
}
export const HABIT_COLOR_NAMES = [
  'Rosa',
  'Coral',
  'âmbar',
  'Verde-claro',
  'Verde',
  'Azul-claro',
  'Azul',
  'Lilás',
  'Roxo',
  'Vermelho',
  'Cinza',
  'Marrom',
];
function lastWaterEntryToday() {
  const day = today();
  return (
    S.water
      .filter(
        (entry) => typeof entry?.at === 'string' && Number.isFinite(Date.parse(entry.at)) && isoDay(entry.at) === day,
      )
      .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
      .at(-1) || null
  );
}
export function undoLastWaterEntry(habit) {
  const day = today();
  const last = lastWaterEntryToday();
  if (!last) return toast('Não há registro de água hoje para desfazer.', 'info');
  const target = waterGoalForHabit(habit, S.settings.prefs.waterGoalMl);
  const totalAfter = waterMlForDay(S.water, day) - Math.round(last.ml);
  const uncompleting = Boolean(habit && habit.completions.includes(day) && !waterGoalReached(totalAfter, target));
  const slices = ['water', ...(uncompleting ? ['habits'] : [])];
  const snapshot = snapshotSlices(slices);
  S.water = S.water.filter((entry) => entry.id !== last.id);
  if (uncompleting) habit.completions = habit.completions.filter((completed) => completed !== day);
  if (!saveSlicesWithRollback(slices, snapshot, false, 'a remoção do registro de água')) return;
  render();
  toast(`${Math.round(last.ml).toLocaleString('pt-BR')} mL removidos do dia.`, 'success');
}
// "1,3 L" a partir de 1 litro; abaixo disso, "750 mL".
export function waterAmountLabel(ml) {
  if (ml >= 1000) {
    return `${(Math.round(ml / 100) / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L`;
  }
  return `${Math.round(ml).toLocaleString('pt-BR')} mL`;
}
export function lastCupLabel() {
  const last = lastWaterEntryToday();
  if (!last) return 'Nenhum copo ainda hoje';
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(last.at)) / 60000));
  if (minutes < 1) return 'Último copo há pouco';
  if (minutes < 60) return `Último copo há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `Último copo há ${hours} ${hours === 1 ? 'hora' : 'horas'}`;
}

// Cartão da água como na tela de exemplo: meio sol azul, quanto já foi e três botões.
// Sem hábito de água (só registros soltos), o cartão usa a meta dos ajustes.
// Bloco Corpo: último peso, diferença para o anterior e a meta. Aparece para quem acompanha peso.
export function habitBodyCard() {
  const entries = [...(S.weight || [])].sort((a, b) => a.date.localeCompare(b.date));
  const tracking = S.settings.weightTracking === true || S.habits.some(isWeightHabit);
  if (!entries.length && !tracking) return h``;
  const last = entries.at(-1);
  const previous = entries.at(-2);
  const goal = S.settings.prefs.weightGoalKg;
  const kg = (value) => value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const diff = last && previous ? Math.round((last.kg - previous.kg) * 10) / 10 : null;
  const toGoal = last && goal ? Math.round((last.kg - goal) * 10) / 10 : null;
  return h`<div class="screen-sec"><h2 id="habit-body-title">Corpo</h2></div>
    <section class="card habit-body" aria-labelledby="habit-body-title">
      <div class="habit-body-main"><span class="habit-body-icon" aria-hidden="true">${icon('scale', 20)}</span><div>${
        last
          ? h`<p class="habit-body-value">${kg(last.kg)} <small>kg</small></p><p class="small muted">${
              last.date === today() ? 'Hoje' : `Em ${shortDate(last.date)}`
            }${diff !== null && diff !== 0 ? ` · ${diff > 0 ? '+' : '−'}${kg(Math.abs(diff))} kg desde ${shortDate(previous.date)}` : ''}</p>`
          : h`<p class="habit-body-value">Sem registro</p><p class="small muted">Registre o peso quando quiser.</p>`
      }</div></div>
      ${
        goal
          ? h`<p class="habit-body-goal">Meta: ${kg(goal)} kg${
              toGoal === null ? '' : toGoal === 0 ? ' · meta alcançada' : ` · faltam ${kg(Math.abs(toGoal))} kg`
            }</p>`
          : ''
      }
      <button type="button" class="screen-pill" data-action="body-weight-open">${icon('plus', 15)}${
        last?.date === today() ? 'Atualizar peso' : 'Registrar peso'
      }</button>
    </section>`;
}

export function habitWaterTracker(habit = null) {
  if (habit && !isWaterHabit(habit)) return '';
  const currentDay = today();
  const total = waterMlForDay(S.water, currentDay);
  const target = habit
    ? waterGoalForHabit(habit, S.settings.prefs.waterGoalMl)
    : Number(S.settings.prefs.waterGoalMl) || 2000;
  const active = habit ? habit.status === 'active' : true;
  const hasUndo = active && Boolean(lastWaterEntryToday());
  return h`<section class="card water-card" aria-label="Água de hoje">
    <div class="water-card-top">${halfSun({
      fill: true,
      value: total,
      total: target,
      size: 'lg',
      color: 'var(--area-water)',
      label: `Água hoje: ${waterAmountLabel(total)} de ${waterAmountLabel(target)}.`,
      className: 'water-card-sun',
    })}<div class="water-card-copy"><p class="water-card-cap">Água hoje</p><p class="water-card-value">${waterAmountLabel(
      total,
    )} <small>de ${waterAmountLabel(target)}</small></p><p class="water-card-cap">${
      total >= target ? 'Meta do dia atingida' : lastCupLabel()
    }</p></div></div>${
      active
        ? h`<div class="water-card-cups" role="group" aria-label="Registrar água">${[250, 500].map(
            (ml) =>
              h`<button type="button" data-action="water-quick" data-id="${habit?.id || ''}" data-ml="${ml}">+ ${ml} ml</button>`,
          )}<button type="button" data-action="water-other" aria-expanded="${String(Boolean(ui.waterOther))}">Outro</button></div>${
            ui.waterOther
              ? h`<form class="water-add-form water-card-other" data-form="water-add" data-id="${habit?.id || ''}">
          <label class="sr" for="water-amount-${habit?.id || ''}">Quantidade em mL</label>
          <input id="water-amount-${habit?.id || ''}" name="amount" type="number" min="1" max="10000" step="1" inputmode="numeric"
            placeholder="Quantos mL?" required data-keep><button type="submit" class="btn sm">Adicionar</button></form>`
              : ''
          }${
            hasUndo
              ? h`<button type="button" class="water-card-undo" data-action="water-undo" data-id="${habit?.id || ''}">${icon(
                  'undo',
                  14,
                )}Desfazer o último</button>`
              : ''
          }`
        : ''
    }
  </section>`;
}
function waterSummary() {
  const total = waterMlForDay(S.water, today());
  const habit = S.habits.find(isWaterHabit);
  const target = waterGoalForHabit(habit, S.settings.prefs.waterGoalMl);
  const remaining = Math.max(0, target - total);
  const percent = target ? Math.min(100, Math.round((total / target) * 100)) : 0;
  const cupCount = 8;
  const filledCups = target ? Math.min(cupCount, Math.round((total / target) * cupCount)) : 0;
  const cups = Array.from(
    { length: cupCount },
    (_, index) => h`<span class="water-cup${index < filledCups ? ' is-filled' : ''}"></span>`,
  );
  return h`<section class="water-tracker water-tracker--quick" style="--hc:var(--area-water);--water-pct:${percent}%"
    aria-label="Acompanhamento de água">
    <div class="water-tracker-content">
      <div class="water-tracker-head">
        <div class="water-tracker-summary"><div class="water-tracker-kicker-row"><span class="section-kicker">Água</span><span class="water-tracker-pct" aria-hidden="true">${percent}%</span></div><div
          class="water-tracker-metric"><b class="water-tracker-value">${total.toLocaleString('pt-BR')} mL</b><span>de ${target.toLocaleString('pt-BR')} mL${remaining ? ` · faltam ${remaining.toLocaleString('pt-BR')} mL` : ' · meta atingida'}</span></div></div>
      </div>
      <div class="water-tracker-cups" aria-hidden="true">${cups}</div>
      <progress value="${Math.min(total, target)}" max="${target}"
        aria-label="Progresso da meta diária de água"></progress>
    </div>
    <button type="button" class="btn sm water-tracker-action" data-action="quick-action-water">${icon('water', 16)}Registrar 250 mL</button>
  </section>`;
}
export function habitRowMenu(habit, { canSkip = false, skippedToday = false } = {}) {
  return h`<details class="habit-menu habit-row-menu">
    <summary class="ibtn habit-menu-trigger" aria-label="Mais opções de ${habit.name}">${icon('more', 18)}</summary>
    <div class="habit-menu-panel" role="group" aria-label="Mais ações de ${habit.name}">${
      canSkip
        ? h`<button type="button" class="habit-menu-item" data-action="habit-skip"
        data-id="${habit.id}">${icon(skippedToday ? 'undo' : 'arrow', 16)}${skippedToday ? 'Desfazer pulo' : 'Pular hoje'}</button>`
        : ''
    }<button type="button" class="habit-menu-item" data-action="habit-history-open"
        data-id="${habit.id}">${icon('calendarCheck', 16)}Ver histórico</button>
      <button type="button" class="habit-menu-item" data-action="habit-edit-open"
        data-id="${habit.id}">${icon('pencil', 16)}Editar</button>
    </div>
  </details>`;
}

export function habitRow(habit) {
  const status = habit.status || 'active';
  const saved = S.habits.includes(habit);
  const dayOn = habit.days.includes(pk(today()).getDay());
  const skipped = habitIsSkipped(habit, today(), today());
  const canCheck = status === 'active' && dayOn && !skipped;
  const done = habitCompletedFor(habit, today());
  const pending = canCheck && !done;
  const stats = habitStats(habit, today(), weekStartDay(), (day) => habitCompletedFor(habit, day));
  const restNote = stats.streak >= 1 ? habitRestNote(stats.restDays || [], today(), weekStartDay()) : '';
  const color = habitColor(habit);
  const target = stats.weeklyTarget ?? stats.scheduledThisWeek;
  const water = isWaterHabit(habit);
  const waterTotal = water ? waterMlForDay(S.water, today()) : 0;
  const waterTarget = water ? waterGoalForHabit(habit, S.settings.prefs.waterGoalMl) : 0;
  const waterRemaining = water ? Math.max(0, waterTarget - waterTotal) : 0;
  const weightEntry = isWeightHabit(habit) ? S.weight.find((entry) => entry.date === today()) : null;
  const kind = habitKind(habit);
  const amount = kind === 'count' ? habitAmountFor(habit, today()) : 0;
  const amountTarget = kind === 'count' ? habit.target || 1 : 0;
  const unitText = habit.unit ? ` ${habit.unit}` : '';
  const sub =
    status === 'paused'
      ? habit.pausedUntil
        ? `Pausado até ${shortDate(habit.pausedUntil)}`
        : 'Pausado'
      : skipped
        ? 'Dia pulado'
        : water
          ? `${waterTotal.toLocaleString('pt-BR')} de ${waterTarget.toLocaleString('pt-BR')} mL${waterRemaining ? ` · faltam ${waterRemaining.toLocaleString('pt-BR')} mL` : ' · meta atingida'}`
          : isWeightHabit(habit)
            ? weightEntry
              ? `Peso registrado: ${weightEntry.kg.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kg`
              : 'Informe o peso de hoje'
            : kind === 'count'
              ? `${amount.toLocaleString('pt-BR')} de ${amountTarget.toLocaleString('pt-BR')}${unitText}${amount >= amountTarget ? ' · meta do dia' : ''}`
              : kind === 'avoid'
                ? avoidLabel(habitAvoidRun(habit, today()).current)
                : habitEntryType(habit) !== 'check'
                  ? habitEntryForDay(habit, today())
                    ? `${habitEntryType(habit) === 'select' ? 'Escolha de hoje' : 'Registro de hoje'}: ${habitEntryForDay(habit, today())}`
                    : habitEntryType(habit) === 'select'
                      ? 'Escolha uma opção hoje'
                      : 'Escreva o registro de hoje'
                  : habitDaysLabel(habit);
  const weekOpen = Boolean(ui.habitWeekOpen[habit.id]);
  const challenge = habitChallenge(habit, today());
  const note = habitNoteFor(habit, today());
  const circleLabel = `${skipped ? 'Dia pulado' : done ? 'Desmarcar' : kind === 'avoid' ? 'Consegui evitar hoje' : 'Marcar como feito'}: ${habit.name}`;
  // A linha marca como o próprio botão de marcar: quantidade soma 1, o resto marca ou desmarca.
  const rowAction = kind === 'count' && !done ? 'habit-count-add' : 'habit-check';
  // Linha como na tela de exemplo: ícone cheio na cor do hábito, nome, a semana em meio-sóis e o círculo de marcar.
  // A linha inteira marca o hábito; o ícone abre a ficha (sequência, mês, anotação e as opções juntas).
  const days = habitLastSevenDays(habit);
  const doneDays = days.filter((day) => day.state === 'on').length;
  const extraSub =
    status === 'paused' ||
    skipped ||
    water ||
    isWeightHabit(habit) ||
    kind !== 'do' ||
    habitEntryType(habit) !== 'check'
      ? sub
      : '';
  const mainContent = h`<span class="habit-title">${habit.name}${ui.unsynced?.habits?.has(habit.id) ? h`<span class="unsynced-dot" title="Ainda não enviado"><span class="sr"> (ainda não enviado)</span></span>` : ''}${
    status === 'paused' ? h` <span class="badge">Pausado</span>` : ''
  }</span><span class="habit-days" role="img"
    aria-label="Últimos 7 dias: ${doneDays} de 7 feitos">${days.map((day) =>
      raw(
        `<svg viewBox="0 0 18 11" aria-hidden="true"><path class="is-${day.state}" d="M1.5 10a7.5 7.5 0 0 1 15 0z"/></svg>`,
      ),
    )}</span>${extraSub ? h`<span class="habit-sub">${extraSub}</span>` : ''}${
      stats.streak >= 2
        ? h`<span class="habit-streak">${habitMilestone(stats.streak) || `${stats.streak} dias seguidos`}</span>`
        : ''
    }${
      restNote
        ? h`<span class="habit-rest-note"><span class="habit-rest-dot" aria-hidden="true"></span>${restNote}</span>`
        : ''
    }${
      challenge
        ? challenge.ended
          ? h`<span class="habit-sub habit-challenge-line is-ended">O desafio de ${challenge.total} dias acabou. Toque para escolher o que fazer.</span>`
          : h`<span class="habit-sub habit-challenge-line">Desafio: dia ${challenge.day} de ${challenge.total}</span>`
        : ''
    }${note ? h`<span class="habit-sub habit-note-line">${icon('note', 13)}${note}</span>` : ''}`;
  return h`<li class="habit-row habit-line${kind === 'count' ? ' is-count' : ''}${water ? ' is-water' : ''}${done ? ' is-done' : ''}${pending ? ' is-pending' : ''}${canCheck ? '' : ' is-off'}"
    data-habit-id="${habit.id}" data-action="${rowAction}" data-id="${habit.id}" style="--hc:${color}">
    ${
      saved
        ? h`<button type="button" class="habit-line-icon" data-action="habit-detail-open"
      data-id="${habit.id}" aria-label="Abrir a ficha de ${habit.name}">${icon(habitIconKey(habit), 20)}</button>`
        : h`<span class="habit-line-icon" aria-hidden="true">${icon(habitIconKey(habit), 20)}</span>`
    }
    <div class="habit-main">${mainContent}</div>
    ${
      kind === 'count' && !done
        ? h`<button type="button" class="habit-mark habit-count-add" data-action="habit-count-add"
      data-id="${habit.id}" aria-label="Somar 1 em ${habit.name} (${amount} de ${amountTarget})"
      ${canCheck ? '' : raw('disabled')}>+1</button>`
        : h`<button type="button" class="habit-mark${done ? ' is-done' : ''}" data-action="habit-check" data-id="${habit.id}"
      aria-pressed="${String(done)}" aria-label="${circleLabel}" ${canCheck ? '' : raw('disabled')}><span>${icon('check', 13)}</span></button>`
    }
    ${saved && status === 'active' ? habitRowMenu(habit, { canSkip: dayOn && !done, skippedToday: skipped }) : ''}
    ${
      saved && skipped && status === 'active' && dayOn && !done
        ? h`<button type="button" class="btn sm ghost habit-inline-action" data-action="habit-skip"
      data-id="${habit.id}">${icon('undo', 14)}Desfazer pulo</button>`
        : saved && status === 'paused'
          ? h`<button type="button" class="btn sm ghost habit-inline-action" data-action="habit-toggle-pause"
      data-id="${habit.id}">${icon('play', 14)}Retomar</button>`
          : ''
    }
    ${
      weekOpen
        ? h`<div class="habit-week" id="habit-week-${habit.id}" role="group"
      aria-label="Esta semana: ${stats.completedThisWeek} de ${target} dias. Toque num dia que passou para marcar ou desmarcar.">${stats.week.map(
        (w) => {
          const stateLabel = `${longDate(w.day)}: ${w.skipped ? 'dia pulado' : w.completed ? 'concluído' : w.scheduled ? (w.day > today() ? 'programado' : 'não concluído') : 'não programado'}`;
          const editable = saved && status === 'active' && w.scheduled && w.day <= today();
          return h`<button type="button"
          class="habit-dot${w.completed ? ' is-done' : ''}${w.skipped ? ' is-skipped' : ''}${!w.scheduled ? ' is-off' : ''}${w.day === today() ? ' is-today' : ''}"
          data-action="habit-day" data-id="${habit.id}" data-d="${w.day}" aria-pressed="${w.completed}"
          aria-label="${stateLabel}" ${editable ? '' : raw('disabled')}><span class="habit-dot-day"
          aria-hidden="true">${DIAS[pk(w.day).getDay()].slice(0, 3)}</span><i
          aria-hidden="true">${w.completed ? icon('check', 12) : w.skipped ? '–' : ''}</i></button>`;
        },
      )}</div>`
        : ''
    }
  </li>`;
}

const avoidLabel = (days) => (days === 1 ? '1 dia sem' : `${days.toLocaleString('pt-BR')} dias sem`);

// Últimos 7 dias (o último é hoje): cheio quando feito, contorno na cor quando é hoje e ainda falta.
function habitLastSevenDays(habit) {
  const currentDay = today();
  return Array.from({ length: 7 }, (_, index) => {
    const day = addDays(currentDay, index - 6);
    const done = habitCompletedFor(habit, day);
    return { day, state: done ? 'on' : day === currentDay ? 'today' : 'off' };
  });
}
export function habitManagementRow(habit) {
  const status = habit.status || 'active';
  return h`<li class="habit-management-row${status === 'paused' ? ' is-off' : ''}"
    data-habit-id="${habit.id}" style="--hc:${habitColor(habit)}">
    <span class="habit-circle is-static">${icon(habitIconKey(habit), 22)}</span>
    <div class="habit-main"><span class="habit-title">${habit.name}${
      status === 'paused' ? h` <span class="badge">Pausado</span>` : ''
    }</span><span class="habit-sub">${habitDaysLabel(habit)}</span></div>
    <div class="habit-management-actions" role="group" aria-label="Ações de ${habit.name}">
      <button type="button" class="btn sm" data-action="habit-edit-open" data-id="${habit.id}"
        aria-label="Editar ${habit.name}">${icon('pencil', 15)}Editar</button>
      <button type="button" class="btn sm ghost" data-action="habit-toggle-pause" data-id="${habit.id}"
        aria-label="${status === 'active' ? 'Pausar' : 'Retomar'} ${habit.name}">${icon(
          status === 'active' ? 'pause' : 'play',
          15,
        )}${status === 'active' ? 'Pausar' : 'Retomar'}</button>
      <details class="habit-menu">
        <summary class="ibtn habit-menu-trigger" aria-label="Mais opções para ${habit.name}">${icon('more', 18)}</summary>
        <div class="habit-menu-panel" role="group" aria-label="Mais ações de ${habit.name}">
          <button type="button" class="habit-menu-item" data-action="habit-history-open"
            data-id="${habit.id}">${icon('calendarCheck', 16)}Ver histórico</button>
          <hr class="habit-menu-sep" aria-hidden="true">
          <button type="button" class="habit-menu-item" data-action="habit-archive"
            data-id="${habit.id}">${icon('archive', 16)}Encerrar</button>
          <button type="button" class="habit-menu-item is-danger" data-action="habit-delete"
            data-id="${habit.id}">${icon('trash', 16)}Excluir</button>
        </div>
      </details>
    </div>
  </li>`;
}
export function viewHabits() {
  if (!renderHabitsView) {
    requestHabitsTemplate();
    return h`${areaPageTitle('habitos', 'Hábitos')}<section class="card habit-loading" role="status"
      aria-label="Carregando Hábitos"><span class="sr">Carregando Hábitos…</span><div
      aria-hidden="true"><span></span><span></span><span></span></div></section>`;
  }
  return renderHabitsView({
    pageHead: voceHead('habitos', {
      habits: true,
      cycle: areaOn('cycle'),
      picker: S.habits.length
        ? viewPicker({
            label: 'Ver em Hábitos',
            action: 'habit-tab',
            value: HABIT_TABS.some(([key]) => key === ui.habitTab) ? ui.habitTab : 'hoje',
            options: HABIT_TABS,
          })
        : '',
    }),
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
    habitManagementRow,
    habitMonthlyHistory,
    habitYearHeat,
    habitWaterTracker,
    habitBodyCard,
    habitRowMenu,
    waterSummary,
    waterAmountLabel,
    lastCupLabel,
    preserveCopyTerms,
    habitColor,
    habitIconKey,
    habitDaysLabel,
    renderHabitsTemplate,
    cyclePhaseIdeas: (suggestions) => {
      const phase = cyclePhasesOutside()?.phaseOf(today());
      const ideas = phase ? phaseHabitIdeas(phase.key, suggestions) : null;
      return ideas ? { ...ideas, label: phase.label } : null;
    },
  });
}

export function requestHabitsTemplate() {
  if (habitsTemplate || habitsTemplatePromise) return;
  setHabitsTemplateError(false);
  setHabitsTemplatePromise(
    Promise.all([import('../features/habits/view.js'), import('../features/habits/template.js')])
      .then(([viewModule, templateModule]) => {
        setRenderHabitsView(viewModule.renderHabitsView);
        setLoadHabitsTemplate(templateModule.loadHabitsTemplate);
        setRenderHabitsTemplate(templateModule.renderHabitsTemplate);
        return loadHabitsTemplate();
      })
      .then(
        (template) => {
          setHabitsTemplate(template);
          setHabitsTemplatePromise(null);
          if (ui.route === 'habitos') render();
        },
        (error) => {
          setHabitsTemplatePromise(null);
          setHabitsTemplateError(true);
          console.error('Aurora: não foi possível carregar o template da área de Hábitos.', error);
          if (ui.route === 'habitos') render();
        },
      ),
  );
}
