// Backup com senha e a volta de um backup, com o que tem nele antes de mudar qualquer coisa.
import { backupContents, buildBackup, readBackup, restoreBackup } from '../../features/backup/backup-file.js';
import {
  BACKUP_PASSWORD_MIN,
  decryptBackup,
  encryptBackup,
  isEncryptedBackup,
} from '../../features/backup/encrypted-backup.js';
import { plural } from '../../features/day/labels.js';
import { choice, switchRow } from '../../ui/controls.js';
import { downloadFile } from '../../utils/download.js';
import { h } from '../../utils/dom.js';
import { noteBackup } from '../export-files.js';
import { sheetHead } from '../sheet.js';
import { sheetFoot, sheetLabel, textField } from './form.js';

const ICONS = {
  tasks: 'clipboard-check',
  habits: 'heart',
  finance: 'pie-chart',
  cycle: 'droplet',
  diary: 'chat-square-text',
  body: 'heart-pulse',
  settings: 'gear',
};

/** @param {import('../app.js').App} app */
export function openBackupPasswordSheet(app) {
  let password = '';
  let problem = '';

  const sheet = app.openSheet({
    draw: () => h`${sheetHead('Seus dados', 'muted')}<h2 id="sheet-title">Backup com senha</h2>
      <p class="muted">Sem a senha, ninguém abre o arquivo. Nem você. Anote num lugar seguro.</p>
      ${textField('password', 'Senha do arquivo', password, { type: 'password', autocomplete: 'new-password' })}
      ${sheetFoot(problem, 'Baixar o backup')}`,
    inputs: {
      password({ value }) {
        password = value;
      },
    },
    actions: {
      async save() {
        problem = password.length < BACKUP_PASSWORD_MIN ? `Use ${BACKUP_PASSWORD_MIN} caracteres ou mais.` : '';
        if (problem) {
          sheet.redraw();
          return sheet.focus('[name=password]');
        }
        try {
          const file = await encryptBackup(buildBackup(app.account, new Date()), password);
          const isSaved = await downloadFile(`aurora-backup-com-senha-${app.today}.json`, file, 'application/json');
          if (!isSaved) return;
          await sheet.close();
          noteBackup(app);
          app.say('Backup criado');
        } catch (error) {
          console.error('aurora: o backup com senha não foi criado.', error);
          problem = 'Não deu para criar o arquivo. Tente de novo.';
          sheet.redraw();
        }
      },
    },
  });
}

/** @param {import('../app.js').App} app @param {string} text o arquivo escolhido */
export function openRestoreSheet(app, text) {
  let password = '';
  let problem = '';
  /** @type {any} */
  let parts = null;
  /** @type {'merge' | 'replace'} */
  let mode = 'merge';
  let chosen = new Set();

  function read(json) {
    const result = readBackup(json);
    if ('problem' in result) {
      problem = result.problem;
      return;
    }
    parts = result.parts;
    problem = '';
    chosen = new Set(contents().map(({ id }) => id));
  }
  const contents = () => backupContents(parts).filter(({ id }) => id !== 'cycle' || app.hasCycle);

  const isLocked = isEncryptedBackup(text);
  if (!isLocked) read(text);

  const passwordStep = () =>
    h`<h2 id="sheet-title">Esse backup tem senha</h2>${textField('password', 'Senha do arquivo', password, {
      type: 'password',
      autocomplete: 'off',
    })}${sheetFoot(problem, 'Abrir')}`;

  const contentStep = () =>
    h`<h2 id="sheet-title">O que trazer?</h2>${contents().map(({ id, title, count }) =>
      switchRow({
        title,
        note: count > 0 && plural(count, 'registro', 'registros'),
        icon: ICONS[id],
        checked: chosen.has(id),
        data: { action: 'part', id },
      }),
    )}${sheetLabel('Como')}<div role="radiogroup" aria-label="Como">${[
      ['merge', 'Juntar', 'Entra só o que falta. Nada do que você tem muda.'],
      ['replace', 'Trocar', 'O que está na conta sai e fica o que está no arquivo.'],
    ].map(([value, title, note]) =>
      choice({ type: 'radio', name: 'mode', value, title, note, checked: mode === value }),
    )}</div>${sheetFoot(problem, 'Restaurar')}`;

  async function restore() {
    if (!chosen.size) {
      problem = 'Escolha pelo menos uma parte.';
      return sheet.redraw();
    }
    await sheet.close();
    const undo = app.change((account) => restoreBackup(account, parts, { areas: [...chosen], mode }));
    app.draw();
    app.say('Backup restaurado', undo);
  }

  const sheet = app.openSheet({
    draw: () =>
      h`${sheetHead('Restaurar', 'muted')}${
        parts
          ? contentStep()
          : isLocked
            ? passwordStep()
            : h`<h2 id="sheet-title">Não deu para abrir</h2><p class="lead">${problem}</p>`
      }`,
    inputs: {
      password({ value }) {
        password = value;
      },
    },
    changes: {
      mode({ value }) {
        mode = /** @type {'merge' | 'replace'} */ (value);
      },
    },
    actions: {
      part({ id }, input) {
        if (/** @type {HTMLInputElement} */ (input).checked) chosen.add(id);
        else chosen.delete(id);
      },
      async save() {
        if (parts) return void restore();
        try {
          read(await decryptBackup(text, password));
        } catch {
          problem = 'A senha não confere.';
        }
        sheet.redraw();
      },
    },
  });
}
