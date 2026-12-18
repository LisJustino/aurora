import { addDays, DIAS, longDate, MESES_L, pk, shortDate, today } from '../utils/dates.js';
import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { habitStartedOnOrBefore } from '../features/habits/dates.js';
import {
  HABIT_NOTE_MAX,
  habitAvoidRun,
  habitChallenge,
  habitNoteFor,
  recentHabitNotes,
} from '../features/habits/extras.js';
import { habitBestStreak } from '../features/habits/insights.js';
import {
  HABIT_KIND_LABELS,
  habitAmountFor,
  habitColor,
  habitEntryType,
  habitIconKey,
  habitIsSkipped,
  habitKind,
  habitMomentLabel,
  habitMonthDays,
  habitMonthStats,
  habitStats,
  isWaterHabit,
  isWeightHabit,
} from '../features/habits/model.js';
import { closeBtn, dlgWrap } from './dialogs.js';
import { habitCompletedFor } from './home.js';
import { S, ui } from './state.js';

export const OTHER_DAY_SPAN = 7;

/** Hábitos que dá para marcar à mão em `day`: ativos, programados e já iniciados. */
export function habitsForOtherDay(day) {
  const weekday = pk(day).getDay();
  return S.habits.filter(
    (habit) =>
      (habit.status || 'active') === 'active' &&
      habit.days.includes(weekday) &&
      habitStartedOnOrBefore(habit, day) &&
      habitEntryType(habit) === 'check' &&
      !isWaterHabit(habit) &&
      !isWeightHabit(habit),
  );
}

export function dlgHabitOtherDay() {
  const d = ui.dlg.d;
  const current = today();
  const days = Array.from({ length: OTHER_DAY_SPAN }, (_, index) => addDays(d.end, index - OTHER_DAY_SPAN + 1));
  const habits = habitsForOtherDay(d.day);
  const doneCount = habits.filter((habit) => habitCompletedFor(habit, d.day)).length;
  return dlgWrap(
    h`<div class="head head-nowrap"><h2 id="dt">Registrar outro dia</h2>${closeBtn}</div>
    <div class="habit-day-picker">
      <button type="button" class="ibtn" data-action="habit-other-shift" data-n="-1"
        aria-label="Ver os 7 dias anteriores">${icon('chevLeft', 18)}</button>
      <div class="habit-day-strip" role="group" aria-label="Escolha o dia">${days.map(
        (day) => h`<button type="button" class="habit-day-option${day === d.day ? ' is-selected' : ''}"
        data-action="habit-other-pick" data-d="${day}" aria-pressed="${day === d.day}"
        aria-label="${longDate(day)}${day === current ? ' (hoje)' : ''}"><span>${DIAS[pk(day).getDay()].slice(0, 3)}</span><b>${pk(day).getDate()}</b></button>`,
      )}</div>
      <button type="button" class="ibtn" data-action="habit-other-shift" data-n="1"
        aria-label="Ver os 7 dias seguintes" ${d.end >= current ? raw('disabled') : ''}>${icon('chevRight', 18)}</button>
    </div>
    <p class="small muted" role="status" aria-live="polite">${longDate(d.day)}${
      habits.length ? ` · ${doneCount} de ${habits.length} feitos` : ''
    }</p>
    ${
      habits.length
        ? h`<ul class="habit-other-list" aria-label="Hábitos de ${longDate(d.day)}">${habits.map((habit) => {
            const done = habitCompletedFor(habit, d.day);
            const skipped = habitIsSkipped(habit, d.day, current);
            return h`<li style="--hc:${habitColor(habit)}"><button type="button"
            class="habit-other-item${done ? ' is-done' : ''}" data-action="habit-other-toggle"
            data-id="${habit.id}" data-d="${d.day}" aria-pressed="${done}"><span
            class="habit-circle is-static"><span class="habit-circle-icon">${icon(habitIconKey(habit), 20)}</span><span
            class="habit-circle-check">${icon('check', 20)}</span></span><span class="habit-main"><span
            class="habit-title">${habit.name}</span>${skipped ? h`<span class="habit-sub">Dia pulado; marcar remove o pulo</span>` : ''}</span></button>${
              done
                ? ''
                : h`<button type="button" class="btn sm ghost habit-other-skip" data-action="habit-other-skip"
            data-id="${habit.id}" data-d="${d.day}" aria-pressed="${skipped}"
            aria-label="${skipped ? 'Desfazer pulo' : 'Pular'} de ${habit.name} em ${longDate(d.day)}">${skipped ? 'Desfazer pulo' : 'Pular'}</button>`
            }</li>`;
          })}</ul>`
        : h`<p class="muted">Nenhum hábito para marcar manualmente neste dia.</p>`
    }
    <p class="small muted">Água e peso são registrados pelos próprios registros.</p>`,
    h`<button type="button" class="btn primary" data-action="dlg-close">Concluir</button>`,
  );
}

