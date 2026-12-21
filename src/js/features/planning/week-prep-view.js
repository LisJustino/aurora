// Telas de "Preparar a semana": convite em Hoje, quatro passos e o fim. Só desenham o que recebem.
import { h, raw } from '../../utils/dom.js';
import { icon } from '../../utils/icons.js';
import { halfSun } from '../../utils/half-sun.js';
import { DIAS, shortDate } from '../../utils/dates.js';
import { canDrop, DROP, lateLabel, SOMEDAY, weekdayName } from './week-prep.js';

const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
const cap = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const dayNumber = (day) => Number(day.slice(8, 10));
const hour = (time) => {
  const [hours, minutes] = String(time).split(':');
  return minutes && minutes !== '00' ? `${Number(hours)}h${minutes}` : `${Number(hours)}h`;
};
const pressed = (on) => raw(`aria-pressed="${on ? 'true' : 'false'}"`);

export function inviteText({ late, tasks, bills }) {
  const ahead = [tasks ? many(tasks, 'tarefa', 'tarefas') : '', bills ? many(bills, 'conta', 'contas') : '']
    .filter(Boolean)
    .join(' e ');
  const past = late ? `${late === 1 ? 'Ficou' : 'Ficaram'} ${many(late, 'tarefa', 'tarefas')} para trás` : '';
  if (past && ahead) return `${past}, e a próxima semana tem ${ahead}.`;
  if (past) return `${past}. Veja o que fazer com ${late === 1 ? 'ela' : 'elas'}.`;
  return ahead ? `A próxima semana tem ${ahead}.` : 'Veja como foi a semana e escolha o que mais importa na próxima.';
}

export const renderWeekInvite = (counts) => h`<section class="week-invite" aria-labelledby="week-invite-title">
    <h2 id="week-invite-title">Vamos preparar a semana?</h2>
    <p>${inviteText(counts)}</p>
    <button type="button" class="btn primary block" data-action="week-prep-start">Começar</button>
    <button type="button" class="btn ghost block" data-action="week-prep-skip">Hoje não</button>
  </section>`;

const frame = ({ step, title, sub, body, action, submit = false }) => h`<section class="week-prep" data-step="${step}">
    <div class="week-prep-top">${
      step > 1
        ? h`<button type="button" class="week-prep-back" data-action="week-prep-go" data-v="${step - 1}">${icon('chevLeft', 16)}Voltar</button>`
        : h`<button type="button" class="week-prep-back" data-action="week-prep-close">Fechar</button>`
    }<span class="week-prep-count">${halfSun({ value: step, total: 4, size: 'sm', stroke: 26, label: `Passo ${step} de 4` })}<span
      aria-hidden="true">${step} de 4</span></span></div>
    <h1 id="week-prep-title" tabindex="-1">${title}</h1>
    <p class="week-prep-sub">${sub}</p>
    ${body}
    <div class="week-prep-foot"><button type="${submit ? 'submit' : 'button'}" class="btn primary block"
      ${submit ? '' : raw(`data-action="week-prep-go" data-v="${step + 1}"`)}>${action}</button></div>
  </section>`;

const line = (title, note) =>
  h`<li class="week-prep-line"><b>${title}</b>${note ? h`<small>${note}</small>` : ''}</li>`;

export function renderPrepPast({ range, suns, done, total, compare, habit, money }) {
  return frame({
    step: 1,
    title: total && done / total >= 0.7 ? 'Sua semana foi boa' : 'Como foi a sua semana',
    sub: range,
    body: h`<div class="card week-prep-suns">${suns}</div><ul class="card week-prep-card">${line(
      total ? `${done} de ${many(total, 'tarefa feita', 'tarefas feitas')}` : 'Nenhuma tarefa nesta semana',
      compare,
    )}${habit ? line(`${habit.name}, ${habit.done} de ${many(habit.total, 'dia', 'dias')}`, 'Seu hábito mais constante') : ''}${
      money ? line(money.title, money.note) : ''
    }</ul>`,
    action: 'Continuar',
  });
}

