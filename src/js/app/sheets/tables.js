import { plural } from '../../features/day/labels.js';
import { duo } from '../../ui/icons.js';
import { list, listRow } from '../../ui/lists.js';
import { downloadFile } from '../../utils/download.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';

/** @param {import('../app.js').App} app */
export async function openTablesSheet(app) {
  try {
    const { exportTablesWithData, tableCsv } = await import('../../features/export/bundle.js');
    const tables = exportTablesWithData(app.account);
    app.openSheet({
      draw: () =>
        h`${sheetHead('Seus dados', 'muted')}<h2 id="sheet-title">Qual planilha?</h2>${
          tables.length
            ? list(
                tables.map(({ file, label, title = label, rows }) =>
                  listRow({
                    title: title || file,
                    note: plural(rows.length, 'linha', 'linhas'),
                    lead: duo('file-earmark-text'),
                    data: { action: 'download', file },
                  }),
                ),
              )
            : h`<p class="muted">Ainda não há nada para baixar.</p>`
        }`,
      actions: {
        download({ file }) {
          const table = tables.find((other) => other.file === file);
          void downloadFile(file, tableCsv(table), 'text/csv;charset=utf-8');
        },
      },
    });
  } catch (error) {
    console.error('aurora: as planilhas não foram montadas.', error);
    app.say('Não deu para montar as planilhas. Tente de novo.');
  }
}
