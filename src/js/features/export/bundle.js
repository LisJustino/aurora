import { longDate, shortDate } from '../../utils/dates.js';
import { cycleStats } from '../cycle/calculations.js';
import { cycLabel } from '../cycle/options.js';
import { buildCycleReport } from '../cycle/report.js';
import { cycleReportPdf } from './cycle-pdf.js';
import { toCsv } from './csv.js';
import { buildExportTables } from './datasets.js';
import { createZip } from './zip.js';

// Baixar meus dados: planilhas .csv por área, o resumo do ciclo em PDF e tudo junto num .zip.
// Tudo sai dos dados já carregados no aparelho; nada é enviado nem guardado no Aurora.

const plural = (count, one, many) => (count === 1 ? one : many);

export const exportTables = (state) => buildExportTables(state, { getLabel: cycLabel });
export const exportTablesWithData = (state) => exportTables(state).filter((table) => table.rows.length);
export const hasCycleData = (state) => (state.cycle || []).length > 0 || Object.keys(state.cycleLog || {}).length > 0;

export const tableCsv = (table) => toCsv(table.head, table.rows);

export function buildCyclePdf(state, day, { includeMedication = false, includeNotes = false } = {}) {
  const report = buildCycleReport({
    cycleLog: state.cycleLog,
    stats: cycleStats(state.cycleLog, state.cycle, day),
    asOfDate: day,
    getLabel: cycLabel,
    goal: state.settings?.prefs?.cycleGoal,
    includeMedication,
    includeNotes,
  });
  return cycleReportPdf(report, { longDate, shortDate, plural });
}

const readme = (day, withCycle) => `Seus dados do Aurora (${day})

Este arquivo foi montado no seu aparelho com os dados da sua conta. Ele não tem senha:
guarde num lugar privado.

O que tem aqui:
- planilhas: uma planilha .csv para cada área com registros. Abre no Excel, Numbers ou Google Planilhas.
  As colunas são separadas por ponto e vírgula e os valores em reais usam vírgula.
${withCycle ? '- ciclo: o resumo do ciclo em PDF, o mesmo da tela "Resumo para consulta".\n' : ''}- aurora-backup-${day}.json: a cópia completa, que o Aurora consegue importar de volta.
`;

// backupJson: a cópia completa que a importação do Aurora lê (buildBackup em app/samples-backup.js).
export function buildExportZip(state, day, backupJson, modifiedAt = new Date()) {
  const withCycle = hasCycleData(state);
  const files = [{ name: 'LEIA-ME.txt', data: readme(day, withCycle) }];
  exportTablesWithData(state).forEach((table) =>
    files.push({ name: `planilhas/${table.file}`, data: tableCsv(table) }),
  );
  if (withCycle) files.push({ name: 'ciclo/resumo-do-ciclo.pdf', data: buildCyclePdf(state, day) });
  files.push({ name: `aurora-backup-${day}.json`, data: backupJson });
  return createZip(files, modifiedAt);
}