function leftoverRow({ task, choice, days, today, open }) {
  const chosenDay = ![SOMEDAY, DROP].includes(choice);
  const chip = (
    value,
    label,
    extra = '',
  ) => h`<button type="button" class="week-prep-chip" data-action="week-prep-choose"
    data-id="${task.id}" data-v="${value}" ${pressed(choice === value)} aria-label="${label}: ${task.title}">${label}${extra}</button>`;
  return h`<li class="week-prep-line"><b>${task.title}</b><small>${lateLabel(task.dueDate, today)}</small>
    <div class="week-prep-chips" role="group" aria-label="O que fazer com ${task.title}"><button type="button"
      class="week-prep-chip" data-action="week-prep-days" data-id="${task.id}" ${pressed(chosenDay)}
      aria-expanded="${open ? 'true' : 'false'}" aria-label="${chosenDay ? `${weekdayName(choice)}. Trocar o dia` : 'Escolher um dia'}: ${task.title}">${
        chosenDay ? weekdayName(choice) : 'Outro dia'
      }${icon('chevDown', 14)}</button>${chip(SOMEDAY, 'Um dia')}${canDrop(task) ? chip(DROP, 'Soltar') : ''}</div>${
        open
          ? h`<div class="week-prep-days" role="group" aria-label="Dia da semana para ${task.title}">${days.map(
              (
                day,
              ) => h`<button type="button" class="week-prep-chip" data-action="week-prep-choose" data-id="${task.id}"
              data-v="${day}" ${pressed(choice === day)} aria-label="${weekdayName(day)}, ${dayNumber(day)}">${cap(
                DIAS[new Date(`${day}T12:00:00`).getDay()],
              )}</button>`,
            )}</div>`
          : ''
      }</li>`;
}

export function renderPrepLeft({ items, rest, choices, days, today, openId }) {
  return frame({
    step: 2,
    title: items.length ? 'O que ficou para trás' : 'Nada ficou para trás',
    sub: items.length ? 'Decida cada uma. Soltar também vale.' : 'Você começa a semana sem pendências.',
    body: items.length
      ? h`<ul class="card week-prep-card">${items.map((task) =>
          leftoverRow({ task, choice: choices[task.id], days, today, open: openId === task.id }),
        )}</ul><p class="week-prep-note">${
          rest ? `Mais ${many(rest, 'tarefa atrasada continua', 'tarefas atrasadas continuam')} na sua lista. ` : ''
        }Nada muda até você fechar a semana. O que for solto vai para a Lixeira.</p>`
      : '',
    action: 'Continuar',
  });
}

const DAY_TASKS = 3;
function agendaDay({ day, tasks, events, extras }) {
  const dot = (kind, text) => h`<p class="is-${kind}">${text}</p>`;
  const shown = tasks.length > DAY_TASKS ? tasks.slice(0, DAY_TASKS - 1) : tasks;
  const rest = tasks.length - shown.length;
  const rows = [
    ...events.map((event) => dot('plan', `${event.title}${event.time ? `, ${hour(event.time)}` : ''}`)),
    ...shown.map((task) => dot('plan', `${task.title}${task.time ? `, ${hour(task.time)}` : ''}`)),
    ...(rest ? [dot('plan', `Mais ${many(rest, 'tarefa', 'tarefas')}`)] : []),
    ...extras.map((item) =>
      item.kind === 'cycle'
        ? dot('cycle', 'Menstruação prevista')
        : dot('money', `${item.label}${item.amount ? `, ${item.amount}` : ''}`),
    ),
  ];
  return h`<li class="week-prep-day"><b><span class="sr">${weekdayName(day)}</span><span aria-hidden="true">${cap(
    DIAS[new Date(`${day}T12:00:00`).getDay()],
  )}</span> <small>${dayNumber(day)}</small></b><div>${rows.length ? rows : h`<p class="is-free">Livre</p>`}</div></li>`;
}

