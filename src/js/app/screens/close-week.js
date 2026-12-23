// Fechar a semana em três passos. As escolhas ficam só na memória até o fim: sair no meio não muda nada.
import { capitalize, plural, relativeDay, weekdayName } from '../../features/day/labels.js';
import { weekToClose } from '../../features/day/reviews.js';
import { readDayEntry } from '../../features/day/write.js';
import {
  closeWeek,
  leftoverChoice,
  leftoverOptions,
  leftovers,
  placeLeftovers,
  weekChoices,
  weekRecap,
} from '../../features/planning/close-week.js';
import { choice } from '../../ui/controls.js';
import { duo } from '../../ui/icons.js';
import { list, listRow } from '../../ui/lists.js';
import { sun } from '../../ui/sun.js';
import { brl } from '../../utils/currency.js';
import { addDays, shortDate } from '../../utils/dates.js';
import { $, h } from '../../utils/dom.js';
import { newId } from '../../utils/ids.js';
import { hrefOf } from '../navigation.js';
import { addField, question, stepFromLocation, stepHref, stepNotice, stepScreen } from './steps.js';

const STEPS = 3;
const MOST = 3;
const ID = 'semana';

function weekLabel({ first, last }) {
  const isSameMonth = first.slice(0, 7) === last.slice(0, 7);
  return `Semana de ${isSameMonth ? Number(first.slice(8)) : shortDate(first)} a ${isSameMonth ? Number(last.slice(8)) : shortDate(last)}`;
}

/** @param {import('../app.js').App} app */
export function closeWeekScreen(app) {
  const empty = () => ({ choices: {}, top: [], added: [] });
  let answers = empty();

  function recapStep() {
    const { first } = weekToClose(app.today);
    const { days, done, total, wholeDays, habits, spent } = weekRecap(app.account, app.context());
    const [best, other] = habits.map((habit) => `${habit.name}, ${habit.done} de ${habit.total}`);
    return h`<ol class="week-suns">${days.map((share, index) => {
      const name = weekdayName(addDays(first, index));
      return h`<li>${sun(4, Math.round((share || 0) * 4))}<small><span aria-hidden="true">${name[0].toUpperCase()}</span>
        <span class="visually-hidden">${name}, ${Math.round((share || 0) * 100)}% resolvido</span></small></li>`;
    })}</ol>${list([
      listRow({
        lead: duo('clipboard-check'),
        title: `${done} de ${plural(total, 'coisa resolvida', 'coisas resolvidas')}`,
        note: wholeDays,
      }),
      best && listRow({ lead: duo('heart'), title: best, note: other }),
      spent && listRow({ lead: duo('pie-chart'), title: `Saíram ${brl(spent.cents)}`, note: spent.note }),
    ])}`;
  }

  /** Mostra o dia em que cada coisa vai cair, para "esta semana" não ser uma surpresa. */
  function placeNote(place) {
    if (place === 'drop') return 'vai para a lixeira';
    return !place || place === 'skip' ? '' : relativeDay(place, app.today);
  }

  function leftoversStep() {
    const tasks = leftovers(app.account, app.today);
    if (!tasks.length) return h`<p class="lead">Não sobrou nada. Pode seguir.</p>`;
    const places = placeLeftovers(app.account, app.context(), answers.choices);
    return tasks.map((task) =>
      question({
        id: task.id,
        title: task.title,
        note: placeNote(places[task.id]),
        options: leftoverOptions(task),
        selected: leftoverChoice(task, answers.choices),
      }),
    );
  }

  function importantStep() {
    const options = [
      ...weekChoices(app.account, app.context(), answers.choices),
      ...answers.added.map(({ id, title, day }) => ({ id, title, day })),
    ];
    return h`<p class="lead">Escolha até três. Elas aparecem primeiro na semana.</p>${options.map(
      ({ id, title, day }) =>
        choice({
          type: 'checkbox',
          name: 'top',
          value: id,
          title,
          note: day && capitalize(relativeDay(day, app.today)),
          checked: answers.top.includes(id),
          slim: true,
        }),
    )}${addField({ label: 'Outra coisa importante', placeholder: 'Outra coisa' })}`;
  }

  const steps = [
    { title: h`Como foi<br>a semana?`, content: recapStep, button: 'Continuar' },
    { title: h`O que sobrou<br>fica para quando?`, content: leftoversStep, button: 'Continuar' },
    { title: h`O que mais<br>importa agora?`, content: importantStep, button: 'Fechar a semana' },
  ];

  function addOne() {
    const field = $('#step-text');
    const { next } = weekToClose(app.today);
    const day = next > app.today ? next : app.today;
    const entry = readDayEntry(field.value, { today: app.today, day, finances: false });
    if (!entry) return field.focus();
    const id = newId();
    answers.added.push({ ...entry, id });
    if (answers.top.length < MOST) answers.top.push(id);
    field.value = '';
    app.draw();
    field.focus();
  }

  function finish() {
    const undo = app.change((draft) => closeWeek(draft, answers, app.context()));
    answers = empty();
    app.openPath(hrefOf('hoje'));
    app.say('Semana fechada', undo);
  }

  return {
    isWhole: true,
    onOpen() {
      if (stepFromLocation(STEPS) === 1) answers = empty();
    },
    draw() {
      if (!weekRecap(app.account, app.context()).total)
        return stepNotice({
          icon: 'sun',
          title: 'Ainda não dá para fechar',
          text: 'Use o aurora por uns dias. No domingo, isto aparece sozinho no seu dia.',
          href: hrefOf('hoje'),
          button: 'Voltar para hoje',
          back: hrefOf('hoje'),
        });
      const step = stepFromLocation(STEPS);
      const { title, content, button } = steps[step - 1];
      return stepScreen({
        label: weekLabel(weekToClose(app.today)),
        title,
        step,
        total: STEPS,
        back: step > 1 ? stepHref(ID, step - 1) : hrefOf('hoje'),
        content: content(),
        button,
      });
    },
    actions: {
      answer({ id, value }) {
        answers.choices = { ...answers.choices, [id]: value };
        app.draw();
      },
      'add-one': addOne,
    },
    changes: {
      top(input) {
        const others = answers.top.filter((id) => id !== input.value);
        if (input.checked && others.length === MOST) {
          input.checked = false;
          return app.say('São até três. Tire uma para trocar.');
        }
        answers.top = input.checked ? [...others, input.value] : others;
      },
    },
    submit() {
      if ($('#step-text')?.value.trim()) return addOne();
      const step = stepFromLocation(STEPS);
      if (step === STEPS) finish();
      else app.openPath(stepHref(ID, step + 1));
    },
  };
}
