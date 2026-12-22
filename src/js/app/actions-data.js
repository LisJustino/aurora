import { $ } from '../utils/dom.js';
import { clearOfflinePending } from '../data/offline-queue.js';
import { backupSnoozeUntil } from '../features/backup/reminder.js';
import { planRestore, RESTORE_AREAS, restoreAreasIn } from '../features/backup/restore-plan.js';
import { buildCyclePdf, buildExportZip, exportTables, hasCycleData, tableCsv } from '../features/export/bundle.js';
import { copyText } from '../utils/clipboard.js';
import { today } from '../utils/dates.js';
import { pixKey } from '../constants/support.js';
import { confirmInDialog, createDialog, dlgOpen, requestActionConfirmation } from './dialogs.js';
import { commit, Persist, saveSlices } from './persistence.js';
import { nav, render, resetSettingsTabBeforeLeaving } from './render.js';
import { buildBackup, clearSample, doExport, downloadFile, exportRecoveryData, toast } from './samples-backup.js';
import { applyLegacyImport, clearLegacyBrowserData, discoverLegacyImport, unlockLegacyImport } from './settings.js';
import { defaults, S, setS, SLICES, stamps, syncState, ui } from './state.js';

// Baixar meus dados: os arquivos são montados no aparelho e entregues como download.
// Ponto de entrada único: a ação "data-export-open", que abre a janela "data-export".
// `work` devolve false quando a pessoa desiste na janela do celular.
async function deliverFile(work, success) {
  try {
    if ((await work()) === false) return;
    toast(success, 'success');
  } catch (error) {
    console.error('Aurora: não foi possível montar o arquivo.', error);
    toast('Não foi possível montar o arquivo. Tente de novo.', 'error');
  }
}
const cyclePdfName = () => `aurora-resumo-do-ciclo-${today()}.pdf`;

