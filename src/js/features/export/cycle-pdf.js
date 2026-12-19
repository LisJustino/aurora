import { alertReportText, appointmentReportText, pillReportText } from '../cycle/report.js';
import { createPdfDocument } from './pdf.js';

// O mesmo "Resumo para consulta" da tela do Ciclo, agora como arquivo PDF de verdade.
// Usa o relatório de buildCycleReport: sem intimidade e sem estimativa de fertilidade;
// medicação e anotações só entram se a pessoa marcar.
const BUCKET_LABELS = Object.freeze({
  period: 'durante o período',
  before: 'nos 5 dias antes do período',
});

export function cycleReportPdf(report, { longDate, shortDate, plural, name = '' }) {
  const doc = createPdfDocument({ title: 'Resumo do ciclo', footer: 'Aurora · Resumo do ciclo' });
  doc.title('Resumo do ciclo');
  if (name) doc.paragraph(name, { bold: true, gap: 2 });
  doc.paragraph(
    `Gerado em ${longDate(report.asOfDate)} com os registros feitos no Aurora. É um apoio para conversar com quem cuida da sua saúde e não é diagnóstico.`,
    { muted: true, size: 9.5, gap: 12 },
  );
  if (report.questions?.length) {
    doc.heading('Perguntas para a consulta');
    doc.bullets(report.questions.map((text, index) => `${index + 1}. ${text}`));
  }
  if (report.appointments?.length) {
    doc.heading('Consultas marcadas');
    doc.bullets(report.appointments.map((item) => appointmentReportText(item, longDate)));
  }
  const range =
    report.minCycle === report.maxCycle ? `${report.minCycle} dias` : `${report.minCycle} a ${report.maxCycle} dias`;
  doc.facts([
    ['Último início registrado', report.lastStart ? longDate(report.lastStart) : 'Sem registro'],
    [
      'Duração média do ciclo',
      report.avgCycle ? `${report.avgCycle} dias (variação de ${range})` : 'Ainda sem dados suficientes',
    ],
    [
      'Duração média do período',
      report.avgPeriod ? `${report.avgPeriod} ${plural(report.avgPeriod, 'dia', 'dias')}` : 'Sem dados',
    ],
    ['Dias com registro (90 dias)', String(report.loggedDays)],
  ]);

  doc.heading('Ciclos recentes');
  if (report.cycles.length)
    doc.table(
      ['Início', 'Ciclo', 'Período'],
      report.cycles.map((row) => [
        shortDate(row.start),
        `${row.length} dias`,
        row.periodLength ? `${row.periodLength} ${plural(row.periodLength, 'dia', 'dias')}` : '—',
      ]),
      [0.4, 0.3, 0.3],
    );
  else doc.paragraph('Registre ao menos dois inícios de período para ver a duração dos ciclos.');

  doc.heading('Sintomas mais registrados (últimos 90 dias)');
  if (report.symptoms.length)
    doc.bullets(
      report.symptoms.map((item) => `${item.label} · ${item.count} ${plural(item.count, 'registro', 'registros')}`),
    );
  else doc.paragraph('Nenhum sintoma registrado no período.');

  if (report.patterns.length) {
    doc.heading('Padrões nos seus registros');
    doc.bullets(
      report.patterns.map(
        (item) =>
          `${item.label} · ${item.inBucket} de ${item.count} ${plural(item.count, 'registro', 'registros')} ${BUCKET_LABELS[item.bucket]}`,
      ),
    );
  }

  if (report.alerts?.length) {
    doc.heading('Avisos pelos registros');
    doc.bullets(report.alerts.map(alertReportText));
  }

  if (report.medication) {
    const total = report.medication.taken + report.medication.missed;
    doc.heading('Medicação (últimos 90 dias)');
    doc.paragraph(
      total
        ? `${report.medication.taken} ${plural(report.medication.taken, 'dia tomado', 'dias tomados')}${
            report.medication.missed
              ? ` · ${report.medication.missed} ${plural(report.medication.missed, 'dia não tomado', 'dias não tomados')}`
              : ''
          } (${total} ${plural(total, 'registro', 'registros')}).`
        : 'Nenhum registro de medicação nos últimos 90 dias.',
    );
    if (report.pill) doc.paragraph(pillReportText(report.pill, plural));
  }

  if (report.notes) {
    doc.heading('Anotações registradas (últimos 90 dias)');
    if (report.notes.length) doc.bullets(report.notes.map((item) => `${shortDate(item.day)}: ${item.text}`));
    else doc.paragraph('Nenhuma anotação registrada nos últimos 90 dias.');
  }

  doc.space(6);
  doc.paragraph(
    'As contagens refletem o que foi registrado; não registrar um sinal não significa que ele não ocorreu. Estimativas de ovulação e janela fértil não fazem parte deste resumo.',
    { muted: true, size: 9 },
  );
  return doc.toBytes();
}
