import { finishWeekPrep } from './week-prep.js';
import { today } from '../utils/dates.js';
import { ACCOUNT_DELETE_WORD, accountDeletionReason, isAccountDeleteWord } from '../constants/account-deletion.js';
import { newId } from '../utils/ids.js';
import { postSignOutPath } from '../core/router.js';
import {
  CYCLE_DATA_CONSENT_VERSION,
  createCycleDataConsentMetadata,
  hasCurrentCycleDataConsent,
} from '../services/cycle-consent.js';
import { recordLegalConsentEvents } from '../services/account-consent.js';
import { flagGoogleRevocationWarning } from '../features/footer/storage-notice.js';
import { isWaterHabit } from '../features/habits/model.js';
import { parseWaterMl } from '../features/habits/water-goal.js';
import { weekDays } from '../features/planning/week.js';
import { recordWaterEntry } from './actions.js';
import { norm } from './core.js';
import { dlgOpen, reviewBulkHabits, reviewBulkTasks } from './dialogs.js';
import { reviewBulkEntry } from './finance-dialogs.js';
import { resetGoogleCalendarState } from './google-agenda.js';
import { loadAccountData, Persist, saveSlicesWithRollback, snapshotSlices } from './persistence.js';
import { render } from './render.js';
import { doLockedExport, parseBackup, toast } from './samples-backup.js';
import { BACKUP_PASSWORD_MIN, decryptBackup } from '../features/backup/encrypted-backup.js';
import { fieldError } from './shell.js';
import { setIntentionalSignOut } from './startup.js';
import { accountSession, catNames, S, saveProfileDraft, saveSettingsDraft, ui, weekStartDay } from './state.js';
import { CYCLE_FORMS } from './forms-cycle.js';
import { registerHomeQuickWater, TASK_FORMS } from './forms-tasks.js';
import { HABIT_FORMS } from './forms-habits.js';
import { SHARED_LIST_FORMS } from './shared-lists.js';
import { num, parseQuickPriority } from './forms-parse.js';
import { CHANGES } from './forms-changes.js';

export { num, parseQuickPriority };
export { CHANGES };