export function renderPrepNext({ range, week, suggestion }) {
  return frame({
    step: 3,
    title: 'A semana que vem',
    sub: range,
    body: h`${
      suggestion
        ? h`<section class="week-prep-hint" aria-label="Sugestão"><p><b>${weekdayName(suggestion.from)} está ${[0, 6].includes(new Date(`${suggestion.from}T12:00:00`).getDay()) ? 'cheio' : 'cheia'}.</b> Passar
      “${suggestion.task.title}” para ${weekdayName(suggestion.to).toLowerCase()}?</p><div class="week-prep-chips"><button type="button"
      class="week-prep-chip is-yes" data-action="week-prep-move" data-id="${suggestion.task.id}" data-v="${suggestion.to}">Passar</button><button
      type="button" class="week-prep-chip" data-action="week-prep-keep" data-v="${suggestion.from}">Deixar assim</button></div></section>`
        : ''
    }<ul class="card week-prep-card">${week.map(agendaDay)}</ul>`,
    action: 'Continuar',
  });
}

export function renderPrepFocus({ options, focusId, money }) {
  const radio = (
    value,
    title,
    note,
    checked = false,
  ) => h`<label class="week-prep-pick"><input type="radio" name="focus"
    value="${value}" ${checked ? raw('checked') : ''}><span><b>${title}</b>${note ? h`<small>${note}</small>` : ''}</span></label>`;
  return h`<form data-form="week-prep-finish">${frame({
    step: 4,
    title: 'O que mais importa?',
    sub: 'Escolha uma. Ela fica no alto de Hoje até ficar pronta.',
    body: h`<fieldset class="card week-prep-card"><legend class="sr">O mais importante da semana</legend>${options.map(
      (task) =>
        radio(task.id, task.title, `${weekdayName(task.dueDate)}, ${dayNumber(task.dueDate)}`, task.id === focusId),
    )}${radio('outra', 'Escrever outra', '')}<input class="input week-prep-other" name="other" maxlength="200"
      aria-label="O que mais importa na semana" placeholder="Ex.: descansar no sábado" autocomplete="off"></fieldset>${
        money ? h`<ul class="card week-prep-card">${line(money.title, money.note)}</ul>` : ''
      }`,
    action: 'Fechar a semana',
    submit: true,
  })}</form>`;
}

export function renderPrepDone({ first, focus, scheduled, someday, dropped, bills }) {
  const settled = [
    scheduled ? `${scheduled} com dia marcado` : '',
    someday ? `${someday} para um dia` : '',
    dropped ? many(dropped, 'solta', 'soltas') : '',
  ].filter(Boolean);
  const total = scheduled + someday + dropped;
  const lines = [
    focus
      ? line(
          focus.title,
          focus.day ? `O mais importante, até ${weekdayName(focus.day).toLowerCase()}` : 'O mais importante da semana',
        )
      : '',
    total ? line(many(total, 'pendência resolvida', 'pendências resolvidas'), settled.join(', ')) : '',
    bills.count ? line(many(bills.count, 'conta a pagar', 'contas a pagar'), bills.note) : '',
  ].filter(Boolean);
  return h`<section class="week-prep is-done">
    <div class="week-prep-sun">${halfSun({ value: 1, total: 1, stroke: 26, label: 'Semana preparada' })}</div>
    <h1 id="week-prep-title" tabindex="-1">Semana pronta</h1>
    <p class="week-prep-sub">${first}</p>
    ${lines.length ? h`<ul class="card week-prep-card">${lines}</ul>` : ''}
    <div class="week-prep-foot"><button type="button" class="btn primary block" data-action="week-prep-week">Ver minha semana</button><button
      type="button" class="btn ghost block" data-action="week-prep-note">Escrever uma nota</button></div>
  </section>`;
}

export const billsNote = (bills, amount) => {
  const days = [...new Set(bills.map((item) => item.date))].map((day) => weekdayName(day).toLowerCase());
  const when = days.length > 2 ? 'Ao longo da semana' : cap(days.join(' e '));
  return `${when}${amount ? `, ${amount}` : ''}`;
};
export const untilNote = (day) =>
  day ? `Até ${shortDate(day)}, no ritmo de Finanças` : 'No ritmo que Finanças calcula por dia';
