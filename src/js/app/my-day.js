// "Meu dia" no Planejar: as 3 do dia, as rotinas de hoje e o dia em blocos (agenda, tarefas com hora e horários livres).
import { h } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { pk, today } from '../utils/dates.js';
import {
  busyBlocks,
  DAY_END,
  DAY_START,
  DEFAULT_DURATION,
  durationLabel,
  freeSlots,
  normalizeDuration,
  toMinutes,
  toTime,
} from '../features/planning/day-blocks.js';
import {
  DAY_FOCUS_LIMIT,
  eveningLeftovers,
  focusCandidates,
  focusPhase,
  normalizeDayFocus,
} from '../features/planning/day-focus.js';
import {
  normalizeRoutineLog,
  normalizeRoutines,
  ROUTINE_TEMPLATES,
  routineProgress,
  routinesForDay,
} from '../features/planning/routines.js';
import { calendarEventsOn } from './google-agenda.js';
import { plural } from './core.js';
import { plannedTasks, S, ui } from './state.js';

const isAgendaCopy = (task) => String(task.groupId || '').startsWith('google-calendar:');
const nowMinutes = () => {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
};

// Tarefas de hoje (e atrasadas) que ainda não têm hora: são as que dá para encaixar nos horários livres.
export function dayModel(day = today()) {
  const tasks = plannedTasks().filter((task) => !isAgendaCopy(task));
  const timed = tasks.filter((task) => task.dueDate === day && toMinutes(task.time) !== null);
  const events = calendarEventsOn(day, { respectFilters: false });
  const blocks = busyBlocks({
    events: events.map((event) => ({ ...event, time: event.allDay ? '' : event.time })),
    tasks: timed,
  });
  const from = day === today() ? Math.ceil(nowMinutes() / 15) * 15 : 0;
  const slots = freeSlots(blocks, { start: DAY_START, end: DAY_END, from });
  const unplaced = tasks
    .filter((task) => !task.done && task.dueDate && task.dueDate <= day && toMinutes(task.time) === null)
    .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || '') || (a.order || 0) - (b.order || 0));
  return { day, tasks, events, blocks, slots, unplaced, allDay: events.filter((event) => event.allDay) };
}

const range = (start, end) => `${toTime(start)} às ${toTime(end)}`;

function focusCard(day) {
  const entry = normalizeDayFocus(S.settings.prefs.dayFocus)[day];
  const ids = entry?.ids || [];
  const phase = ui.focusPicking ? 'morning' : focusPhase(new Date().getHours(), entry);
  const tasks = plannedTasks();
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const picked = ids.map((id) => byId.get(id)).filter(Boolean);
  const head = (text) => h`<div class="head"><div><h3 id="day-focus-title">As 3 do dia</h3><p
    class="small muted">${text}</p></div>${
      phase === 'day' ? h`<button type="button" class="btn sm" data-action="day-focus-edit">Trocar</button>` : ''
    }</div>`;
  if (phase === 'closed') {
    const done = picked.filter((task) => task.done).length;
    return h`<section class="card day-focus is-closed" aria-labelledby="day-focus-title">${head(
      picked.length
        ? `Dia fechado com ${done} de ${picked.length} ${plural(picked.length, 'principal feita', 'principais feitas')}.`
        : 'Dia fechado. Amanhã você escolhe as próximas.',
    )}<button type="button" class="btn sm" data-action="day-focus-reopen">Reabrir o dia</button></section>`;
  }
  if (phase === 'evening') {
    const leftovers = eveningLeftovers(tasks, day, ids);
    const done = picked.filter((task) => task.done).length;
    return h`<section class="card day-focus is-evening" aria-labelledby="day-focus-title">${head(
      picked.length
        ? `Você fez ${done} de ${picked.length} das principais de hoje.`
        : 'Hora de fechar o dia: veja o que ficou aberto.',
    )}${
      leftovers.length
        ? h`<p class="day-focus-label">Ficou para depois</p><ul class="day-focus-list">${leftovers.map(
            (task) => h`<li class="day-focus-row"><span class="day-focus-title">${task.title}${
              ids.includes(task.id) ? h`<small>Era uma das 3</small>` : ''
            }</span><button type="button" class="btn sm" data-action="day-focus-defer" data-id="${task.id}"
              aria-label="Passar para amanhã: ${task.title}">Amanhã</button></li>`,
          )}</ul>`
        : h`<p class="small muted" role="status">Nada ficou aberto hoje.</p>`
    }<div class="day-focus-actions">${
      leftovers.length > 1
        ? h`<button type="button" class="btn" data-action="day-focus-defer-all">Passar tudo para amanhã</button>`
        : ''
    }<button type="button" class="btn primary" data-action="day-focus-close">Fechar o dia</button></div></section>`;
  }
  if (phase === 'day') {
    return h`<section class="card day-focus" aria-labelledby="day-focus-title">${head(
      `${picked.filter((task) => task.done).length} de ${picked.length} feitas.`,
    )}<ul class="day-focus-list">${picked.map(
      (task) => h`<li class="day-focus-row ${task.done ? 'is-done' : ''}"><button type="button" class="day-focus-check"
        role="checkbox" aria-checked="${String(task.done === true)}" data-action="toggle" data-id="${task.id}"
        aria-label="${task.done ? 'Reabrir' : 'Concluir'}: ${task.title}">${task.done ? icon('check', 18) : ''}</button><span
        class="day-focus-title">${task.title}${task.time ? h`<small>${task.time}</small>` : ''}</span></li>`,
    )}</ul></section>`;
  }
  const candidates = focusCandidates(tasks, day).sort(
    (a, b) => (b.priority === 'high') - (a.priority === 'high') || (a.time || '99:99').localeCompare(b.time || '99:99'),
  );
  return h`<section class="card day-focus is-picking" aria-labelledby="day-focus-title">${head(
    candidates.length
      ? `Escolha até ${DAY_FOCUS_LIMIT} tarefas que fariam o dia valer a pena. ${ids.length} de ${DAY_FOCUS_LIMIT} escolhidas.`
      : 'Nenhuma tarefa para hoje ainda. Crie uma tarefa para hoje e ela aparece aqui.',
  )}${
    candidates.length
      ? h`<ul class="day-focus-list">${candidates.slice(0, 12).map(
          (
            task,
          ) => h`<li><button type="button" class="day-focus-pick" data-action="day-focus-toggle" data-id="${task.id}"
            aria-pressed="${String(ids.includes(task.id))}"><span class="day-focus-star" aria-hidden="true">${
              ids.includes(task.id) ? icon('check', 16) : ''
            }</span><span class="day-focus-title">${task.title}${
              task.dueDate < day ? h`<small>Atrasada</small>` : task.time ? h`<small>${task.time}</small>` : ''
            }</span></button></li>`,
        )}</ul>`
      : ''
  }${
    ids.length
      ? h`<div class="day-focus-actions"><button type="button" class="btn primary" data-action="day-focus-done">Pronto</button></div>`
      : ''
  }</section>`;
}

