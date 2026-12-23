import { toggleOption, loggedCount, TOPICS } from '../../features/cycle/day-log.js';
import { endPeriod, openPeriod, startPeriod, startProblem } from '../../features/cycle/edit-periods.js';
import { GOALS, goalText } from '../../features/cycle/goal-text.js';
import {
  applyCycleGoal,
  hotFlashCount,
  hotFlashesOn,
  pendingPositiveTest,
  pregnancyProgress,
  upcomingAppointments,
  withHotFlash,
  withoutHotFlash,
} from '../../features/cycle/goal.js';
import { cycleOverview, goalOf, isNewToCycle, pillToday, usesPill } from '../../features/cycle/overview.js';
import { capitalize, dateLabel, hourLabel, plural, relativeDay, weekdayName } from '../../features/day/labels.js';
import { iconButton } from '../../ui/controls.js';
import { cycleArc } from '../../ui/cycle-arc.js';
import { duo, icon } from '../../ui/icons.js';
import { block, emptyState, list, listRow } from '../../ui/lists.js';
import { sun } from '../../ui/sun.js';
import { addDays, dayDiff, isDay, MESES, pad, shortDate } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { optionGroup, topicRow } from '../cycle-log.js';
import { openAppointmentSheet, openQuestionsSheet, setGoal } from '../sheets/appointment.js';
import { openCycleDaySheet } from '../sheets/cycle-day.js';
import { openCycleReport } from '../sheets/cycle-report.js';
import { askToLeaveCycle, dueDateProblem, openGoalSheet, openPillSheet } from '../sheets/cycle-setup.js';
import { openPeriodSheet } from '../sheets/period.js';
import { careHeader } from './care-header.js';

const SOON = 3;
const NO_FERTILE = [0, -1];
const TALLEST = 62;
const TODAY_TOPICS = ['bleeding', 'pain', 'mood', 'energy', 'sleep'];
const TOPICS_WITHOUT_PERIOD = ['sleep', 'energy', 'pain', 'mood'];
const SOURCE = 'Referência: FEBRASGO. Não é diagnóstico.';

const days = (count) => plural(count, 'dia', 'dias');
const inDays = (count) => (count === 0 ? 'hoje' : count > 0 ? `em ${days(count)}` : `há ${days(-count)}`);
const timeOf = (time) => {
  const [hour, minute] = time.split(':').map(Number);
  return hourLabel(hour + minute / 60);
};
const button = (title, action, kind = 'light', data = {}) =>
  h`<button class="btn btn-${kind}" type="button" data-action="${action}" data-value="${data.value ?? ''}">${title}</button>`;
/** Botão que abre o seletor de data ou de hora do aparelho. */
const picker = ({ title, name, type = 'date', kind = 'light', min, max }) =>
  h`<span class="btn btn-${kind} native-picker">${title}<input type="${type}" name="${name}" aria-label="${title}"
    min="${min || ''}" max="${max || ''}"></span>`;
const swatch = (tone, text, className = '') =>
  h`<span><i class="swatch ${className}" style="--tone:${tone}"></i>${text}</span>`;

