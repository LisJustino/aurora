// Dados e segurança: trancar o app, levar uma cópia, trazer de volta ou apagar os registros.
import { lastBackupLabel } from '../../features/backup/reminder.js';
import { switchRow } from '../../ui/controls.js';
import { block, list } from '../../ui/lists.js';
import { h } from '../../utils/dom.js';
import { downloadEverything } from '../export-files.js';
import { askInSheet } from '../sheet.js';
import { openBackupPasswordSheet, openRestoreSheet } from '../sheets/backup.js';
import { openTablesSheet } from '../sheets/tables.js';
import { settingRow, settingsPage, smallButton } from './settings-page.js';

/** @param {import('../app.js').App} app @param {boolean} isOn */
async function setLock(app, isOn) {
  try {
    await (isOn ? app.lock.turnOn() : app.lock.turnOff());
    app.say(isOn ? 'O app vai pedir para desbloquear' : 'Bloqueio desligado');
  } catch (error) {
    console.warn('aurora: o bloqueio não mudou.', error);
    app.say('Não deu para confirmar neste aparelho.');
  }
  app.draw();
}

/** @param {import('../app.js').App} app */
export const dataScreen = (app) => ({
  draw: () =>
    settingsPage(
      'Dados e segurança',
      h`${block(
        'Privacidade',
        h`${
          app.lock &&
          switchRow({
            title: 'Bloquear o app',
            note: 'Pede Face ID, digital ou a senha da tela',
            icon: 'lock',
            checked: app.lock.isOn(),
            data: { action: 'lock' },
          })
        }${switchRow({
          title: 'Esconder valores',
          note: 'Os números de Finanças ficam borrados',
          icon: 'eye-slash',
          checked: app.account.settings.prefs.financeValuesHidden === true,
          data: { action: 'values' },
        })}`,
      )}${block(
        'Levar uma cópia',
        list([
          settingRow({
            title: 'Tudo em um arquivo',
            note: 'Planilhas e um backup, num .zip',
            icon: 'cloud-arrow-down',
            trail: smallButton('Baixar', { action: 'all', value: '' }),
          }),
          settingRow({
            title: 'Uma planilha',
            note: 'Tarefas, hábitos ou finanças, em .csv',
            icon: 'file-earmark-text',
            trail: smallButton('Escolher', { action: 'table', value: '' }),
          }),
          settingRow({
            title: 'Backup com senha',
            note: 'Só abre com a senha que você criar',
            icon: 'shield-check',
            trail: smallButton('Criar', { action: 'protected', value: '' }),
          }),
        ]),
      )}<p class="form-text">${lastBackupLabel(app.account.settings.prefs.lastBackup)}</p><div class="settings-group">${block(
        'Trazer de volta',
        list([
          settingRow({
            title: 'Restaurar um backup',
            note: 'Você vê o que tem nele antes de mudar algo',
            icon: 'archive',
            trail: h`<label class="btn btn-light btn-sm">Abrir<input class="visually-hidden" type="file" name="backup" accept=".json,application/json"></label>`,
          }),
          settingRow({ title: 'Lixeira', note: 'O que saiu nos últimos 30 dias', icon: 'trash3', id: 'lixeira' }),
        ]),
      )}${block(
        'Começar do zero',
        list([
          settingRow({
            title: 'Apagar os registros',
            note: 'A conta continua, vazia',
            icon: 'exclamation-circle',
            danger: true,
            data: { action: 'clear' },
          }),
        ]),
      )}</div>`,
    ),
  changes: {
    async backup(input) {
      const [file] = input.files;
      if (!file) return;
      const text = await file.text().catch(() => '');
      input.value = '';
      openRestoreSheet(app, text);
    },
  },
  actions: {
    lock: (_data, input) => void setLock(app, /** @type {HTMLInputElement} */ (input).checked),
    values(_data, input) {
      const isHidden = /** @type {HTMLInputElement} */ (input).checked;
      app.change(({ settings }) => {
        settings.prefs.financeValuesHidden = isHidden;
      });
      app.draw();
    },
    all: () => void downloadEverything(app),
    table: () => openTablesSheet(app),
    protected: () => openBackupPasswordSheet(app),
    async clear() {
      const answer = await askInSheet({
        label: 'Dados e segurança',
        title: 'Apagar todos os registros?',
        text: 'Tarefas, listas, hábitos, finanças, Diário e Ciclo saem de todos os aparelhos e não voltam. Se quiser guardar algo, baixe uma cópia antes.',
        options: [
          { value: 'copy', title: 'Baixar uma cópia antes' },
          { value: 'erase', title: 'Apagar tudo', kind: 'danger' },
          { value: '', title: 'Voltar' },
        ],
      });
      if (answer === 'copy') return void downloadEverything(app);
      if (answer !== 'erase') return;
      try {
        await app.save();
        await app.service.clear();
      } catch (error) {
        console.error('aurora: os registros não foram apagados.', error);
        app.say('Não deu para apagar. Confira a internet e tente de novo.');
      }
    },
  },
});