function routinesCard(day) {
  const routines = normalizeRoutines(S.settings.prefs.routines);
  const log = normalizeRoutineLog(S.settings.prefs.routineLog);
  const todays = routinesForDay(routines, pk(day).getDay()).sort((a, b) =>
    (a.time || '99:99').localeCompare(b.time || '99:99'),
  );
  const others = routines.filter((routine) => !todays.includes(routine));
  return h`<section class="card day-routines" aria-labelledby="day-routines-title">
    <div class="head"><div><h3 id="day-routines-title">Rotinas</h3><p class="small muted">${
      routines.length
        ? todays.length
          ? 'Listas de passos que se repetem. Marque um por um ou tudo de uma vez.'
          : 'Nenhuma rotina para hoje.'
        : 'Uma lista de passos que se repete, como a rotina da manhã. Comece por um modelo ou do zero.'
    }</p></div><button type="button" class="btn sm" data-action="routine-new">${icon('plus', 16)}Nova</button></div>
    ${todays.map((routine) => {
      const progress = routineProgress(routine, log, day);
      return h`<article class="routine ${progress.complete ? 'is-complete' : ''}" aria-label="${routine.name}">
        <div class="routine-head"><div><h4>${routine.name}</h4><p class="small muted">${
          routine.time ? `${routine.time} · ` : ''
        }${progress.count} de ${progress.total}</p></div><div class="routine-tools"><button type="button" class="btn sm"
          data-action="routine-all" data-routine="${routine.id}">${progress.complete ? 'Desmarcar' : 'Marcar tudo'}</button><button
          type="button" class="ibtn" data-action="routine-edit" data-routine="${routine.id}"
          aria-label="Editar rotina: ${routine.name}">${icon('pencil', 18)}</button></div></div>
        <ul class="routine-steps">${routine.steps.map(
          (step) => h`<li><button type="button" class="routine-step" role="checkbox"
            aria-checked="${String(progress.done.has(step.id))}" data-action="routine-step" data-routine="${routine.id}"
            data-step="${step.id}"><span class="routine-box" aria-hidden="true">${
              progress.done.has(step.id) ? icon('check', 16) : ''
            }</span><span>${step.title}</span></button></li>`,
        )}</ul></article>`;
    })}
    ${
      routines.length
        ? others.length
          ? h`<details class="routine-others"><summary>Outros dias (${others.length})</summary><ul>${others.map(
              (
                routine,
              ) => h`<li><span>${routine.name}</span><button type="button" class="btn sm" data-action="routine-edit"
                data-routine="${routine.id}">Editar</button></li>`,
            )}</ul></details>`
          : ''
        : h`<div class="routine-templates" role="group" aria-label="Modelos de rotina">${ROUTINE_TEMPLATES.map(
            (template) => h`<button type="button" class="screen-pill" data-action="routine-template"
              data-id="${template.id}">${icon('repeat', 15)}${template.name}</button>`,
          )}</div>`
    }
  </section>`;
}