// Tela do hábito (folha): sequência, recorde, % do mês, o mês em meio-sóis e uma frase de descoberta.
const detailWeekStart = () => (Number(S.settings?.look?.weekStart) === 0 ? 0 : 1);

// Frase de descoberta: o dia da semana em que o hábito mais acontece (ou o que mais falha), com base nas últimas semanas.
function discovery(habit, day) {
  const counts = Array.from({ length: 7 }, () => ({ planned: 0, done: 0 }));
  for (let index = 1; index <= 56; index++) {
    const date = pk(day);
    date.setDate(date.getDate() - index);
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    if (!habitStartedOnOrBefore(habit, iso) || !habit.days.includes(date.getDay())) continue;
    if (habitIsSkipped(habit, iso, day)) continue;
    counts[date.getDay()].planned++;
    if (habitCompletedFor(habit, iso)) counts[date.getDay()].done++;
  }
  const rated = counts
    .map((slot, weekday) => ({ weekday, rate: slot.planned >= 3 ? slot.done / slot.planned : null }))
    .filter((slot) => slot.rate !== null);
  if (rated.length < 2) return 'Com mais algumas semanas, aparece aqui o dia em que este hábito mais acontece.';
  const best = rated.reduce((a, b) => (b.rate > a.rate ? b : a));
  const worst = rated.reduce((a, b) => (b.rate < a.rate ? b : a));
  const name = (weekday) => ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][weekday];
  if (best.rate - worst.rate >= 0.3) {
    return `Você costuma fazer mais ${best.weekday === 0 || best.weekday === 6 ? 'no' : 'na'} ${name(best.weekday)}. ${
      worst.weekday === 0 || worst.weekday === 6 ? 'O' : 'A'
    } ${name(worst.weekday)} é o dia mais difícil.`;
  }
  return 'Seu ritmo é parecido em todos os dias da semana.';
}

