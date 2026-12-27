// O primeiro acesso em três passos: nome, o que entra no dia e a primeira tarefa.
import { AREAS, setArea } from '../../features/account/areas.js';
import { markNewsSeen } from '../../features/latest-news.js';
import { addDayEntry, needsAccount, readDayEntry } from '../../features/day/write.js';
import { noteOf, whenLabel } from '../../features/day/labels.js';
import { choice } from '../../ui/controls.js';
import { field, textInput } from '../../ui/fields.js';
import { itemIcon } from '../../ui/icons.js';
import { list, listRow } from '../../ui/lists.js';
import { $, h } from '../../utils/dom.js';
import { offerInvite } from '../invite.js';
import { addField, stepFromLocation, stepHref, stepScreen } from './steps.js';

const ID = 'comeco';
const STEPS = 3;
const NAME_LENGTH = 50;
const IDEAS = ['Beber água de manhã', 'Ligar para a família às 19h'];
const BILL_IDEA = 'Pagar a internet R$ 119,90';

/** @param {import('../app.js').App} app */
export function firstStepsScreen(app) {
  /** @type {Set<string> | null} */
  let areas = null;
  let problem = '';

  /** O Ciclo é o único que começa desligado. */
  const chosenAreas = () => {
    areas ||= new Set(AREAS.filter(({ id }) => id !== 'cycle').map(({ id }) => id));
    return areas;
  };

  function nameStep() {
    const { preferredName, name } = app.account.settings.profile;
    return field(
      'first-name',
      'Nome ou apelido',
      textInput('first-name', {
        name: 'name',
        value: preferredName || name || '',
        maxlength: NAME_LENGTH,
        autocomplete: 'given-name',
      }),
    );
  }

  const areasStep = () =>
    h`<p class="lead">Tarefas e agenda já vêm. O resto você liga e desliga quando quiser.</p>${AREAS.map(
      ({ id, title, note, icon }) =>
        choice({ type: 'checkbox', name: 'area', value: id, title, note, icon, checked: chosenAreas().has(id) }),
    )}`;

  function tasksStep() {
    const items = app.items.filter(({ kind }) => kind !== 'event');
    const hasIdea = (idea) => items.some(({ title }) => idea.startsWith(title));
    const ideas = [...IDEAS, ...(app.account.settings.areas.finances ? [BILL_IDEA] : [])].filter(
      (idea) => !hasIdea(idea),
    );
    return h`<p class="lead">Escreva do seu jeito, com hora se tiver.</p>
      ${addField({ label: 'O que falta fazer hoje', placeholder: 'Ex.: dentista às 17h' })}
      <div class="actions step-ideas">${ideas.map(
        (idea) =>
          h`<button class="btn btn-light btn-sm" type="button" data-action="add-idea" data-value="${idea}">${idea}</button>`,
      )}</div>${
        items.length > 0 &&
        list(
          items.map((item) =>
            listRow({
              title: item.title,
              note: [whenLabel(item, app.today), noteOf(item)].filter(Boolean).join(', '),
              lead: itemIcon(item),
            }),
          ),
        )
      }`;
  }

  /** Falso quando o que foi escrito ainda espera a primeira conta. */
  function add(text) {
    const entry = readDayEntry(text, { today: app.today, finances: app.account.settings.areas.finances === true });
    if (!entry) return true;
    if (needsAccount(app.account, entry)) {
      app.money.account({
        entry,
        onSaved() {
          if ($('#step-text')?.value === text) $('#step-text').value = '';
        },
      });
      return false;
    }
    app.change((draft) => {
      addDayEntry(draft, entry, app.context().now);
    });
    app.draw();
    return true;
  }

  function addOne() {
    const input = $('#step-text');
    if (!add(input.value)) return;
    input.value = '';
    input.focus();
  }

  const go = (step) => app.openPath(stepHref(ID, step));

  /** @param {string} message @param {string} selector */
  function complain(message, selector) {
    problem = message;
    app.draw();
    $(selector)?.focus();
  }

  function saveName() {
    const name = $('#first-name').value.replace(/\s+/g, ' ').trim();
    if (!name) return complain('Falta o seu nome ou apelido.', '#first-name');
    app.change(({ settings: { profile } }) => {
      Object.assign(profile, { name: profile.name || name, preferredName: name });
    });
    go(2);
  }

  function saveAreas() {
    const chosen = chosenAreas();
    app.change((draft) => {
      for (const { id } of AREAS) setArea(draft, id, chosen.has(id));
    });
    go(3);
  }

  function finish() {
    app.change(({ settings }) => {
      settings.onboardingComplete = true;
      settings.introSeen = true;
      // O que mudou antes de a pessoa chegar não é novidade para ela.
      markNewsSeen({ settings }, new Date());
    });
    app.openScreen('hoje');
    offerInvite(app);
  }

  const steps = [
    { title: h`Como te<br>chamamos?`, content: nameStep, next: saveName },
    { title: h`O que entra<br>no seu dia?`, content: areasStep, next: saveAreas },
    { title: h`O que falta<br>fazer hoje?`, content: tasksStep, next: finish },
  ];
  const current = () => steps[stepFromLocation(STEPS) - 1];

  return {
    isWhole: true,
    onOpen() {
      problem = '';
    },
    draw() {
      const step = stepFromLocation(STEPS);
      const { title, content } = current();
      return stepScreen({
        label: 'Começo',
        title,
        step,
        total: STEPS,
        back: step > 1 ? stepHref(ID, step - 1) : '',
        content: h`${content()}<p class="field-error" role="alert">${problem}</p>`,
        button: step === STEPS ? 'Ver o meu dia' : 'Continuar',
      });
    },
    changes: {
      area({ value, checked }) {
        if (checked) chosenAreas().add(value);
        else chosenAreas().delete(value);
      },
    },
    actions: {
      'add-one': addOne,
      'add-idea': ({ value }) => add(value),
    },
    submit() {
      if ($('#step-text')?.value.trim()) return addOne();
      problem = '';
      current().next();
    },
  };
}
