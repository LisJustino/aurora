import { longDate, MESES_L, today } from '../../utils/dates.js';
import { h, raw } from '../../utils/dom.js';
import { icon } from '../../utils/icons.js';
import {
  CYCLE_GOALS,
  cycleGoalKind,
  cycleGoalLabel,
  hotFlashCount,
  hotFlashesOn,
  PILL_ACTIVE_OPTIONS,
  PILL_PAUSE_OPTIONS,
  pillPackDay,
  pregnancyProgress,
  upcomingAppointments,
} from './goal.js';
import { CYC } from './options.js';

const dayMonth = (key) => `${Number(key.slice(8, 10))} de ${MESES_L[Number(key.slice(5, 7)) - 1]}`;
const plural = (n, one, many) => (n === 1 ? one : many);
const appointmentLabel = (item) => `${dayMonth(item.date)}${item.time ? ` às ${item.time}` : ''}`;

// Escolha do objetivo (e a data prevista, na gravidez). Consultas e cartela ficam à vista, fora daqui.
export function cycleGoalCard({ goal, ui }) {
  const kind = cycleGoalKind(goal);
  const open = ui.openDetails['cycle-goal'] ?? (kind === 'pregnant' && !goal.dueDate);
  const pregnancyFields =
    kind === 'pregnant'
      ? h`<form class="cycle-goal-form" data-form="cycle-due-date">
          <label class="field"><span>Data prevista do parto</span><input type="date" name="dueDate"
            value="${goal.dueDate || ''}" required></label>
          <button type="submit" class="btn sm">Salvar data</button>
        </form>`
      : '';
  return h`<details id="d-cycle-goal" class="card cycle-goal-card cycle-accordion" ${open ? raw('open') : ''}>
    <summary class="cycle-accordion-summary">
      <span class="cycle-accordion-icon" aria-hidden="true">${icon('target', 17)}</span>
      <span class="cycle-accordion-copy"><strong>Seu objetivo</strong><small>${cycleGoalLabel(goal)}</small></span>
      ${icon('chevDown', 18)}
    </summary>
    <div class="cycle-goal-body">
      <div class="cycle-goal-options" role="group" aria-label="Objetivo do Ciclo">${CYCLE_GOALS.map(
        (item) => h`<button type="button" class="cycle-goal-option" data-action="cycle-goal-kind" data-v="${item.id}"
          aria-pressed="${String(kind === item.id)}"><b>${item.label}</b><small>${item.hint}</small></button>`,
      )}</div>
      ${pregnancyFields}
    </div>
  </details>`;
}

// Consultas e cartela da pílula, cada uma no seu cartão.
export function cycleCareCards({ goal }) {
  const kind = cycleGoalKind(goal);
  const tdy = today();
  const appointments = goal.appointments || [];
  const pill = goal.pill;
  const appointmentFields = h`<section class="card cycle-goal-sub">
          <h2>Consultas</h2>
          ${
            appointments.length
              ? h`<ul class="cycle-goal-list">${appointments.map(
                  (
                    item,
                  ) => h`<li class="${item.date < tdy ? 'is-past' : ''}"><span><b>${item.title}</b><small>${appointmentLabel(item)}</small></span>
                    <button type="button" class="ibtn" data-action="cycle-appointment-remove" data-id="${item.id}"
                      aria-label="Remover ${item.title} de ${appointmentLabel(item)}">${icon('close', 16)}</button></li>`,
                )}</ul>`
              : h`<p class="fine">Nenhuma consulta anotada.</p>`
          }
          <form class="cycle-goal-form is-appointment" data-form="cycle-appointment">
            <label class="field"><span>Dia</span><input type="date" name="date" required></label>
            <label class="field"><span>Hora</span><input type="time" name="time"></label>
            <label class="field is-wide"><span>O que é</span><input type="text" name="title" maxlength="80"
              placeholder="${kind === 'pregnant' ? 'Pré-natal, ultrassom…' : 'Ginecologista, exame…'}"></label>
            <button type="submit" class="btn sm">Adicionar consulta</button>
          </form>
        </section>`;
  const pillFields = ['track', 'perimenopause'].includes(kind)
    ? h`<section class="card cycle-goal-sub">
        <h2>Cartela da pílula</h2>
        <p class="fine">Opcional. Com o dia em que a cartela atual começou, o Ciclo mostra em que comprimido você está.</p>
        <form class="cycle-goal-form" data-form="cycle-pill">
          <label class="field"><span>A cartela atual começou em</span><input type="date" name="start"
            value="${pill?.start || ''}" max="${tdy}" required></label>
          <label class="field"><span>Comprimidos ativos</span><select name="active">${PILL_ACTIVE_OPTIONS.map(
            (n) => h`<option value="${n}" ${(pill?.active || 21) === n ? raw('selected') : ''}>${n}</option>`,
          )}</select></label>
          <label class="field"><span>Dias de pausa</span><select name="pause">${PILL_PAUSE_OPTIONS.map(
            (n) =>
              h`<option value="${n}" ${(pill?.pause ?? 7) === n ? raw('selected') : ''}>${n === 0 ? 'Sem pausa' : n}</option>`,
          )}</select></label>
          <div class="row"><button type="submit" class="btn sm">Salvar cartela</button>${
            pill
              ? h`<button type="button" class="btn ghost sm" data-action="cycle-pill-clear">Remover cartela</button>`
              : ''
          }</div>
        </form>
      </section>`
    : '';
  return h`<div class="cycle-care-grid">${appointmentFields}${pillFields}</div>`;
}