export const DATA_ACTIONS = {
  'data-export-open': () => dlgOpen('data-export', {}),
  'data-export-zip': () => {
    if (Object.keys(ui.integrityIssues).length)
      return toast('Baixe antes a cópia de recuperação, por causa dos dados com formato inválido.', 'warning');
    void deliverFile(async () => {
      const name = `aurora-meus-dados-${today()}.zip`;
      if (!(await downloadFile(name, buildExportZip(S, today(), buildBackup()), 'application/zip'))) return false;
      S.settings.prefs.lastBackup = new Date().toISOString();
      commit('settings');
      return true;
    }, 'Arquivo .zip baixado.');
  },
  'data-export-csv': (el) => {
    const table = exportTables(S).find((item) => item.id === el.dataset.k);
    if (!table?.rows.length) return toast('Não há registros nesta área.', 'info');
    void deliverFile(
      () =>
        downloadFile(
          `aurora-${table.file.replace(/\.csv$/, '')}-${today()}.csv`,
          tableCsv(table),
          'text/csv;charset=utf-8',
        ),
      'Planilha baixada.',
    );
  },
  'data-export-cycle-pdf': () => {
    if (!hasCycleData(S)) return toast('Ainda não há registros do ciclo.', 'info');
    void deliverFile(
      () => downloadFile(cyclePdfName(), buildCyclePdf(S, today()), 'application/pdf'),
      'Resumo do ciclo baixado.',
    );
  },
  // Na tela "Resumo para consulta" do Ciclo: o mesmo resumo, com as opções marcadas lá.
  'cyc-report-pdf': () => {
    const d = ui.dlg?.type === 'cycle-report' ? ui.dlg.d : {};
    const options = { includeMedication: Boolean(d.includeMedication), includeNotes: Boolean(d.includeNotes) };
    void deliverFile(
      () => downloadFile(cyclePdfName(), buildCyclePdf(S, today(), options), 'application/pdf'),
      'Resumo do ciclo baixado.',
    );
  },
  'support-copy-pix': async () => {
    const key = pixKey();
    if (!key) return;
    if (await copyText(key)) toast('Chave Pix copiada. Cole no app do seu banco.', 'success');
    else toast('Não foi possível copiar. Selecione a chave e copie à mão.', 'error');
  },
  'backup-snooze': () => {
    S.settings.prefs.backupReminderSnoozedUntil = backupSnoozeUntil();
    commit('settings');
  },
  'clear-sample': () => {
    if (ui.confirmedAction !== 'clear-sample')
      return requestActionConfirmation(
        'clear-sample',
        {},
        'Remover dados de exemplo?',
        'Somente os registros identificados como exemplos serão removidos. Seus dados pessoais serão mantidos.',
        'Remover exemplos',
      );
    clearSample();
  },
  export: () => {
    void doExport();
  },
  'recovery-export': () => {
    void exportRecoveryData();
  },
  'persist-retry': () => Persist.retryPending(),
  'offline-conflict-export': () => {
    if (!ui.offlineConflict) return;
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        savedOfflineAt: new Date(ui.offlineConflict.savedAt || Date.now()).toISOString(),
        slices: ui.offlineConflict.slices,
        data: ui.offlineConflict.snapshot,
      },
      null,
      2,
    );
    void deliverFile(
      () =>
        downloadFile(
          `aurora-conflito-offline-${new Date().toISOString().slice(0, 10)}.json`,
          payload,
          'application/json',
        ),
      'Suas alterações feitas sem internet foram baixadas num arquivo.',
    );
  },
  'offline-conflict-discard': () => {
    ui.offlineConflict = null;
    if (Persist.userId && !Persist.pendingSnapshot) void clearOfflinePending(Persist.userId);
    render();
    toast('Alterações feitas sem internet descartadas. Ficou a versão salva na sua conta.', 'info');
  },
  'legacy-import-discover': () => {
    void discoverLegacyImport();
  },
  'legacy-import-unlock': () => {
    void unlockLegacyImport();
  },
  'legacy-import-apply': () => {
    void applyLegacyImport();
  },
  'legacy-import-clear': () => clearLegacyBrowserData(),
  'copy-export': async () => {
    if (Object.keys(ui.integrityIssues).length)
      return toast(
        'Alguns dados estão num formato que o Aurora não reconhece, então o backup ficaria incompleto. Baixe a cópia de recuperação.',
        'warning',
      );
    if (
      !(await confirmInDialog(
        'O backup copiado não tem proteção própria por senha e pode incluir dados financeiros, de saúde e do ciclo. Guarde-o em um local privado. Deseja continuar?',
      ))
    )
      return;
    const ta = $('#exp');
    try {
      await navigator.clipboard.writeText(ta.value);
      toast('Backup copiado.', 'success');
    } catch (error) {
      ta.focus();
      ta.select();
      toast('O backup foi selecionado. Copie manualmente e guarde-o em um local privado.', 'warning');
    }
    S.settings.prefs.lastBackup = new Date().toISOString();
    saveSlices('settings');
  },
  'import-apply': async (button) => {
    const p = ui.dlg && ui.dlg.d && ui.dlg.d.parsed;
    if (!p) {
      toast('Não foi possível localizar os dados do backup.', 'warning');
      return;
    }

    const previousState = Object.fromEntries(SLICES.map((k) => [k, S[k]]));
    const previousStamps = Object.fromEntries(SLICES.map((k) => [k, stamps[k]]));
    const blockedBefore = new Set(ui.persistBlocked);
    const failedBefore = new Set(ui.persistFailed);
    const issuesBefore = { ...ui.integrityIssues };

    const restoreSet = (target, snapshot) => {
      target.clear();
      for (const value of snapshot) target.add(value);
    };

    const restoreMetadata = () => {
      for (const k of SLICES) {
        S[k] = previousState[k];

        if (previousStamps[k] === undefined) {
          delete stamps[k];
        } else {
          stamps[k] = previousStamps[k];
        }
      }

      restoreSet(ui.persistBlocked, blockedBefore);
      restoreSet(ui.persistFailed, failedBefore);
      ui.integrityIssues = { ...issuesBefore };
    };

    if (S.settings.prefs.birthdayCorrectionUsed) {
      p.settings.prefs.birthday = S.settings.prefs.birthday;
      p.settings.prefs.birthdayCorrectionUsed = true;
      p.settings.profile.age = S.settings.profile.age;
    }
    for (const key of ['releaseNotesSeen', 'releaseNotesSeenAt']) {
      if (typeof S.settings.prefs[key] === 'string') p.settings.prefs[key] = S.settings.prefs[key];
      else delete p.settings.prefs[key];
    }
    // Só as áreas escolhidas mudam; juntar acrescenta o que falta sem apagar nada.
    const next = planRestore(S, p, { areas: ui.dlg.d.areas || restoreAreasIn(p), mode: ui.dlg.d.mode || 'merge' });
    if (!Object.keys(next).length) {
      toast('Escolha pelo menos uma área para restaurar.', 'info');
      return;
    }
    for (const k of SLICES) if (Object.hasOwn(next, k)) S[k] = next[k];
    const merging = (ui.dlg.d.mode || 'merge') === 'merge';
    if (Persist.replacing) return;
    Persist.replacing = true;
    button.disabled = true;
    try {
      await Persist.replaceAll();
    } catch (error) {
      restoreMetadata();
      render();
      console.error('Aurora: a restauração relacional do backup não foi concluída.', error);
      toast('A restauração não foi confirmada. Os dados anteriores foram mantidos.', 'error');
      return;
    } finally {
      Persist.replacing = false;
    }

    ui.settingsDraft = null;
    ui.settingsDraftBase = null;
    ui.dlg = null;
    ui.financeValuesHidden = S.settings.prefs.financeValuesHidden;
    render();
    toast(merging ? 'Backup juntado aos seus dados.' : 'Backup restaurado na sua conta.', 'success');
  },
  'export-locked-open': () => dlgOpen('backup-password', { mode: 'lock' }),
  'import-mode': (el) => {
    if (ui.dlg?.type !== 'import') return;
    ui.dlg.d.mode = el.dataset.v === 'replace' ? 'replace' : 'merge';
    render();
  },
  'import-area': (el) => {
    if (ui.dlg?.type !== 'import') return;
    const chosen = new Set(ui.dlg.d.areas || restoreAreasIn(ui.dlg.d.parsed));
    if (chosen.has(el.dataset.v)) chosen.delete(el.dataset.v);
    else chosen.add(el.dataset.v);
    ui.dlg.d.areas = RESTORE_AREAS.map((area) => area.id).filter((id) => chosen.has(id));
    render();
  },
  'wipe-ask': () => dlgOpen('wipe'),
  wipe: async (button) => {
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    toast('Verificando e apagando os dados…', 'info');
    try {
      const synchronized = await Persist.flush();
      if (!synchronized) {
        button.disabled = false;
        button.removeAttribute('aria-busy');
        toast(
          ui.persistError
            ? `Não foi possível confirmar os dados salvos. ${ui.persistError} Nada foi apagado.`
            : 'Não foi possível confirmar que seus dados estão salvos. Nada foi apagado; tente novamente.',
          'warning',
        );
        return;
      }
      await Persist.clear();
    } catch (error) {
      button.disabled = false;
      button.removeAttribute('aria-busy');
      console.error('Aurora: a exclusão dos dados relacionais falhou.', error);
      toast(
        error instanceof Error
          ? error.message
          : 'Não foi possível confirmar a exclusão dos dados. Recarregue a página para conferir o estado da conta antes de tentar novamente.',
        'error',
      );
      return;
    }

    setS(defaults());
    ui.financeValuesHidden = S.settings.prefs.financeValuesHidden;
    ui.settingsDraft = null;
    ui.settingsDraftBase = null;
    ui.persistBlocked.clear();
    ui.persistFailed.clear();
    ui.integrityIssues = {};
    syncState.pending.clear();
    syncState.failed.clear();
    syncState.conflicts.clear();
    ui.dlg = createDialog('wipe-complete', {});
    ui.dlgPending = null;
    resetSettingsTabBeforeLeaving();
    nav('inicio');
  },
  'wipe-home': () => {
    ui.dlg = null;
    render();
  },
};
