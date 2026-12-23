// O arquivo com a conta inteira. Montado no aparelho, sem passar por servidor.
import { buildBackup } from '../features/backup/backup-file.js';
import { downloadFile } from '../utils/download.js';

/** O .zip com as planilhas e o backup. @param {import('./app.js').App} app @returns {Promise<boolean>} */
export async function downloadEverything(app) {
  try {
    const { buildExportZip } = await import('../features/export/bundle.js');
    const now = new Date();
    const zip = buildExportZip(app.account, app.today, buildBackup(app.account, now), now);
    if (!(await downloadFile(`aurora-meus-dados-${app.today}.zip`, zip, 'application/zip'))) return false;
    noteBackup(app);
    return true;
  } catch (error) {
    console.error('aurora: o arquivo com os dados não foi montado.', error);
    app.say('Não deu para montar o arquivo. Tente de novo.');
    return false;
  }
}

export function noteBackup(app) {
  app.change(({ settings: { prefs } }) => {
    prefs.lastBackup = new Date().toISOString();
  });
  app.draw();
}