export function dlgHabitDetail() {
  const habit = S.habits.find((item) => item.id === ui.dlg?.d?.id);
  if (!habit) return dlgWrap(h`<div class="head"><h2 id="dt">Hábito</h2>${closeBtn}</div>`, '');
  const day = today();
  const month = day.slice(0, 7);
  const status = habit.status || 'active';
  const active = status === 'active';
  const done = (date) => habitCompletedFor(habit, date);
  const stats = habitStats(habit, day, detailWeekStart(), done);
  const best = Math.max(habitBestStreak(habit, day), stats.streak || 0);
  const monthStats = habitMonthStats(habit, month, day, done);
  const pct = monthStats.scheduled ? Math.round((monthStats.completed / monthStats.scheduled) * 100) : 0;
  const kind = habitKind(habit);
  const avoid = kind === 'avoid' ? habitAvoidRun(habit, day) : null;
  const challenge = habitChallenge(habit, day);
  const note = habitNoteFor(habit, day);
  const notes = recentHabitNotes(habit, 4).filter((item) => item.day !== day);
  const slips = new Set(habit.slips || []);
  const scheduledToday = habit.days.includes(pk(day).getDay());
  // Só dá para marcar à mão os hábitos de marcar (sem água, peso ou quantidade).
  const tappable = active && habitEntryType(habit) === 'check' && !isWaterHabit(habit) && !isWeightHabit(habit);
  const monthName = MESES_L[Number(month.slice(5, 7)) - 1] || '';
  const firstDay = detailWeekStart();
  const weekLabels = [...DIAS.slice(firstDay), ...DIAS.slice(0, firstDay)];
  const cells = habitMonthDays(month, firstDay).map((date) => {
    if (!date) return h`<span class="hd-cell is-blank" aria-hidden="true"></span>`;
    const planned = habitStartedOnOrBefore(habit, date) && habit.days.includes(pk(date).getDay());
    const state =
      date > day
        ? 'future'
        : slips.has(date)
          ? 'slip'
          : done(date)
            ? 'on'
            : habitIsSkipped(habit, date, day)
              ? 'skip'
              : planned
                ? date === day
                  ? 'open'
                  : 'off'
                : 'none';
    const label = {
      on: kind === 'avoid' ? 'evitado' : 'feito',
      slip: 'recaída',
      skip: 'pulado',
      off: 'não feito',
      open: 'em aberto',
      future: '',
      none: 'sem programação',
    }[state];
    const hasNote = Boolean(habitNoteFor(habit, date));
    const amount = kind === 'count' ? habitAmountFor(habit, date) : 0;
    const amountText = !amount
      ? ''
      : isWaterHabit(habit)
        ? `${(amount / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L`
        : `${amount}${habit.unit ? ` ${habit.unit}` : ''}`;
    const inner = h`${raw(
      '<svg viewBox="0 0 22 13" aria-hidden="true"><path d="M2 12a9 9 0 0 1 18 0z"/></svg>',
    )}<small>${Number(date.slice(8))}</small>${amountText ? h`<small class="hd-amount">${amountText}</small>` : ''}${hasNote ? h`<i class="hd-note-dot" aria-hidden="true"></i>` : ''}`;
    const aria = `${Number(date.slice(8))} de ${monthName}${label ? `: ${label}` : ''}${amountText ? `, ${amountText}` : ''}${hasNote ? ', com anotação' : ''}`;
    const className = `hd-cell is-${state}${date === day ? ' is-today' : ''}`;
    if (tappable && planned && date <= day && state !== 'slip')
      return h`<button type="button" class="${className}" data-action="habit-day" data-id="${habit.id}"
        data-d="${date}" aria-pressed="${state === 'on' ? 'true' : 'false'}" aria-label="${aria}. Tocar para ${
          state === 'on' ? 'desmarcar' : 'marcar'
        }">${inner}</button>`;
    return h`<span class="${className}" role="img" aria-label="${aria}">${inner}</span>`;
  });
  const statBlocks = avoid
    ? h`<div class="hd-stat"><b>${avoid.current}</b><span>${avoid.current === 1 ? 'dia sem' : 'dias sem'}</span></div>
      <div class="hd-stat"><b>${avoid.best}</b><span>recorde</span></div>
      <div class="hd-stat"><b>${pct}%</b><span>de ${monthName}</span></div>`
    : h`<div class="hd-stat"><b>${stats.streak || 0}</b><span>dias seguidos</span></div>
      <div class="hd-stat"><b>${best}</b><span>recorde</span></div>
      <div class="hd-stat"><b>${pct}%</b><span>de ${monthName}</span></div>`;
  const challengeBlock = challenge
    ? challenge.ended
      ? h`<section class="hd-challenge is-ended" aria-label="Desafio">
          <p><b>O desafio de ${challenge.total} dias acabou.</b> Você fez ${challenge.done} ${
            challenge.done === 1 ? 'dia' : 'dias'
          } nesse período.</p>
          <div class="hd-challenge-actions"><button type="button" class="btn sm" data-action="habit-challenge-continue"
            data-id="${habit.id}">Continuar sem fim</button><button type="button" class="btn sm ghost"
            data-action="habit-archive" data-id="${habit.id}">Encerrar o hábito</button></div>
        </section>`
      : h`<section class="hd-challenge" aria-label="Desafio">
          <p><b>Desafio: dia ${challenge.day} de ${challenge.total}</b> · termina em ${shortDate(challenge.end)}</p>
          <span class="hd-challenge-bar" style="--p:${Math.round((challenge.day / challenge.total) * 100)}%"
            aria-hidden="true"></span>
        </section>`
    : '';
  const quick = [];
  if (active && scheduledToday && kind !== 'avoid' && !done(day))
    quick.push(
      h`<button type="button" class="btn sm ghost" data-action="habit-skip" data-id="${habit.id}">${icon('arrow', 16)}${(habit.skipped || []).includes(day) ? 'Desfazer pulo de hoje' : 'Pular hoje'}</button>`,
    );
  if (active && kind === 'avoid')
    quick.push(
      h`<button type="button" class="btn sm ghost" data-action="habit-slip" data-id="${habit.id}"
        data-d="${day}">${slips.has(day) ? 'Desfazer a recaída de hoje' : 'Tive uma recaída hoje'}</button>`,
    );
  if (status !== 'archived')
    quick.push(
      h`<button type="button" class="btn sm ghost" data-action="habit-toggle-pause" data-id="${habit.id}">${icon(
        active ? 'pause' : 'play',
        16,
      )}${active ? 'Pausar' : 'Retomar'}</button>`,
    );
  return dlgWrap(
    h`<div class="head head-nowrap"><div class="hd-title"><span class="hd-icon" style="--hc:${habitColor(habit)}"
      aria-hidden="true">${icon(habitIconKey(habit), 22)}</span><div><h2 id="dt">${habit.name}</h2><p
      class="small muted">${HABIT_KIND_LABELS[kind]}${
        kind === 'count' ? ` · ${habit.target || 1}${habit.unit ? ` ${habit.unit}` : ''} por dia` : ''
      } · ${habitMomentLabel(habit)}${status === 'paused' ? ' · pausado' : status === 'archived' ? ' · encerrado' : ''}</p></div></div>${closeBtn}</div>
    ${challengeBlock}
    <div class="hd-stats">${statBlocks}</div>
    ${
      kind === 'count'
        ? h`<p class="hd-today">Hoje: ${habitAmountFor(habit, day)} de ${habit.target || 1}${habit.unit ? ` ${habit.unit}` : ''}</p>`
        : ''
    }
    <section class="hd-month" aria-label="${monthName}: ${monthStats.completed} de ${monthStats.scheduled} dias feitos"
      style="--hc:${habitColor(habit)}">
      <div class="hd-week" aria-hidden="true">${weekLabels.map((label) => h`<span>${label}</span>`)}</div>
      <div class="hd-grid">${cells}</div>
      ${tappable ? h`<p class="hd-hint small muted">Toque num dia que já passou para marcar ou desmarcar.</p>` : ''}
    </section>
    ${quick.length ? h`<div class="hd-quick">${quick}</div>` : ''}
    <form class="hd-note-form" data-form="habit-note" data-id="${habit.id}" novalidate>
      <label class="f full">Anotação de hoje<textarea name="note" rows="2" maxlength="${HABIT_NOTE_MAX}"
        placeholder="Ex.: fiz depois do almoço" data-no-dirty>${note}</textarea></label>
      <div class="hd-note-actions"><span class="small muted">Aparece no calendário do hábito.</span><button
        type="submit" class="btn sm">${note ? 'Salvar anotação' : 'Anotar'}</button></div>
    </form>
    ${
      notes.length
        ? h`<section class="hd-notes" aria-label="Anotações recentes"><h3 class="small muted">Anotações recentes</h3>
          <ul>${notes.map((item) => h`<li><b>${shortDate(item.day)}</b><span>${item.text}</span></li>`)}</ul></section>`
        : ''
    }
    <p class="hd-discovery">${icon('sparkles', 16)}<span>${discovery(habit, day)}</span></p>
`,
    h`<button type="button" class="btn ghost" data-action="habit-edit-open"
      data-id="${habit.id}">${icon('pencil', 16)}Editar</button><button type="button" class="btn ghost"
      data-action="habit-history-open" data-id="${habit.id}">${icon('chart', 16)}Histórico completo</button>`,
    'habit-detail',
  );
}

