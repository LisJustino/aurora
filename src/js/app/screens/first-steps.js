// O primeiro acesso em quatro passos: nome, sobre você, o que entra no dia e a primeira tarefa.
import { GENDERS, readWeight, setAbout, WEIGHT_LIMITS } from '../../features/account/about.js';
import { AREAS, setArea } from '../../features/account/areas.js';
import { addDayEntry, readDayEntry } from '../../features/day/write.js';
import { noteOf, whenLabel } from '../../features/day/labels.js';
import { chip, choice } from '../../ui/controls.js';
import { field, textInput } from '../../ui/fields.js';
import { itemIcon } from '../../ui/icons.js';
import { list, listRow } from '../../ui/lists.js';
import { $, h } from '../../utils/dom.js';
import { offerInvite } from '../invite.js';
import { addField, stepFromLocation, stepHref, stepScreen } from './steps.js';

const ID = 'comeco';
const STEPS = 4;
const NAME_LENGTH = 50;
const BLEEDS = [
  { value: 'yes', title: 'Sim' },
  { value: 'no', title: 'Não' },
  { value: '', title: 'Prefiro não dizer' },
];
const IDEAS = ['Beber água de manhã', 'Ligar para a família às 19h'];
const BILL_IDEA = 'Pagar a internet R$ 119,90';

/** @param {import('../app.js').App} app */
export function firstStepsScreen(app) {
  const answers = { sex: '', bleeds: '', weight: '', allowed: false };
  /** @type {Set<string> | null} */
  let areas = null;
  let problem = '';

  const chosenAreas = () => {
    areas ||= new Set(AREAS.filter(({ id }) => id !== 'cycle' || answers.bleeds === 'yes').map(({ id }) => id));
    return areas;
  };

  const chips = (label, name, options) =>
    h`<fieldset class="step-question"><legend class="form-label">${label}</legend><div class="chips">${options.map(
      ({ value, title }) => chip({ title, selected: answers[name] === value, data: { action: 'answer', name, value } }),
    )}</div></fieldset>`;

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

  const aboutStep = () =>
    h`<p class="lead">Responda só o que quiser. Dá para mudar no Perfil.</p>${chips('Gênero', 'sex', GENDERS)}
      ${chips('Você menstrua?', 'bleeds', BLEEDS)}<p class="form-text">Decide se o Ciclo aparece. A resposta não fica guardada.</p>
      <div class="step-question">${field(
        'first-weight',
        'Peso, em quilos',
        textInput('first-weight', {
          name: 'weight',
          value: answers.weight,
          inputmode: 'decimal',
          maxlength: 5,
          autocomplete: 'off',
        }),
        h`<p class="form-text">Serve só para sugerir a sua meta de água.</p>`,
      )}</div>${choice({
        type: 'checkbox',
        name: 'allowed',
        value: '1',
        title: 'Autorizo guardar estes dados na minha conta',
        note: 'Só aparecem para você',
        checked: answers.allowed,
      })}`;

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

  function add(text) {
    const entry = readDayEntry(text, { today: app.today, finances: app.account.settings.areas.finances === true });
    if (!entry) return;
    app.change((draft) => {
      addDayEntry(draft, entry, app.context().now);
    });
    app.draw();
  }

  function addOne() {
    const input = $('#step-text');
    add(input.value);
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

  function saveAbout() {
    const weightKg = readWeight(answers.weight);
    if (weightKg === undefined)
      return complain(`Confira o peso. De ${WEIGHT_LIMITS.min} a ${WEIGHT_LIMITS.max} quilos.`, '#first-weight');
    if ((answers.sex || weightKg) && !answers.allowed)
      return complain('Falta autorizar. Se não quiser, toque em Pular.', '[name=allowed]');
    if (answers.sex || weightKg) app.change((draft) => setAbout(draft, { sex: answers.sex, weightKg }));
    go(3);
  }

  function saveAreas() {
    const chosen = chosenAreas();
    app.change((draft) => {
      for (const { id } of AREAS) setArea(draft, id, chosen.has(id));
    });
    go(4);
  }

  function finish() {
    app.change(({ settings }) => {
      settings.onboardingComplete = true;
      settings.introSeen = true;
    });
    app.openScreen('hoje');
    offerInvite(app);
  }

  const steps = [
    { title: h`Como te<br>chamamos?`, content: nameStep, next: saveName },
    {
      title: h`Um pouco<br>sobre você`,
      content: aboutStep,
      next: saveAbout,
      skip() {
        Object.assign(answers, { sex: '', weight: '', allowed: false });
        go(3);
      },
    },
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
      const { title, content, skip } = current();
      return stepScreen({
        label: 'Começo',
        title,
        step,
        total: STEPS,
        back: step > 1 ? stepHref(ID, step - 1) : '',
        content: h`${content()}<p class="field-error" role="alert">${problem}</p>`,
        button: step === STEPS ? 'Ver o meu dia' : 'Continuar',
        skip: skip && h`<button class="btn btn-link btn-block" type="button" data-action="skip">Pular</button>`,
      });
    },
    inputs: {
      weight({ value }) {
        answers.weight = value;
      },
    },
    changes: {
      allowed({ checked }) {
        answers.allowed = checked;
      },
      area({ value, checked }) {
        if (checked) chosenAreas().add(value);
        else chosenAreas().delete(value);
      },
    },
    actions: {
      answer({ name, value }) {
        answers[name] = value;
        // A resposta muda a sugestão do Ciclo no passo seguinte.
        if (name === 'bleeds') areas = null;
        app.draw();
      },
      skip: () => current().skip?.(),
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
