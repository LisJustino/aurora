// Fechar o ano em três passos: como foi, o que vai para o próximo e o que mais.
import { capitalize, joinWords } from '../../features/day/labels.js';
import { isYearClosed } from '../../features/day/reviews.js';
import { dayState } from '../../features/planning/calendar.js';
import { goalsOf } from '../../features/planning/goals.js';
import {
  canCloseYear,
  carryChoice,
  carryOptions,
  closeYear,
  goalsToCarry,
  nextYear,
  yearRecap,
} from '../../features/planning/year.js';
import { yearSuns } from '../../ui/calendar.js';
import { iconButton } from '../../ui/controls.js';
import { goalRow } from '../../ui/goal.js';
import { duo } from '../../ui/icons.js';
import { list, listRow } from '../../ui/lists.js';
import { brl } from '../../utils/currency.js';
import { $, h } from '../../utils/dom.js';
import { hrefOf } from '../navigation.js';
import { addField, question, stepFromLocation, stepHref, stepNotice, stepScreen } from './steps.js';

const STEPS = 3;
const ID = 'virada';
const IDEAS = ['Ler 12 livros', 'Guardar dinheiro 12 meses', 'Fazer 3 viagens'];

/** @param {import('../app.js').App} app */
export function closeYearScreen(app) {
  /** @returns {{ choices: Record<string, any>, added: string[] }} */
  const empty = () => ({ choices: {}, added: [] });
  let answers = empty();

  /** Quem esqueceu de fechar em dezembro ainda fecha o ano que passou. */
  function yearToClose() {
    const current = app.today.slice(0, 4);
    const last = String(Number(current) - 1);
    return app.today < `${current}-12-01` && canCloseYear(app.account, last, app.today) ? last : current;
  }

  function recapStep(year) {
    const { months, done, perDay, best, saved } = yearRecap(app.account, year, app.today);
    return h`${yearSuns(months, dayState)}${list([
      listRow({
        lead: duo('clipboard-check'),
        title: `${done.toLocaleString('pt-BR')} ${done === 1 ? 'coisa resolvida' : 'coisas resolvidas'}`,
        note: perDay > 1 && `Umas ${perDay} por dia`,
      }),
      best.length > 0 &&
        listRow({
          lead: duo('sun'),
          title: capitalize(joinWords(best)),
          note: best.length > 1 ? 'Os meses com mais sol' : 'O mês com mais sol',
        }),
      saved && listRow({ lead: duo('piggy-bank'), title: `${brl(saved.cents)} guardados`, note: `Em ${saved.names}` }),
    ])}`;
  }

  function carryStep(year) {
    const goals = goalsToCarry(app.account, year, app.today);
    if (!goals.length) return h`<p class="lead">Nada ficou de ${year}. Pode seguir.</p>`;
    return goals.map((goal) =>
      question({
        id: goal.id,
        title: goal.title,
        note: goal.note.toLocaleLowerCase('pt-BR'),
        options: carryOptions(goal),
        selected: answers.choices[goal.id] || carryChoice(goal),
      }),
    );
  }

  /** O próximo ano como ele vai ficar se fechar agora. */
  function previewOf(year) {
    const draft = { ...app.account, settings: structuredClone(app.account.settings) };
    closeYear(draft, year, answers, app.today);
    return goalsOf(draft, nextYear(year), app.today);
  }

  function moreStep(year) {
    const goals = previewOf(year);
    const firstAdded = goals.length - answers.added.length;
    const ideas = IDEAS.filter(
      (idea) => !goals.some(({ title, unit }) => title === idea || (unit && idea.endsWith(` ${unit}`))),
    );
    return h`${addField({ label: `O que você quer para ${nextYear(year)}`, placeholder: 'Ex.: fazer 3 viagens' })}
      <div class="actions step-ideas">${ideas.map(
        (idea) =>
          h`<button class="btn btn-light btn-sm" type="button" data-action="add-idea" data-value="${idea}">${idea}</button>`,
      )}</div>${goals.map((goal, index) =>
        goalRow({
          ...goal,
          action:
            index >= firstAdded &&
            iconButton({
              title: `Tirar ${goal.title}`,
              icon: 'x-lg',
              data: { action: 'remove-added', index: index - firstAdded },
            }),
        }),
      )}`;
  }

  const steps = [
    { title: (year) => h`Como foi<br>${year}?`, content: recapStep, button: () => 'Continuar' },
    { title: (year) => h`O que vai<br>para ${nextYear(year)}?`, content: carryStep, button: () => 'Continuar' },
    {
      title: (year) => h`O que mais<br>para ${nextYear(year)}?`,
      content: moreStep,
      button: (year) => `Abrir ${nextYear(year)}`,
    },
  ];

  function add(text) {
    if (!text.trim()) return;
    answers.added.push(text);
    app.draw();
  }

  function addOne() {
    const field = $('#step-text');
    add(field.value);
    field.value = '';
    field.focus();
  }

  function finish() {
    const year = yearToClose();
    const undo = app.change((draft) => closeYear(draft, year, answers, app.today));
    answers = empty();
    app.openScreen('ano', nextYear(year));
    app.say(`${year} fechado`, undo);
  }

  return {
    isWhole: true,
    onOpen() {
      if (stepFromLocation(STEPS) === 1) answers = empty();
    },
    draw() {
      const year = yearToClose();
      const back = hrefOf('ano');
      if (!canCloseYear(app.account, year, app.today)) {
        const isClosed = isYearClosed(app.account, year);
        return stepNotice({
          icon: 'flag',
          title: isClosed ? `${year} já está fechado` : `Ainda não dá para fechar ${year}`,
          text: isClosed ? `O que você quer para ${nextYear(year)} está no Ano.` : 'Isto aparece sozinho em dezembro.',
          href: back,
          button: 'Abrir o Ano',
          back,
        });
      }
      const step = stepFromLocation(STEPS);
      const { title, content, button } = steps[step - 1];
      return stepScreen({
        label: `Fechar ${year}`,
        title: title(year),
        step,
        total: STEPS,
        back: step > 1 ? stepHref(ID, step - 1) : back,
        content: content(year),
        button: button(year),
      });
    },
    actions: {
      answer({ id, value }) {
        answers.choices = { ...answers.choices, [id]: value };
        app.draw();
      },
      'add-one': addOne,
      'add-idea': ({ value }) => add(value),
      'remove-added'({ index }) {
        answers.added.splice(Number(index), 1);
        app.draw();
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