export function pregnancyCard({ goal }) {
  const tdy = today();
  const progress = pregnancyProgress(goal.dueDate, tdy);
  const next = upcomingAppointments(goal, tdy)[0];
  if (!progress) {
    return h`<section class="card cycle-goal-main" aria-labelledby="cycle-pregnancy-title">
      <h2 id="cycle-pregnancy-title">Gravidez</h2>
      <p>Informe a data prevista do parto em Seu objetivo para ver as semanas.</p>
    </section>`;
  }
  const weekText = progress.day
    ? `${progress.week} ${plural(progress.week, 'semana', 'semanas')} e ${progress.day} ${plural(progress.day, 'dia', 'dias')}`
    : `${progress.week} ${plural(progress.week, 'semana', 'semanas')}`;
  const left =
    progress.daysLeft > 0
      ? `Faltam ${progress.daysLeft} ${plural(progress.daysLeft, 'dia', 'dias')} para a data prevista, ${dayMonth(goal.dueDate)}.`
      : progress.daysLeft === 0
        ? 'A data prevista é hoje.'
        : `A data prevista foi ${dayMonth(goal.dueDate)}.`;
  const pct = Math.min(100, Math.round(((280 - Math.max(0, progress.daysLeft)) / 280) * 100));
  return h`<section class="card cycle-goal-main is-pregnant" aria-labelledby="cycle-pregnancy-title">
    <p class="section-kicker">${progress.trimester}º trimestre</p>
    <h2 id="cycle-pregnancy-title">${weekText}</h2>
    <p>${left}</p>
    <div class="cycle-goal-bar" role="img" aria-label="${pct}% das 40 semanas"><i style="width:${pct}%"></i></div>
    ${
      next
        ? h`<p class="cycle-goal-next">${icon('calendar', 15)}<span>Próxima consulta: <b>${next.title}</b>, ${appointmentLabel(next)}.</span></p>`
        : ''
    }
    <p class="fine">As semanas são contadas a partir da data prevista e não substituem o acompanhamento pré-natal.</p>
  </section>`;
}

export function conceiveCard({ log, sel, fertileText }) {
  const tdy = today();
  const testRow = (category, label) => h`<div class="cycle-goal-tests" role="group" aria-label="${label}">
    <span class="cycle-quick-label">${label}</span>
    <div class="cycle-quick-energy-row">${[
      ['positive', 'Positivo'],
      ['negative', 'Negativo'],
    ].map(
      ([value, text]) => h`<button type="button" class="chip" data-action="cyc-test-quick" data-c="${category}"
        data-v="${value}" aria-pressed="${String(log[category] === value)}">${text}</button>`,
    )}</div>
  </div>`;
  return h`<section class="card cycle-goal-main" aria-labelledby="cycle-conceive-title">
    <h2 id="cycle-conceive-title">Tentando engravidar</h2>
    <p>${fertileText}</p>
    <p class="cycle-goal-day">${sel === tdy ? 'Testes de hoje' : `Testes de ${longDate(sel)}`}</p>
    ${testRow('ovulationTestResult', 'Teste de ovulação')}
    ${testRow('pregnancyTestResult', 'Teste de gravidez')}
    <p class="fine">A janela fértil é uma estimativa e pode variar. Para planejar uma gravidez, converse com um profissional de saúde.</p>
  </section>`;
}

