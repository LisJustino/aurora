// A folha de uma coisa do dia. O que muda nela já vale, então fechar não pergunta nada.
import { capitalize, dayAndTime, doneLabel, noteOf, relativeDay } from '../../features/day/labels.js';
import { isAvoid } from '../../features/habits/days.js';
import { dayOptions } from '../../features/planning/edit-task.js';
import { option, optionLink } from '../../ui/controls.js';
import { isDay, isoDay } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { hrefOf } from '../navigation.js';
import { doButton, laterButton } from '../path.js';
import { sheetHead } from '../sheet.js';
import { daySelect, OTHER_DAY } from './form.js';
import { habitEditor } from './habit-editor.js';
import { moneyEditor } from './money-editor.js';
import { taskEditor } from './task-editor.js';

/**
 * O que a folha sabe mudar num tipo de coisa.
 * @typedef {(name: string, options: { title: string, icon: string, value?: string, content: () => any }) => any} Row
 * @typedef {(mutate: (account: any, record: any) => void) => () => void} Edit
 *
 * @typedef {object} Editor
 * @property {number} nameLength
 * @property {boolean} canLoseDate
 * @property {boolean} [hasNoDate] é de todo dia: não tem a linha Dia
 * @property {(app: any, record: any) => any} [lead] o que vem antes das linhas
 * @property {(account: any, id: string) => any} find
 * @property {(record: any, name: string) => void} rename
 * @property {(account: any, record: any, day: string, context: { today: string }) => void} setDay
 * @property {(account: any, record: any, context: { now: Date }) => void} remove
 * @property {(item: any, record: any) => string | false | undefined} [note]
 * @property {(app: any, item: any, record: any, row: Row) => any[]} rows depois do Dia
 * @property {(app: any, tools: { id: string, edit: Edit, choose: Edit, close: () => Promise<void> }) => Record<string, (data: any) => void>} actions
 * @property {(app: any, tools: { edit: Edit, choose: Edit }) => Record<string, (input: HTMLInputElement) => void>} changes
 * @property {Record<string, (input: HTMLInputElement) => void>} [inputs]
 */

/** @type {Record<string, Editor>} */
const EDITORS = { task: taskEditor, bill: moneyEditor, income: moneyEditor, habit: habitEditor };

// O que é mudado em outro lugar.
const ELSEWHERE = {
  event: () => h`<p class="muted">Vem da Agenda Google. Para mudar, edite lá.</p>`,
  pill: () => optionLink({ title: 'Abrir no Ciclo', icon: 'droplet', href: hrefOf('ciclo') }),
  invoice: () => optionLink({ title: 'Ver a fatura', icon: 'credit-card', href: `${hrefOf('fatura')}` }),
};

function statusOf(item, record, today) {
  if (item.late) return `${item.kind === 'income' ? 'Esperada' : 'Atrasada'} desde ${relativeDay(item.day, today)}`;
  if (item.kind === 'habit') return item.amount ? `${noteOf(item)} hoje` : noteOf(item) || 'Hábito';
  if (item.kind === 'task' && item.done) return record.doneAt ? doneLabel(isoDay(record.doneAt), today) : 'Feito';
  return dayAndTime(item, today);
}

/**
 * @param {import('../app.js').App} app
 * @param {string} key
 */