async function deleteAccountFromSettings(form) {
  const submit = document.querySelector('[data-account-delete-submit]');
  const message = form.querySelector('[data-account-delete-message]');
  const showError = (text) => {
    message.textContent = text;
    message.hidden = false;
    if (submit) submit.disabled = false;
    if (ui.dlg?.type === 'account-delete') ui.dlg.d.pending = false;
  };
  if (!accountSession) return showError('Entre na conta que deseja apagar.');
  if (ui.legacyImport.busy) return showError('Aguarde a importação terminar antes de apagar a conta.');
  if (!isAccountDeleteWord(new FormData(form).get('deleteConfirmation'))) {
    return showError(`Digite ${ACCOUNT_DELETE_WORD} para confirmar.`);
  }
  const reason = accountDeletionReason(ui.dlg?.type === 'account-delete' ? ui.dlg.d.reason : '');

  if (submit) submit.disabled = true;
  if (ui.dlg?.type === 'account-delete') ui.dlg.d.pending = true;
  try {
    if (!(await Persist.flush())) {
      showError(
        'Não foi possível confirmar a sincronização dos dados. Nenhuma exclusão foi solicitada; tente novamente quando a sincronização estiver concluída.',
      );
      return;
    }

    const { requestAccountDeletionWithDetails, signOutLocal } = await import('../services/account-client.js');
    const deletion = await requestAccountDeletionWithDetails(accountSession.client, { reason });
    if (!deletion.deleted) {
      showError(
        'O Aurora não recebeu confirmação da exclusão. Verifique a conexão e o estado da conta antes de tentar novamente.',
      );
      return;
    }
    if (deletion.googleRevocationWarning) flagGoogleRevocationWarning();

    try {
      const registration = await navigator.serviceWorker?.getRegistration();
      const subscription = await registration?.pushManager?.getSubscription();
      if (subscription && !(await subscription.unsubscribe())) {
        throw new Error('O navegador não confirmou a remoção da inscrição Push local.');
      }
    } catch (error) {
      console.error('Aurora: a conta foi excluída, mas a inscrição Push local não foi removida.', error);
    }
    setIntentionalSignOut(true);
    try {
      const signOutError = await signOutLocal(accountSession.client);
      if (signOutError)
        console.error('Aurora: a conta foi excluída, mas a sessão local não foi encerrada.', signOutError);
    } catch (error) {
      console.error('Aurora: a conta foi excluída, mas a sessão local não foi encerrada.', error);
    }
    await Persist.wipe();
    resetGoogleCalendarState();
    history.replaceState(null, '', postSignOutPath(location));
    location.reload();
  } catch (error) {
    console.error('Aurora: não foi possível confirmar a exclusão permanente da conta.', error);
    showError('Não foi possível confirmar a exclusão. Verifique o estado da conta antes de tentar novamente.');
  }
}
export const FORMS = {
  // Backup com senha: baixar cifrado ou abrir um arquivo cifrado para restaurar.
  'backup-password': async (form, data) => {
    const password = String(data.get('password') || '');
    const showError = (message) => {
      const error = form.querySelector('#backup-password-error');
      if (error) error.textContent = message;
      form.querySelector('[name="password"]')?.focus();
    };
    if (password.length < BACKUP_PASSWORD_MIN) return showError('A senha precisa ter pelo menos 8 caracteres.');
    const submit = document.querySelector('#dlg button[form="backup-password-form"]');
    if (submit) submit.disabled = true;
    try {
      if (ui.dlg?.d?.mode === 'unlock') {
        const text = await decryptBackup(ui.dlg.d.text, password);
        const parsed = parseBackup(text);
        ui.dlg = null;
        dlgOpen('import', { parsed });
        return;
      }
      if (password !== String(data.get('repeat') || '')) return showError('As duas senhas não são iguais.');
      if (await doLockedExport(password)) {
        ui.dlg = null;
        render();
      }
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Não foi possível usar esta senha.');
    } finally {
      if (submit?.isConnected) submit.disabled = false;
    }
  },
  'dlg-taskbulk': () => reviewBulkTasks(),
  'dlg-habitbulk': () => reviewBulkHabits(),
  'dlg-txbulk': () => reviewBulkEntry(),
  'week-prep-finish': (form, data) => {
    const other = String(data.get('other') || '')
      .trim()
      .slice(0, 200);
    const focus = String(data.get('focus') || '');
    if (focus === 'outra' && !other) return fieldError('Escreva o que mais importa.', '.week-prep-other');
    finishWeekPrep(focus, other);
  },
  'weekly-reflection-custom': (form, data) => {
    const text = String(data.get('text') || '')
      .trim()
      .slice(0, 500);
    if (!text) return fieldError('Escreva uma reflexão curta antes de salvar.', '#weekly-reflection-text');
    const weekStart = weekDays(today(), weekStartDay())[0];
    const snapshot = snapshotSlices(['settings']);
    S.settings.prefs.weeklyReflection = { weekOf: weekStart, text };
    ui.reflectionEditing = false;
    if (!saveSlicesWithRollback(['settings'], snapshot, true, 'a reflexão semanal')) return;
    toast('Reflexão semanal salva.', 'success');
  },
  'finance-category-rule': (form, data) => {
    const phrase = String(data.get('phrase') || '')
      .trim()
      .slice(0, 80);
    const kind = ui.dlg?.d?.ruleKind === 'in' ? 'in' : 'out';
    const category = String(data.get('category') || '').trim();
    if (!phrase) return toast('Informe uma frase para reconhecer.', 'warning');
    if (!catNames(kind).includes(category))
      return toast('Escolha uma categoria válida para o tipo selecionado.', 'warning');
    const rules = S.settings.prefs.financeCategoryRules;
    if (rules.length >= 50) return toast('Você pode configurar até 50 regras de categoria.', 'warning');
    if (rules.some((rule) => rule.kind === kind && norm(rule.phrase) === norm(phrase))) {
      return toast('Já existe uma regra com essa frase para este tipo.', 'info');
    }
    const snapshot = snapshotSlices(['settings']);
    rules.unshift({ id: newId(), phrase, category, kind });
    if (!saveSlicesWithRollback(['settings'], snapshot, false, 'a regra de categoria')) return;
    ui.dlg.d.ruleCategory = category;
    ui.dlg.dirty = false;
    render();
    toast('Regra automática adicionada.', 'success');
  },
  'cycle-data-consent': async (form) => {
    const checkbox = form.elements.namedItem('cycleConsent');
    if (!(checkbox instanceof HTMLInputElement) || !checkbox.checked) return;
    if (ui.cycleConsentBusy || !accountSession?.client?.auth?.updateUser) {
      ui.cycleConsentError =
        'Não foi possível acessar a conta para registrar o consentimento. Atualize a página e tente novamente.';
      render();
      return;
    }
    ui.cycleConsentBusy = true;
    ui.cycleConsentError = '';
    render();
    let consentRecorded = false;
    try {
      if (!(await Persist.flush())) {
        throw new Error('Sincronize as alterações da conta antes de abrir Ciclo.');
      }
      const { data, error } = await accountSession.client.auth.updateUser({
        data: createCycleDataConsentMetadata(),
      });
      if (error) throw error;
      if (!data?.user || data.user.id !== accountSession.user?.id || !hasCurrentCycleDataConsent(data.user)) {
        throw new Error('O provedor não confirmou o consentimento para dados de Ciclo.');
      }
      accountSession.user = data.user;
      consentRecorded = true;
      await recordLegalConsentEvents(accountSession.client, [
        { documentType: 'cycle', documentVersion: CYCLE_DATA_CONSENT_VERSION, action: 'accepted' },
      ]);
      await loadAccountData();
    } catch (error) {
      console.error('Aurora: não foi possível registrar o consentimento para dados de Ciclo.', error);
      ui.cycleConsentError = consentRecorded
        ? 'Seu consentimento foi registrado, mas os dados de Ciclo não puderam ser carregados. Atualize a página para tentar novamente.'
        : 'Não foi possível registrar seu consentimento. Seus dados não foram alterados; confira a conexão e tente novamente.';
    } finally {
      ui.cycleConsentBusy = false;
      render();
      if (consentRecorded) requestAnimationFrame(() => window.scrollTo(0, 0));
    }
  },
  'account-delete': deleteAccountFromSettings,
  'dlg-account-email': async (form, data) => {
    const email = String(data.get('email') || '')
      .trim()
      .toLowerCase();
    const submit = document.querySelector('#dlg button[form="dlgform"]');
    const message = form.querySelector('[data-email-change-message]');
    const showError = (text) => {
      if (message) {
        message.textContent = text;
        message.hidden = false;
      }
      if (submit) submit.disabled = false;
    };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showError('Digite um e-mail válido.');
    if (!accountSession?.client?.auth?.updateUser) return showError('Entre na conta para trocar o e-mail.');
    if (submit) submit.disabled = true;
    try {
      const { requestEmailChange } = await import('../services/account-client.js');
      const { error } = await requestEmailChange(accountSession.client, email);
      if (error) throw error;
      ui.dlg = null;
      render();
      toast(
        'Enviamos um link de confirmação para o novo e-mail. A troca vale depois que você confirmar por lá.',
        'success',
      );
    } catch (error) {
      console.error('Aurora: não foi possível pedir a troca de e-mail.', error);
      showError('Não deu para pedir a troca agora. Confira o e-mail e tente novamente.');
    }
  },
  'water-add': (f, d) => {
    const habit = f.dataset.id ? S.habits.find((item) => item.id === f.dataset.id) : null;
    if (f.dataset.id && (!habit || !isWaterHabit(habit) || habit.status !== 'active')) {
      return toast('Este hábito de água não está disponível para registro.', 'info');
    }
    const amount = parseWaterMl(d.get('amount'));
    if (amount === null) return fieldError('Informe um volume inteiro entre 1 e 10.000 mL.', '[name="amount"]');
    ui.waterOther = false;
    recordWaterEntry(amount, habit);
  },
  'settings-save': saveSettingsDraft,
  'settings-profile': saveProfileDraft,
  ...CYCLE_FORMS,
  ...TASK_FORMS,
  ...HABIT_FORMS,
  ...SHARED_LIST_FORMS,
};
export const SETTINGS_INPUT_CHANGES = new Set(['home-message']);

// Salvar sem trocar a tela debaixo do dedo (campos de texto salvam ao sair do campo)
const flushDirty = () => {
  if (ui.dirty) {
    ui.dirty = false;
    clearTimeout(ui.dirtyT);
    render();
  }
};

export function registerForms() {
  registerHomeQuickWater((amount, options) =>
    recordWaterEntry(
      amount,
      S.habits.find((habit) => isWaterHabit(habit) && habit.status === 'active'),
      options,
    ),
  );
  document.addEventListener('click', () => setTimeout(flushDirty, 0));
}
