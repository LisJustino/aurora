// O resumo para levar ao médico. Intimidade e janela fértil nunca entram.
import { cycleStats } from '../../features/cycle/calculations.js';
import { goalOf } from '../../features/cycle/overview.js';
import { cycLabel } from '../../features/cycle/options.js';
import { appointmentReportText, buildCycleReport, pillReportText } from '../../features/cycle/report.js';
import { dateLabel, plural } from '../../features/day/labels.js';
import { switchRow } from '../../ui/controls.js';
import { block } from '../../ui/lists.js';
import { downloadFile } from '../../utils/download.js';
import { longDate, shortDate } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';
import { sheetFoot } from './form.js';

const days = (count) => plural(count, 'dia', 'dias');
const countOf = (count, one, many) => (count === 1 ? one : many);
const facts = (rows) =>
  h`<dl class="facts">${rows.filter(Boolean).map(([name, value]) => h`<div><dt>${name}</dt><dd>${value}</dd></div>`)}</dl>`;

/** @param {import('../app.js').App} app */
export function openCycleReport(app) {
  const include = { includeMedication: false, includeNotes: false };
  let problem = '';

  function report() {
    const { cycle, cycleLog } = app.account;
    return buildCycleReport({
      cycleLog,
      stats: cycleStats(cycleLog, cycle, app.today),
      asOfDate: app.today,
      getLabel: cycLabel,
      goal: goalOf(app.account),
      ...include,
    });
  }

  function medication({ medication: { taken, missed }, pill }) {
    const text =
      taken + missed ? `${days(taken)} com remédio${missed ? ` e ${days(missed)} sem` : ''}.` : 'Nada anotado.';
    return block('Remédio', h`<p>${text}${pill && ` ${pillReportText(pill, countOf)}`}</p>`);
  }

  const notes = ({ notes: list }) =>
    block(
      'Anotações',
      list.length
        ? facts(list.map(({ day, text }) => [shortDate(day), text]))
        : h`<p class="muted">Nenhuma anotação.</p>`,
    );

  function content() {
    const data = report();
    const { cycles, symptoms, questions, appointments } = data;
    return h`${questions.length > 0 && block('Perguntas', h`<ol>${questions.map((text) => h`<li>${text}</li>`)}</ol>`)}
      ${block(
        'Em números',
        facts([
          data.lastStart && ['Último período', dateLabel(data.lastStart)],
          data.avgCycle && ['Ciclo, em média', days(data.avgCycle)],
          data.avgCycle &&
            data.minCycle !== data.maxCycle && ['Do menor ao maior', `${data.minCycle} a ${data.maxCycle} dias`],
          data.avgPeriod && ['Período, em média', days(data.avgPeriod)],
          ['Dias com registro, em 90 dias', data.loggedDays],
          appointments[0] && ['Próxima consulta', appointmentReportText(appointments[0], longDate)],
        ]),
      )}
      ${
        cycles.length > 0 &&
        block(
          'Ciclos recentes',
          facts(
            cycles.map(({ start, length, periodLength }) => [
              shortDate(start),
              `${days(length)}, ${days(periodLength)} de período`,
            ]),
          ),
        )
      }
      ${
        symptoms.length > 0 &&
        block(
          'O que você mais anotou',
          facts(symptoms.map(({ label, count }) => [label, plural(count, 'vez', 'vezes')])),
        )
      }
      ${data.medication && medication(data)}${data.notes && notes(data)}`;
  }

  const toggle = (name) => (_data, input) => {
    include[name] = input.checked;
    sheet.redraw();
  };

  const sheet = app.openSheet({
    draw: () => h`${sheetHead('Para a consulta', 'muted')}<h2 id="sheet-title">Resumo do Ciclo</h2>
      <p class="muted">Ajuda na conversa com o médico e não é diagnóstico.</p>${content()}
      ${switchRow({ title: 'Incluir remédio', icon: 'capsule', checked: include.includeMedication, data: { action: 'medication' } })}
      ${switchRow({ title: 'Incluir anotações', icon: 'pencil', checked: include.includeNotes, data: { action: 'notes' } })}
      <p class="form-text">Intimidade e janela fértil nunca entram no resumo.</p>${sheetFoot(problem, 'Baixar em PDF')}`,
    actions: {
      medication: toggle('includeMedication'),
      notes: toggle('includeNotes'),
      async save() {
        try {
          const { buildCyclePdf } = await import('../../features/export/bundle.js');
          await downloadFile(
            `resumo-do-ciclo-${app.today}.pdf`,
            buildCyclePdf(app.account, app.today, include),
            'application/pdf',
          );
          problem = '';
        } catch (error) {
          console.error('aurora: o resumo do Ciclo não foi montado.', error);
          problem = 'Não deu para montar o arquivo. Tente de novo.';
        }
        sheet.redraw();
      },
    },
  });
}