export function openItemSheet(app, key) {
  const [kind] = key.split(':', 1);
  const id = key.slice(kind.length + 1);
  const editor = EDITORS[kind];
  let openRow = '';
  let isOtherDay = false;

  /** @type {Row} */
  const row = (name, { title, icon, value, content }) =>
    option({
      title,
      icon,
      value,
      open: openRow === name,
      content: openRow === name ? content() : '',
      data: { action: 'row', row: name },
    });

  function dayRow(item) {
    const days = dayOptions(app.today).filter(({ day }) => day || editor.canLoseDate);
    return row('day', {
      title: 'Dia',
      icon: 'calendar3',
      value: item.day ? capitalize(relativeDay(item.day, app.today)) : 'Sem data',
      content: () =>
        daySelect({
          label: 'Dia',
          hideLabel: true,
          days,
          date: item.day || '',
          isOther: isOtherDay,
          action: 'day',
          fallback: app.today,
        }),
    });
  }

  function buttons(item) {
    if (item.ended) return '';
    if (item.done)
      return h`<button class="btn btn-light" type="button" data-action="toggle" data-key="${key}">Voltar para pendente</button>`;
    const isListed = app.items.some((other) => other.key === key);
    // Hábito, compromisso e fatura só se resolvem no dia deles.
    if (item.kind === 'habit' && (isAvoid(editor.find(app.account, id)) || !isListed)) return '';
    return (editor || isListed) && h`${doButton(item)}${isListed && laterButton(item)}`;
  }

  function draw() {
    const item = app.itemOf(key);
    if (!item) return '';
    const record = editor?.find(app.account, id);
    const note = editor?.note?.(item, record);
    const actions = buttons(item);
    return h`${sheetHead(statusOf(item, record, app.today), item.late ? 'bad' : 'muted')}${
      editor
        ? h`<textarea class="title-field" id="sheet-title" name="title" rows="1" maxlength="${editor.nameLength}"
            enterkeyhint="done" aria-label="Nome">${item.title}</textarea>`
        : h`<h2 id="sheet-title">${item.title}</h2>`
    }${actions && h`<div class="actions">${actions}</div>`}${note && h`<p class="form-text">${note}</p>`}${editor?.lead?.(app, record)}<div>${
      editor
        ? h`${!editor.hasNoDate && dayRow(item)}${editor.rows(app, item, record, row)}${
            record &&
            record.type !== 'tr' &&
            option({ title: 'Parcelas e repetição', icon: 'arrow-repeat', data: { action: 'full' } })
          }${option({
            title: 'Apagar',
            icon: 'trash3',
            danger: true,
            data: { action: 'remove' },
          })}`
        : ELSEWHERE[kind]()
    }</div>`;
  }

  /** @type {Edit} */
  function edit(mutate) {
    const undo = app.change((account) => {
      const record = editor.find(account, id);
      if (record) mutate(account, record);
    });
    app.drawSmoothly();
    return undo;
  }

  /** Escolhida a opção, a linha fecha e mostra o valor novo. @type {Edit} */
  function choose(mutate) {
    const last = openRow;
    openRow = '';
    const undo = edit(mutate);
    sheet.focus(`[data-row="${last}"]`);
    return undo;
  }

  /** O que resolve ou adia acontece na tela, com a folha já fechada. */
  const outside = (action) => async (data) => {
    await sheet.close();
    app.act(action, data);
  };
  const moveTo = (day) => (account, record) => editor.setDay(account, record, day, app.context());

  const sheet = app.openSheet({
    draw,
    actions: {
      ...editor?.actions(app, { id, edit, choose, close: () => sheet.close() }),
      row({ row: name }) {
        isOtherDay = false;
        openRow = openRow === name ? '' : name;
        sheet.redraw();
      },
      day({ day }) {
        isOtherDay = day === OTHER_DAY;
        if (isOtherDay) sheet.redraw();
        else choose(moveTo(day));
      },
      toggle: outside('toggle'),
      later: outside('later'),
      // Parcelas e repetição só se mudam na folha completa do lançamento.
      async full() {
        await sheet.close();
        app.money.launch({ id });
      },
      add(data) {
        app.act('add', data);
        if (app.itemOf(key)?.done) sheet.close();
      },
      step(data) {
        const isDoneAfter = (step) => (step.id === data.step ? !step.done : step.done);
        if (app.itemOf(key).steps.every(isDoneAfter)) outside('step')(data);
        else app.act('step', data);
      },
      async remove() {
        await sheet.close();
        const undo = edit((account, record) => editor.remove(account, record, app.context()));
        app.say('Foi para a lixeira', undo);
      },
    },
    inputs: editor?.inputs,
    changes: {
      ...editor?.changes(app, { edit, choose }),
      title: ({ value }) => edit((_account, record) => editor.rename(record, value)),
      day({ value }) {
        if (isDay(value) || (!value && editor.canLoseDate)) edit(moveTo(value));
      },
    },
  });
}