// Bloco Corpo: registrar o peso de hoje e a meta.
export function dlgBodyWeight() {
  const todayEntry = (S.weight || []).find((entry) => entry.date === today());
  const kgText = (value) => (Number.isFinite(value) ? String(value).replace('.', ',') : '');
  return dlgWrap(
    h`<div class="head"><div><h2 id="dt">Peso</h2><p class="small muted">Os dois campos são opcionais.</p></div>${closeBtn}</div>
    <form id="dlgform" class="form" data-form="body-weight" novalidate>
      <label class="f full">Peso de hoje<span class="water-weight-input"><input id="f0" name="weightKg" type="text"
        inputmode="decimal" autocomplete="off" maxlength="6" value="${kgText(todayEntry?.kg)}"
        placeholder="Ex.: 65,5"><span aria-hidden="true">kg</span></span></label>
      <label class="f full">Meta de peso<span class="water-weight-input"><input name="goalKg" type="text"
        inputmode="decimal" autocomplete="off" maxlength="6" value="${kgText(S.settings.prefs.weightGoalKg)}"
        placeholder="Ex.: 62"><span aria-hidden="true">kg</span></span><span class="small muted">É uma referência sua,
        não uma recomendação médica.</span></label>
    </form>`,
    h`<button type="submit" form="dlgform" class="btn primary">Salvar</button>`,
  );
}
