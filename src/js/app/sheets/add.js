// O "+": primeiro a pessoa escolhe o que quer adicionar, depois preenche só o que aquilo pede.
import { lineIcon } from '../../ui/line-icons.js';
import { h, raw } from '../../utils/dom.js';
import { captureSlot } from '../capture.js';
import { menuGroups } from '../navigation.js';
import { sheetHead, withBack } from '../sheet.js';
import { openCycleDaySheet } from './cycle-day.js';
import { openDiarySheet } from './diary.js';
import { openEntrySheet } from './entry.js';
import { openMoneyGoalSheet } from './goal-money.js';
import { openNewHabitSheet, openNewTaskSheet } from './new-item.js';
import { openNewListSheet } from './new-list.js';

// Cada coisa na cor que ela já tem nas telas.
const HUES = {
  Tarefa: 'orange',
  Compromisso: 'blue',
  Lista: 'yellow',
  Gasto: 'purple',
  Entrada: 'green',
  Transferência: 'blue',
  Objetivo: 'orange',
  Hábito: 'teal',
  Diário: 'yellow',
  Ciclo: 'red',
};

/**
 * @param {import('../app.js').App} app
 * @param {{ accountId?: string }} [dock] numa tela de dinheiro, a conta dela, para o lançamento já começar nela
 * @param {{ hasField?: boolean, onClose?: () => void }} [options] `hasField` guarda o lugar do campo de escrever
 */
export function openAddSheet(app, dock, { hasField = false, onClose } = {}) {
  const { settings } = app.account;
  const on = new Set(menuGroups(settings, { isMei: false }).flatMap(([, screens]) => screens.map(({ id }) => id)));
  const money = (type) => () => openEntrySheet(app, { type, ...dock });
  // Sem a autorização, nada do Ciclo é anotado: a tela dele pergunta antes.
  const cycle = () => (app.hasCycle ? openCycleDaySheet(app) : app.openScreen('ciclo'));
  const groups = [
    [
      'No dia',
      [
        ['Tarefa', 'circle-check', () => openNewTaskSheet(app)],
        ['Compromisso', 'calendar', () => openNewTaskSheet(app, true)],
        ['Lista', 'list', () => openNewListSheet(app)],
      ],
    ],
    [
      'No dinheiro',
      on.has('mes') && [
        ['Gasto', 'arrow-up-right', money('out')],
        ['Entrada', 'arrow-down-left', money('in')],
        ['Transferência', 'arrow-left-right', money('tr')],
        ['Objetivo', 'target', () => openMoneyGoalSheet(app)],
      ],
    ],
    [
      'Em você',
      [
        on.has('habitos') && ['Hábito', 'repeat', () => openNewHabitSheet(app)],
        on.has('diario') && ['Diário', 'book-open', () => openDiarySheet(app, app.today)],
        on.has('ciclo') && ['Ciclo', 'droplet', cycle],
      ].filter(Boolean),
    ],
  ].filter(([, items]) => items && items.length);
  // Em Finanças, o dinheiro vem primeiro.
  if (dock) groups.sort(([one], [other]) => Number(other === 'No dinheiro') - Number(one === 'No dinheiro'));
  const open = new Map(groups.flatMap(([, items]) => items.map(([title, , run]) => [title, run])));

  const sheet = app.openSheet({
    draw: () =>
      h`${sheetHead('Adicionar', 'muted')}<h2 id="sheet-title">O que você quer adicionar?</h2>${hasField && raw(captureSlot)}${groups.map(
        ([group, items]) =>
          h`<h3 class="sheet-label">${group}</h3><div class="add-grid">${items.map(
            ([title, icon]) =>
              h`<button type="button" style="--hue:var(--c-${HUES[title]})" data-action="pick" data-name="${title}">${lineIcon(icon)}<span>${title}</span></button>`,
          )}</div>`,
      )}`,
    actions: {
      async pick({ name }) {
        await sheet.close();
        withBack(() => app.act('open-add', {}), open.get(name));
      },
    },
    onClose,
  });
  return sheet;
}
