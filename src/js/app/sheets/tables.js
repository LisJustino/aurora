import { plural } from '../../features/day/labels.js';
import { duo } from '../../ui/icons.js';
import { list, listRow } from '../../ui/lists.js';
import { downloadFile } from '../../utils/download.js';
import { h } from '../../utils/dom.js';
import { hueColor } from '../screens/settings-page.js';
import { sheetHead } from '../sheet.js';

// O começo do nome do arquivo diz de que área ele é.
const LOOKS = [
  ['tarefas', 'clipboard-check', 'orange'],
  ['habitos', 'heart', 'teal'],
  ['financas', 'pie-chart', 'purple'],
  ['ciclo', 'droplet', 'red'],
  ['diario', 'chat-square-text', 'yellow'],
  ['check-ins', 'chat-square-text', 'yellow'],
  ['agua', 'droplet', 'blue'],
  ['peso', 'heart-pulse', 'green'],
];

function tableMark(file) {
  const [, icon, hue] = LOOKS.find(([start]) => file.startsWith(start)) || ['', 'file-earmark-text', ''];
  return h`<span${hue && h` style="--duo:${hueColor(hue)}"`}>${duo(icon)}</span>`;
}

/** @param {import('../app.js').App} app */
export async function openTablesSheet(app) {
  try {
    const { exportTablesWithData, tableCsv } = await import('../../features/export/bundle.js');
    const tables = exportTablesWithData(app.account);
    app.openSheet({
      draw: () =>
        h`${sheetHead('Dados e segurança', 'muted')}<h2 id="sheet-title">Qual planilha?</h2>${
          tables.length
            ? list(
                tables.map(({ file, label, title = label, rows }) =>
                  listRow({
                    title: title || file,
                    note: plural(rows.length, 'linha', 'linhas'),
                    lead: tableMark(file),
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