function blocksCard(day) {
  const model = dayModel(day);
  const picking = ui.blockPick && model.unplaced.some((task) => task.id === ui.blockPick) ? ui.blockPick : '';
  const pickedTask = picking ? model.unplaced.find((task) => task.id === picking) : null;
  const rows = [
    ...model.blocks.map((block) => ({ ...block, type: 'block' })),
    ...model.slots.map((slot) => ({ ...slot, type: 'slot' })),
  ].sort((a, b) => a.start - b.start || (a.type === 'slot') - (b.type === 'slot'));
  const freeTotal = model.slots.reduce((sum, slot) => sum + slot.end - slot.start, 0);
  return h`<section class="card day-blocks" aria-labelledby="day-blocks-title">
    <div class="head"><div><h3 id="day-blocks-title">Dia em blocos</h3><p class="small muted">${
      freeTotal
        ? `${durationLabel(freeTotal)} livres até as ${toTime(DAY_END)}.`
        : 'Sem horário livre até o fim do dia.'
    }</p></div></div>
    ${
      model.allDay.length
        ? h`<p class="day-blocks-allday">${icon('calendar', 15)}Dia inteiro: ${model.allDay.map((event) => event.title).join(', ')}</p>`
        : ''
    }
    ${
      model.unplaced.length
        ? h`<div class="day-blocks-tray"><p class="day-focus-label">${
            pickedTask
              ? `Toque num horário livre para colocar “${pickedTask.title}”.`
              : 'Sem hora ainda. Toque numa tarefa e depois num horário livre, ou use Encaixar.'
          }</p><ul>${model.unplaced.slice(0, 12).map(
            (task) => h`<li class="day-block-task ${picking === task.id ? 'is-picked' : ''}" draggable="true"
              data-block-task="${task.id}"><button type="button" class="day-block-pick" data-action="day-block-pick"
              data-id="${task.id}" aria-pressed="${String(picking === task.id)}"><span>${task.title}</span><small>${durationLabel(
                normalizeDuration(task.duration) || DEFAULT_DURATION,
              )}</small></button><button type="button" class="btn sm" data-action="day-block-fit" data-id="${task.id}"
              aria-label="Encaixar no próximo horário livre: ${task.title}">Encaixar</button></li>`,
          )}</ul></div>`
        : ''
    }
    <ol class="day-timeline" aria-label="Linha do tempo de hoje">${rows.map((row) =>
      row.type === 'slot'
        ? h`<li class="day-slot ${picking ? 'is-target' : ''}" data-slot-start="${row.start}" data-slot-end="${row.end}"><span
            class="day-time">${toTime(row.start)}</span>${
              picking
                ? h`<button type="button" class="day-slot-drop" data-action="day-block-place" data-start="${row.start}"
                    data-end="${row.end}">Colocar aqui · livre ${range(row.start, row.end)}</button>`
                : h`<span class="day-slot-label">Livre · ${durationLabel(row.end - row.start)}</span>`
            }</li>`
        : h`<li class="day-block is-${row.kind} ${row.done ? 'is-done' : ''}"><span class="day-time">${toTime(
            row.start,
          )}</span><div class="day-block-body"><b>${row.title}</b><small>${
            row.kind === 'event'
              ? `Agenda · até ${toTime(row.end)}`
              : `${durationLabel(row.end - row.start)} · até ${toTime(row.end)}`
          }</small></div>${
            row.kind === 'task'
              ? h`<button type="button" class="ibtn" data-action="day-block-unplace" data-id="${row.id}"
                  aria-label="Tirar do horário: ${row.title}">${icon('close', 16)}</button>`
              : ''
          }</li>`,
    )}${
      rows.length ? '' : h`<li class="day-slot"><span class="day-slot-label">O dia já acabou por aqui.</span></li>`
    }</ol>
  </section>`;
}

export function myDayView() {
  const day = today();
  return h`<div class="my-day">${focusCard(day)}${blocksCard(day)}${routinesCard(day)}</div>`;
}

// Faixa curta no topo de Tarefas: lembra de escolher as 3 de manhã e de fechar o dia à noite.
export function myDayBanner() {
  const day = today();
  const entry = normalizeDayFocus(S.settings.prefs.dayFocus)[day];
  const phase = focusPhase(new Date().getHours(), entry);
  if (phase === 'closed' || phase === 'day') return '';
  if (phase === 'morning' && !focusCandidates(plannedTasks(), day).length) return '';
  if (phase === 'evening' && !eveningLeftovers(plannedTasks(), day, entry?.ids || []).length && !entry?.ids?.length)
    return '';
  return h`<button type="button" class="my-day-banner" data-action="plan-view" data-v="dia">${icon(
    phase === 'evening' ? 'moon' : 'sun',
    18,
  )}<span>${phase === 'evening' ? 'Fechar o dia: veja o que ficou e passe para amanhã.' : 'Escolha as 3 do dia.'}</span>${icon(
    'chevRight',
    16,
  )}</button>`;
}
