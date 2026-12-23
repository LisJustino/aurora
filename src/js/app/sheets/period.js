// Registrar um período que passou ou corrigir um que já está na conta.
import { MAX_CYCLE_PERIOD_DAYS } from '../../features/cycle/period.js';
import { removePeriod, savePeriod, startProblem, USUAL_DAYS } from '../../features/cycle/edit-periods.js';
import { dateLabel, plural } from '../../features/day/labels.js';
import { iconButton, option } from '../../ui/controls.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';
import { sheetFoot, sheetLabel, textField } from './form.js';

/** @param {import('../app.js').App} app @param {{ start: string, days: number }} [period] */
export function openPeriodSheet(app, period) {
  const original = app.account.cycle.some(({ start }) => start === period?.start) ? period.start : '';
  const draft = { start: period?.start || '', days: period?.days || USUAL_DAYS };
  let problem = '';

  const sheet = app.openSheet({
    draw: () => h`${sheetHead('Ciclo', 'muted')}
      <h2 id="sheet-title">${original ? `Período de ${dateLabel(original)}` : 'Período anterior'}</h2>
      ${textField('start', 'Começou em', draft.start, { type: 'date', max: app.today })}${sheetLabel('Durou')}
      <div class="stepper">${iconButton({ title: 'Menos um dia', icon: 'dash-lg', data: { action: 'days', value: -1 } })}
        <b aria-live="polite">${plural(draft.days, 'dia', 'dias')}</b>${iconButton({ title: 'Mais um dia', icon: 'plus-lg', data: { action: 'days', value: 1 } })}</div>
      ${original && option({ title: 'Apagar este período', icon: 'trash3', danger: true, data: { action: 'remove' } })}
      ${sheetFoot(problem, 'Salvar')}`,
    actions: {
      days({ value }) {
        draft.days = Math.min(MAX_CYCLE_PERIOD_DAYS, Math.max(1, draft.days + Number(value)));
        sheet.redraw();
      },
      async save() {
        problem = startProblem(app.account, draft.start, app.today, original);
        if (problem) {
          sheet.redraw();
          return sheet.focus('[name=start]');
        }
        await sheet.close();
        finish('Período salvo', (account) => savePeriod(account, original, draft, app.today));
      },
      async remove() {
        await sheet.close();
        finish('Período apagado', (account) => removePeriod(account, original, app.context().now));
      },
    },
    changes: {
      start({ value }) {
        draft.start = value;
        problem = '';
        sheet.redraw();
      },
    },
  });

  function finish(message, mutate) {
    const undo = app.change(mutate);
    app.drawSmoothly();
    app.say(message, undo);
  }
}