/** @param {import('../app.js').App} app */
export function cycleScreen(app) {
  let openTopic = '';
  /** Objetivo tocado por quem está começando, à espera da data. */
  let starting = '';
  let isBusy = false;

  function change(message, mutate) {
    const undo = app.change(mutate);
    app.drawSmoothly();
    app.say(message, undo);
  }
  const begin = (day) => {
    const problem = startProblem(app.account, day, app.today);
    if (problem) return app.say(problem);
    change(day === app.today ? 'Período começou hoje' : `Período em ${dateLabel(day)}`, (account) =>
      startPeriod(account, day, app.today),
    );
  };

  const consent = () =>
    emptyState({
      icon: 'droplet',
      title: 'O Ciclo guarda dados de saúde',
      text: h`Só o que você decidir anotar, como fluxo, sintomas, intimidade, peso, remédio e o seu objetivo, como gravidez ou
        menopausa. Só você vê. Dá para retirar a autorização e apagar tudo quando quiser. Veja a
        <a href="/privacy">Política de Privacidade</a>.`,
      actions: h`<button class="btn btn-primary" type="button" data-action="allow"${isBusy && ' disabled'}>${
        isBusy ? 'Abrindo…' : 'Autorizar e abrir'
      }</button>`,
    });

  function welcome() {
    if (!starting)
      return h`<section class="narrow"><h2 class="diary-title">O que você quer acompanhar?</h2>
        <p class="muted">Dá para mudar quando quiser. Só aparece para você.</p>${list(
          GOALS.map(({ id, title, note, icon: drawing }) =>
            listRow({ title, note, lead: duo(drawing), data: { action: 'start-goal', value: id } }),
          ),
        )}</section>`;
    const isPregnant = starting === 'pregnant';
    return emptyState({
      icon: goalText(starting).icon,
      title: isPregnant ? 'Qual é a data prevista do parto?' : 'Quando começou o último período?',
      text: isPregnant ? 'As semanas são contadas a partir dela.' : 'Com essa data, o aurora estima os próximos dias.',
      actions: h`${picker({ title: 'Escolher o dia', name: 'first-date', kind: 'primary', ...(isPregnant ? { min: app.today } : { max: app.today }) })}
        ${!isPregnant && button('Não lembro', 'start-empty')}${button('Trocar o objetivo', 'start-goal', 'link')}`,
    });
  }

  function pregnancy(goal) {
    const progress = pregnancyProgress(goal.dueDate, app.today);
    if (!progress)
      return emptyState({
        icon: 'balloon-heart',
        title: 'Qual é a data prevista do parto?',
        text: 'As semanas são contadas a partir dela.',
        actions: picker({ title: 'Escolher o dia', name: 'due-date', kind: 'primary', min: app.today }),
      });
    const { week, day, daysLeft, trimester } = progress;
    const rest =
      daysLeft > 0
        ? `Faltam ${days(daysLeft)} para ${dateLabel(goal.dueDate)}.`
        : daysLeft
          ? `A data prevista foi ${dateLabel(goal.dueDate)}.`
          : 'A data prevista é hoje.';
    return h`<div class="cycle-sun">${sun(10, Math.max(1, Math.min(10, Math.floor(week / 4))))}</div>
      <p class="muted">${trimester}º trimestre</p><b class="cycle-figure">${plural(week, 'semana', 'semanas')}</b>
      <p class="lead">${day > 0 && `e ${days(day)}. `}${rest}</p>
      <p class="form-text">Conta feita pela data prevista. Não substitui o pré-natal.</p>`;
  }

  function hotFlashes(goal) {
    const { today } = app;
    const times = hotFlashesOn(goal, today);
    const week = Array.from({ length: 7 }, (_, index) => {
      const day = addDays(today, index - 6);
      return { day, count: hotFlashesOn(goal, day).length };
    });
    const most = Math.max(...week.map(({ count }) => count), 3);
    return h`<p class="muted">Ondas de calor hoje</p><b class="cycle-figure">${times.length}</b>
      <p class="muted">${hotFlashCount(goal, today)} nos últimos 7 dias</p>
      <div class="column-chart is-short" role="img" aria-label="${week.map(({ day, count }) => `${relativeDay(day, today)}: ${count}`).join(', ')}">${week.map(
        ({ day, count }) =>
          h`<div class="${day === today && 'is-current'}"><i style="--height:${count ? Math.round((count / most) * TALLEST) + 6 : 3}px"></i>${
            day === today ? 'hoje' : weekdayName(day)[0].toUpperCase()
          }</div>`,
      )}</div>${
        times.length > 0 &&
        h`<div class="chips">${times.map(
          (time) =>
            h`<button class="btn chip is-on" type="button" data-action="remove-flash" data-value="${time}" aria-label="Tirar a das ${timeOf(time)}">${timeOf(time)}${icon('x-lg')}</button>`,
        )}</div>`
      }<div class="actions">${button('Tive uma agora', 'flash', 'primary')}${picker({ title: 'Foi outra hora', name: 'flash-time', type: 'time' })}</div>`;
  }

  const otherDay = () => picker({ title: 'Foi outro dia', name: 'period-start', max: app.today });

  function arc(view) {
    const { today } = app;
    if (!view.lastStart)
      return h`<div class="cycle-arc">${cycleArc({ day: 0, length: 28, period: 5, fertile: [0, -1] })}<div><small>Próximo período</small><b>sem data</b></div></div>
        <p class="muted">Quando o período vier, toque em “Começou hoje”.</p>
        <div class="actions">${button('Começou hoje', 'begin', 'primary')}${otherDay()}</div>`;
    const isOpen = Boolean(openPeriod(app.account, today));
    const { fertileWindow } = view;
    const [label, value] =
      view.kind === 'conceive' && fertileWindow
        ? ['Janela fértil', fertileWindow.start <= today ? 'agora' : inDays(dayDiff(fertileWindow.start, today))]
        : view.periodDay
          ? ['Período', `dia ${view.periodDay}`]
          : [view.distance < 0 ? 'Período estimado' : 'Próximo período', inDays(view.distance)];
    const isSoon = view.kind !== 'conceive' && view.distance <= SOON;
    return h`<div class="cycle-arc">${cycleArc({ ...view.arc, fertile: view.arc.fertile || NO_FERTILE })}<div><small>${label}</small><b>${value}</b></div></div>
      <div class="legend is-ticks">${swatch('var(--sun-0)', 'Período')}${view.arc.fertile && swatch('var(--sun-3)', 'Janela fértil')}${swatch('var(--ink)', `Hoje, dia ${view.day}`, 'is-now')}</div>
      ${view.phase && view.distance >= 0 && h`<p class="lead">${view.phase.title}</p><p class="muted">${view.phase.text}</p>`}
      ${
        view.isGuess
          ? h`<p class="muted">Estimativa com 28 dias, até o aurora conhecer o seu ritmo.</p>`
          : view.kind === 'conceive' &&
            !fertileWindow &&
            view.distance >= 0 &&
            h`<p class="muted">Seus ciclos variam bastante, então a janela fértil não é estimada.</p>`
      }
      <div class="actions">${
        isOpen
          ? button('O período terminou', 'end', 'primary')
          : h`${button('Começou hoje', 'begin', isSoon ? 'primary' : 'light')}${otherDay()}`
      }</div>`;
  }

  const infoRow = (title, note, drawing = 'info-circle') => listRow({ lead: duo(drawing), title, note });

  const positiveTest = (goal) =>
    pendingPositiveTest(goal, app.account.cycleLog, app.today) &&
    block(
      'Teste positivo',
      h`<p class="muted">Quer acompanhar a gravidez no Ciclo?</p><div class="actions">${button('Acompanhar', 'pregnant', 'primary')}${button('Agora não', 'dismiss-test')}</div>`,
    );

  function pill(goal) {
    const pack = pillToday(goal, app.today);
    if (!pack) return '';
    const isTaken = app.account.cycleLog[app.today]?.medicationTaken === true;
    const [title, note] = pack.beforeStart
      ? [`A cartela começa em ${days(pack.startsIn)}`, '']
      : pack.inPause
        ? [`Pausa, dia ${pack.pauseDay} de ${pack.pause}`, `A próxima cartela começa em ${dateLabel(pack.nextPack)}`]
        : [`Comprimido ${pack.pill} de ${pack.active}`, goal.pill.time && `Todo dia às ${timeOf(goal.pill.time)}`];
    return block(
      'Pílula',
      list([
        listRow({
          lead: duo('capsule'),
          title: h`<button class="row-title" type="button" data-action="pill">${title}</button>`,
          note,
          trail:
            pack.pill &&
            h`<button class="btn btn-${isTaken ? 'light' : 'primary'} btn-sm" type="button" data-action="take-pill"
              aria-pressed="${String(isTaken)}">${isTaken && icon('check-lg')}Tomei</button>`,
        }),
      ]),
    );
  }

  function todayLog(kind) {
    const log = app.account.cycleLog[app.today] || {};
    const ids = kind === 'pregnant' || kind === 'perimenopause' ? TOPICS_WITHOUT_PERIOD : TODAY_TOPICS;
    const count = loggedCount(log);
    return block(
      'Como você está hoje?',
      h`<div>${ids.map((id) =>
        topicRow(
          TOPICS.find((topic) => topic.id === id),
          { log, day: app.today, open: openTopic, ...(id === 'bleeding' ? { only: 'flow', title: 'Fluxo' } : {}) },
        ),
      )}<div class="option"><button class="option-button" type="button" data-action="all-day">${duo('list-check')}<span>Tudo do dia</span><em>${
        count ? plural(count, 'registro', 'registros') : 'Testes, peso e notas'
      }</em>${icon('chevron-right')}</button></div></div>`,
    );
  }

  const tests = () =>
    block(
      'Testes de hoje',
      h`${TOPICS.find(({ id }) => id === 'tests').groups.map((group) =>
        optionGroup(app.account.cycleLog[app.today], app.today, group),
      )}<p class="form-text">Para planejar uma gravidez, converse com um profissional de saúde.</p>`,
    );

  function appointments(goal) {
    const next = upcomingAppointments(goal, app.today).filter(({ done }) => !done);
    const questions = goal.questions?.length || 0;
    return block(
      'Para a consulta',
      list([
        ...next.map(({ id, title, date, time }) =>
          listRow({
            lead: duo('clipboard2-pulse'),
            title,
            note: [capitalize(relativeDay(date, app.today)), time && timeOf(time)].filter(Boolean).join(', '),
            data: { action: 'appointment', value: id },
          }),
        ),
        listRow({ lead: duo('plus-lg'), title: 'Nova consulta', data: { action: 'appointment', value: '' } }),
        listRow({
          lead: duo('question-circle'),
          title: 'Perguntas para levar',
          note: questions ? plural(questions, 'anotada', 'anotadas') : 'Anote para não esquecer',
          data: { action: 'questions' },
        }),
        listRow({
          lead: duo('file-earmark-pdf'),
          title: 'Resumo em PDF',
          note: 'Períodos, sintomas e perguntas',
          data: { action: 'report' },
        }),
      ]),
    );
  }

  function past({ history, stats, day }) {
    if (!history.length) return '';
    const longest = Math.max(...history.map(({ length }) => length || day), 1);
    const row = ({ start, length, periodLength }) => {
      const total = Math.max(length || day, periodLength);
      const text = length ? days(length) : `dia ${day}`;
      return h`<button class="bar-row is-cycle ${!length && 'is-open'}" type="button" data-action="period" data-value="${start}"
        data-days="${periodLength}" aria-label="Ciclo de ${dateLabel(start)}, ${text}, período de ${days(periodLength)}"><small>${MESES[Number(start.slice(5, 7)) - 1]}</small>
        <i style="--share:${Math.max(6, Math.round((total / longest) * 100))}%;--period:${Math.round((periodLength / total) * 100)}%"></i><b>${text}</b></button>`;
    };
    return block(
      'Seus ciclos',
      h`${history.map(row)}<p class="form-text">O começo de cada barra é o período.${
        stats.min !== stats.max && ` Os ciclos vão de ${stats.min} a ${stats.max} dias.`
      }</p>${list([listRow({ lead: duo('plus-lg'), title: 'Período anterior', data: { action: 'period', value: '' } })])}`,
      stats.avg && `em média, ${stats.avg} dias`,
    );
  }

  const ahead = ({ forecasts }) =>
    forecasts.length > 0 &&
    block(
      'O que vem',
      list(
        forecasts.map(({ start, end, fertileStart, fertileEnd }) =>
          infoRow(
            `${shortDate(start)} a ${shortDate(end)}`,
            fertileStart && `Janela fértil de ${shortDate(fertileStart)} a ${shortDate(fertileEnd)}`,
            'calendar-heart',
          ),
        ),
      ),
    );

  const repeats = (view) =>
    view.repeats.length > 0 &&
    block(
      'O que se repete',
      list(
        view.repeats.map(({ category, title, when, count }) =>
          infoRow(title, capitalize(`${when}, ${count}`), TOPICS.find(({ id }) => id === category)?.icon),
        ),
      ),
    );

  function content() {
    const { account, today } = app;
    const goal = goalOf(account);
    const view = cycleOverview(account, today);
    const { kind } = goal;
    const isPregnant = kind === 'pregnant';
    const hero = isPregnant ? pregnancy(goal) : kind === 'perimenopause' ? hotFlashes(goal) : arc(view);
    return h`<div class="two-columns"><div><section class="cycle-hero">${hero}</section>${positiveTest(goal)}
      ${
        view.alerts.length > 0 &&
        block(
          view.alerts.length === 1 ? 'Um aviso' : 'Avisos',
          h`${list(view.alerts.map(({ title, text, doctor }) => infoRow(title, `${text} ${doctor}`.trim())))}<p class="form-text">${SOURCE}</p>`,
        )
      }${pill(goal)}${kind === 'conceive' && tests()}${todayLog(kind)}</div>
      <div>${appointments(goal)}${!isPregnant && h`${past(view)}${ahead(view)}${repeats(view)}`}${block(
        'Mais',
        list(
          [
            !usesPill(goal) &&
              ['track', 'perimenopause'].includes(kind) &&
              listRow({
                lead: duo('capsule'),
                title: 'Usar cartela da pílula',
                note: 'Mostra o comprimido do dia em Hoje',
                data: { action: 'pill' },
              }),
            listRow({ lead: duo('trash3'), title: 'Retirar a autorização ou apagar', data: { action: 'leave-cycle' } }),
          ].filter(Boolean),
        ),
      )}</div></div>`;
  }

  function top() {
    const isHidden = app.account.settings.prefs.cycleDiscreet === true;
    return h`<div class="cycle-head"><button class="btn btn-link" type="button" data-action="goal">${goalText(goalOf(app.account).kind).title}${icon('chevron-down')}</button>${iconButton(
      {
        title: isHidden ? 'Mostrar o Ciclo' : 'Esconder o Ciclo',
        icon: isHidden ? 'eye-slash' : 'eye',
        quiet: true,
        data: { action: 'hide-cycle' },
      },
    )}</div>`;
  }

  function body() {
    if (!app.cycle.isAllowed) return consent();
    if (!app.hasCycle)
      return emptyState({
        icon: 'droplet',
        title: 'O Ciclo está desligado',
        text: 'O que você anotou continua guardado.',
        actions: button('Ligar o Ciclo', 'turn-on', 'primary'),
      });
    if (isNewToCycle(app.account)) return welcome();
    if (app.account.settings.prefs.cycleDiscreet === true)
      return h`${top()}${emptyState({
        icon: 'eye-slash',
        title: 'Ciclo escondido',
        text: 'Toque no olho para mostrar. Em Hoje, a pílula aparece só como remédio.',
      })}`;
    return h`${top()}${content()}`;
  }

  function addFlash(time) {
    change(`Anotada às ${timeOf(time)}`, (account) =>
      applyCycleGoal(account, withHotFlash(goalOf(account), app.today, time), { flashDay: app.today }),
    );
  }

  return {
    draw: () => h`${careHeader('ciclo', app.account.settings)}${body()}`,
    onShow() {
      starting = '';
      openTopic = '';
    },
    actions: {
      async allow() {
        if (isBusy) return;
        isBusy = true;
        app.draw();
        try {
          app.change(({ settings: { areas } }) => {
            areas.cycle = true;
          });
          await app.save();
          await app.cycle.allow();
        } catch (error) {
          console.error('aurora: a autorização do Ciclo não foi gravada.', error);
          app.say('Não deu para guardar a autorização. Confira a internet e tente de novo.');
        }
        isBusy = false;
        app.draw();
      },
      'turn-on'() {
        app.change(({ settings: { areas } }) => {
          areas.cycle = true;
        });
        app.draw();
      },
      'start-goal'({ value }) {
        starting = value;
        app.draw();
      },
      'start-empty'() {
        const kind = starting;
        app.change((account) => setGoal(account, { kind }));
        app.draw();
      },
      goal: () => openGoalSheet(app),
      pregnant: () => openGoalSheet(app, 'pregnant'),
      'dismiss-test'() {
        app.change((account) => setGoal(account, { ...goalOf(account), positiveSeen: app.today }));
        app.draw();
      },
      'hide-cycle'() {
        app.change(({ settings: { prefs } }) => {
          prefs.cycleDiscreet = !prefs.cycleDiscreet;
        });
        app.draw();
      },
      begin: () => begin(app.today),
      end: () => change('Período terminou', (account) => endPeriod(account, app.today)),
      period: ({ value, days: length }) =>
        openPeriodSheet(app, value ? { start: value, days: Number(length) || 1 } : undefined),
      topic({ id }) {
        openTopic = openTopic === id ? '' : id;
        app.draw();
      },
      log({ day, key, value }) {
        app.change((account) => toggleOption(account, day, key, value));
        app.draw();
      },
      'all-day': () => openCycleDaySheet(app),
      flash() {
        const { now } = app.context();
        addFlash(`${pad(now.getHours())}:${pad(now.getMinutes())}`);
      },
      'remove-flash'({ value }) {
        app.change((account) => setGoal(account, withoutHotFlash(goalOf(account), app.today, value)));
        app.draw();
      },
      appointment: ({ value }) => openAppointmentSheet(app, value),
      questions: () => openQuestionsSheet(app),
      report: () => openCycleReport(app),
      pill: () => openPillSheet(app),
      'take-pill'() {
        app.change((account) => toggleOption(account, app.today, 'medicationTaken', 'yes'));
        app.draw();
      },
      'leave-cycle': () => askToLeaveCycle(app),
    },
    changes: {
      'first-date'({ value }) {
        if (!isDay(value)) return;
        const kind = starting;
        const isPregnant = kind === 'pregnant';
        const problem = isPregnant ? dueDateProblem(value, app.today) : startProblem(app.account, value, app.today);
        if (problem) return app.say(problem);
        app.change((account) => {
          setGoal(account, { kind, ...(isPregnant ? { dueDate: value } : {}) });
          if (!isPregnant) startPeriod(account, value, app.today);
        });
        app.draw();
      },
      'due-date'({ value }) {
        const problem = dueDateProblem(value, app.today);
        if (problem) return app.say(problem);
        app.change((account) => setGoal(account, { ...goalOf(account), dueDate: value }));
        app.draw();
      },
      'period-start': ({ value }) => isDay(value) && begin(value),
      'flash-time': ({ value }) => value && addFlash(value),
    },
  };
}
