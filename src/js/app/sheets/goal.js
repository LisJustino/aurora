// A folha de uma coisa que se quer no ano.
import {
  GOAL_LIMITS,
  goalCount,
  goalsOf,
  MONTH_NAMES,
  recordsOf,
  removeGoal,
  renameGoal,
  setGoalMonth,
  stepGoal,
} from '../../features/planning/goals.js';
import { iconButton, option, selectRow } from '../../ui/controls.js';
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
      const { action, track } = recordsOf(app.account, year).find((record) => record.id === id);
      const isAhead = year > app.today.slice(0, 4);
      return h`${sheetHead(isAhead ? `Para ${year}` : `Promessa de ${year}`, 'muted')}
        <textarea class="title-field" id="sheet-title" name="title" rows="1" maxlength="${GOAL_LIMITS.title}"
          enterkeyhint="done" aria-label="Nome">${goal.title}</textarea>
        ${action && h`<p class="muted">Primeiro passo: ${action}</p>`}<div class="goal-sun">${goalSun(goal.share)}</div>
        ${goal.target ? stepper(goal) : track ? h`<p class="lead">${goal.note}. Anda sozinha.</p>` : doneButton(goal)}
        ${selectRow({
          label: 'Mês',
          selected: goal.month || 0,
          options: [[0, 'Sem mês marcado'], ...MONTH_NAMES.map((name, index) => [index + 1, name])],
          pick: 'goal-month',
          data: { key: 'month' },
        })}
        <div>${option({ title: 'Apagar', icon: 'trash3', danger: true, data: { action: 'remove' } })}</div>`;
    },
    actions: {
      'goal-month'({ month }) {
        edit((draft) => setGoalMonth(draft, year, id, Number(month)));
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
