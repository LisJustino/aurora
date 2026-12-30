// A folha de uma coisa que se quer no ano.
import {
  GOAL_LIMITS,
  goalCount,
  goalLinks,
  goalsOf,
  HABIT_SHARES,
  linkGoal,
  linkOf,
  MONTH_NAMES,
  recordsOf,
  removeGoal,
  renameGoal,
  setGoalIcon,
  setGoalMonth,
  setGoalShare,
  stepGoal,
} from '../../features/planning/goals.js';
import { GOAL_ICONS, goalIcon } from '../../features/planning/goal-icons.js';
import { iconButton, iconPicker, option, selectRow } from '../../ui/controls.js';
import { goalSun } from '../../ui/goal.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';
import { celebrateGoal } from './milestone.js';

const stepper = (
  goal,
) => h`<div class="stepper">${iconButton({ title: 'Menos um', icon: 'dash-lg', data: { action: 'less' } })}
  <b aria-live="polite">${goalCount(goal)}</b>${iconButton({ title: 'Mais um', icon: 'plus-lg', data: { action: 'more' } })}</div>`;

const doneButton = ({ done }) =>
  h`<div class="actions">${
    done
      ? h`<button class="btn btn-light" type="button" data-action="less">Voltar para pendente</button>`
      : h`<button class="btn btn-primary" type="button" data-action="more">Cumprido</button>`
  }</div>`;

/** O que a meta acompanha. Sem hábito nem objetivo na conta, não há o que escolher. */
function linkRow(account, record) {
  const links = goalLinks(account);
  const selected = linkOf(record);
  if (!links.length && !selected) return '';
  const isGone = selected && !links.some(([value]) => value === selected);
  return h`${selectRow({
    label: 'Como a meta anda',
    selected,
    options: [['', 'Eu marco'], ...links, ...(isGone ? [[selected, 'O de antes']] : [])],
    pick: 'link',
  })}${
    record.track?.kind === 'habit' &&
    selectRow({ label: 'Quanto do hábito', selected: record.track.targetPct, options: HABIT_SHARES, pick: 'share' })
  }`;
}

/** @param {import('../app.js').App} app @param {string} year @param {string} id */
export function openGoalSheet(app, year, id) {
  function edit(mutate) {
    const undo = app.change(mutate);
    app.draw();
    return undo;
  }
  const goalNow = () => goalsOf(app.account, year, app.today).find((goal) => goal.id === id);
  const step = (delta) => edit((draft) => stepGoal(draft, year, id, delta));

  const sheet = app.openSheet({
    draw() {
      const goal = goalNow();
      if (!goal) return '';
      const record = recordsOf(app.account, year).find((other) => other.id === id);
      const { action, track } = record;
      const isAhead = year > app.today.slice(0, 4);
      return h`${sheetHead(isAhead ? `Para ${year}` : `Promessa de ${year}`, 'muted')}
        <textarea class="title-field" id="sheet-title" name="title" rows="1" maxlength="${GOAL_LIMITS.title}"
          enterkeyhint="done" aria-label="Nome">${goal.title}</textarea>
        ${action && h`<p class="muted">Primeiro passo: ${action}</p>`}<div class="goal-sun">${goalSun(goal.share)}</div>
        ${goal.target ? stepper(goal) : track ? h`<p class="lead">${goal.note}. Anda sozinha.</p>` : doneButton(goal)}
        ${linkRow(app.account, record)}${selectRow({
          label: 'Mês',
          selected: goal.month || 0,
          options: [[0, 'Sem mês marcado'], ...MONTH_NAMES.map((name, index) => [index + 1, name])],
          pick: 'goal-month',
          data: { key: 'month' },
        })}
        <h3 class="sheet-label">Ícone</h3>${iconPicker({ label: 'Ícone da meta', icons: GOAL_ICONS, selected: goalIcon(goal) })}
        <div>${option({ title: 'Apagar', icon: 'trash3', danger: true, data: { action: 'remove' } })}</div>`;
    },
    actions: {
      'goal-month'({ month }) {
        edit((draft) => setGoalMonth(draft, year, id, Number(month)));
        sheet.redraw();
      },
      icon({ icon }) {
        edit((draft) => setGoalIcon(draft, year, id, icon));
        sheet.redraw();
      },
      link({ value }) {
        edit((draft) => linkGoal(draft, year, id, value));
        sheet.redraw();
      },
      share({ value }) {
        edit((draft) => setGoalShare(draft, year, id, Number(value)));
        sheet.redraw();
      },
      less: () => step(-1),
      async more() {
        const wasDone = goalNow().done;
        const undo = step(1);
        if (wasDone || !goalNow().done) return;
        await sheet.close();
        celebrateGoal(app, year, id, undo);
      },
      async remove() {
        await sheet.close();
        const undo = app.change((draft) => removeGoal(draft, year, id));
        app.drawSmoothly();
        app.say('Apagada', undo);
      },
    },
    changes: { title: ({ value }) => edit((draft) => renameGoal(draft, year, id, value)) },
  });
}