export function menopauseCard({ goal, log }) {
  const tdy = today();
  const times = hotFlashesOn(goal, tdy);
  const week = hotFlashCount(goal, tdy, 7);
  const sleep = CYC.find(({ id }) => id === 'sleep');
  return h`<section class="card cycle-goal-main" aria-labelledby="cycle-meno-title">
    <h2 id="cycle-meno-title">Ondas de calor</h2>
    <p>${
      times.length
        ? `Hoje: ${times.length} ${plural(times.length, 'vez', 'vezes')}. Nos últimos 7 dias: ${week}.`
        : week
          ? `Nenhuma hoje. Nos últimos 7 dias: ${week}.`
          : 'Toque quando sentir uma, e a hora fica anotada.'
    }</p>
    ${
      times.length
        ? h`<div class="cycle-goal-times" role="list" aria-label="Horários de hoje">${times.map(
            (time) => h`<span role="listitem" class="chip">${time}<button type="button" class="cycle-goal-x"
              data-action="cycle-flash-remove" data-d="${tdy}" data-t="${time}"
              aria-label="Remover onda de calor das ${time}">${icon('close', 12)}</button></span>`,
          )}</div>`
        : ''
    }
    <div class="row cycle-goal-actions">
      <button type="button" class="btn primary sm" data-action="cycle-flash-now">${icon('flame', 16)}Tive uma agora</button>
      <form class="cycle-goal-inline" data-form="cycle-flash-time">
        <label class="sr" for="cycle-flash-time">Hora de outra onda de calor</label>
        <input id="cycle-flash-time" type="time" name="time" required>
        <button type="submit" class="btn sm">Anotar</button>
      </form>
    </div>
    <div class="cycle-goal-tests" role="group" aria-label="Sono da noite">
      <span class="cycle-quick-label">Sono da noite</span>
      <div class="cycle-quick-energy-row">${(sleep?.opts || []).map(
        ([value, label]) => h`<button type="button" class="chip" data-action="cyc-single-quick" data-c="sleep"
          data-v="${value}" aria-pressed="${String(log.sleep === value)}">${label}</button>`,
      )}</div>
    </div>
  </section>`;
}

export function pillCard({ goal, todayLog }) {
  const status = pillPackDay(goal.pill, today());
  if (!status) return '';
  const text = status.beforeStart
    ? `A cartela começa em ${status.startsIn} ${plural(status.startsIn, 'dia', 'dias')}.`
    : status.inPause
      ? `Pausa: dia ${status.pauseDay} de ${status.pause}. A próxima cartela começa em ${dayMonth(status.nextPack)}.`
      : `Comprimido ${status.pill} de ${status.active}.`;
  const taken = todayLog.medicationTaken === true;
  return h`<section class="card cycle-pill-card" aria-labelledby="cycle-pill-title">
    <div><h2 id="cycle-pill-title">Cartela da pílula</h2><p>${text}</p></div>
    ${
      status.beforeStart || status.inPause
        ? ''
        : h`<button type="button" class="btn sm${taken ? ' is-done' : ''}" data-action="cycle-pill-taken"
            aria-pressed="${String(taken)}">${icon(taken ? 'check' : 'pill', 16)}${taken ? 'Tomei hoje' : 'Marcar que tomei'}</button>`
    }
  </section>`;
}

export function positiveTestNotice(day) {
  return h`<aside class="notice cycle-positive-note" role="status">${icon('info', 18)}<span>Você registrou um teste de gravidez
    positivo em ${dayMonth(day)}. Quer acompanhar a gravidez no Ciclo?</span>
    <span class="row"><button type="button" class="btn primary sm" data-action="cycle-positive-yes">Acompanhar gravidez</button>
    <button type="button" class="btn ghost sm" data-action="cycle-positive-no">Agora não</button></span></aside>`;
}
