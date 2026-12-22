import { cycleStats } from '../features/cycle/calculations.js';
import { habitDayOverview } from '../features/habits/model.js';
import {
  BILLS_TIMES,
  buildReminderPlan,
  HABITS_TIMES,
  hourLabel,
  REMINDER_KINDS,
  TASKS_BEFORE,
} from '../features/reminders/plan.js';
import { hasCurrentCycleDataConsent } from '../services/cycle-consent.js';
import {
  refreshReminderDevice,
  reminderDeviceState,
  turnOffReminderDevice,
  turnOnReminderDevice,
} from '../services/reminder-device.js';
import {
  checkNativeReminders,
  replaceNativeReminders,
  startNativeReminders,
  testNativeReminder,
} from '../services/reminder-local.js';
import { addDays, today } from '../utils/dates.js';
import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { isNativeApp, platformName } from '../utils/platform.js';
import {
  accountSession,
  plannedTasks,
  requestRender,
  S,
  settingsView,
  showToast,
  ui,
  updateSettingsDraft,
} from './state.js';

// Lembretes: tela dos Ajustes, liga e desliga deste aparelho e envio da agenda para o banco.
const BILLS_AHEAD_DAYS = 31;
const SYNC_DELAY_MS = 1500;

// O que vem de outras telas chega na abertura do app (startup.js), para não fechar ciclo de imports.
let app = {};
export function registerReminders(hooks) {
  app = hooks;
}
const areaOn = (area) => app.areaOn(area);

const userId = () => accountSession?.user?.id || '';
const cycleAllowed = () => areaOn('cycle') && hasCurrentCycleDataConsent(accountSession?.user);
const beforeLabel = (minutes) =>
  minutes === 0 ? 'Na hora' : minutes === 60 ? '1 hora antes' : `${minutes} minutos antes`;

// Na demonstração não há conta nem aviso de verdade: a tela só mostra como fica.
function deviceState() {
  if (ui.preview) return S.settings.prefs.reminders.on ? 'on' : 'off';
  const state = reminderDeviceState(userId());
  return state === 'on' && !settingsView().prefs.reminders.on ? 'off' : state;
}

const OFF_NOTES = {
  install:
    'Para receber lembretes no iPhone, abra o Aurora no Safari, toque em Compartilhar e em Adicionar à Tela de Início. Depois volte aqui pelo ícone.',
  blocked:
    'Os avisos do Aurora estão bloqueados neste aparelho. Libere nas configurações do navegador ou do celular e volte aqui.',
  unsupported:
    'Este navegador não recebe lembretes. No celular, abra o Aurora pelo Chrome ou, no iPhone, pela Tela de Início.',
};

function timeField(key, label, options, value) {
  return h`<label class="reminder-time"><span>${label}</span><select data-change="reminders-time" data-k="${key}">${options.map(
    ([option, text]) => h`<option value="${option}" ${option === value ? raw('selected') : ''}>${text}</option>`,
  )}</select></label>`;
}

export function remindersSettings() {
  const prefs = settingsView().prefs.reminders;
  const state = deviceState();
  const on = state === 'on';
  const option = (key, label, description) =>
    app.accessibilityOption(`settings-reminders-${key}`, `reminders-${key}`, label, description, prefs[key]);
  const main = OFF_NOTES[state]
    ? h`<p class="reminder-note" role="note">${OFF_NOTES[state]}</p>`
    : h`<div class="accessibility-options accessibility-settings-options">
        ${app.accessibilityOption('settings-reminders-on', 'reminders-on', 'Lembretes neste aparelho', ui.remindersBusy ? 'Um instante…' : on ? 'Ligados' : 'Desligados', on)}
      </div>`;
  if (!on) {
    return h`<section class="card settings-section-card reminders-settings" aria-label="Lembretes neste aparelho">${main}</section>
      <p class="small muted reminder-hint">O Aurora só avisa se você ligar. Você escolhe o quê e a que horas.</p>`;
  }
  const times = [
    prefs.bills
      ? timeField(
          'billsAt',
          'Contas',
          BILLS_TIMES.map((time) => [time, `às ${hourLabel(time)}`]),
          prefs.billsAt,
        )
      : '',
    prefs.tasks
      ? timeField(
          'tasksBefore',
          'Tarefas',
          TASKS_BEFORE.map((minutes) => [minutes, beforeLabel(minutes)]),
          prefs.tasksBefore,
        )
      : '',
    prefs.habits
      ? timeField(
          'habitsAt',
          'Hábitos',
          HABITS_TIMES.map((time) => [time, `às ${hourLabel(time)}`]),
          prefs.habitsAt,
        )
      : '',
  ].filter(Boolean);
  return h`<section class="card settings-section-card reminders-settings" aria-label="Lembretes neste aparelho">${main}</section>
    <section class="card settings-section-card reminders-settings" aria-label="O que avisar">
      <div class="accessibility-options accessibility-settings-options">
        ${areaOn('finances') ? option('bills', 'Contas a vencer', `Um dia antes, às ${hourLabel(prefs.billsAt)}`) : ''}
        ${option('tasks', 'Tarefas com hora', beforeLabel(prefs.tasksBefore))}
        ${areaOn('habits') ? option('habits', 'Hábitos do dia', `Às ${hourLabel(prefs.habitsAt)}, só se faltar algum`) : ''}
        ${ui.preview || cycleAllowed() ? option('cycle', 'Ciclo', 'Um dia antes da previsão') : ''}
      </div>
    </section>
    ${times.length ? h`<section class="card settings-section-card reminders-settings" aria-label="Horários">${times}</section>` : ''}
    <section class="card settings-section-card reminders-settings" aria-label="Privacidade e silêncio">
      <div class="accessibility-options accessibility-settings-options">
        ${option('quiet', 'Não avisar à noite', 'Das 22h às 7h')}
        ${option('hide', 'Esconder detalhes', 'Sem valores nem nomes na tela bloqueada')}
      </div>
    </section>
    <p class="small muted reminder-hint">No máximo 3 avisos por dia.</p>
    <button type="button" class="btn ghost reminder-test" data-action="reminders-test">Enviar um lembrete de teste</button>`;
}

export const remindersLink = () => h`<section class="card settings-section-card reminders-link-card">
    <button type="button" class="reminders-link" data-action="settings-section" data-settings-tab="lembretes"><span
      class="grow"><b>Lembretes</b><small>${deviceState() === 'on' ? 'Ligados neste aparelho' : 'Desligados neste aparelho'}</small></span>${icon('chevRight', 16)}</button>
  </section>`;

function currentPlan() {
  const settings = S.settings.prefs.reminders;
  const day = today();
  const bills = settings.bills && areaOn('finances') ? app.upcomingDueItems(addDays(day, BILLS_AHEAD_DAYS)) : [];
  const stats = settings.cycle && cycleAllowed() ? cycleStats(S.cycleLog, S.cycle, day) : null;
  return buildReminderPlan({
    settings,
    now: new Date(),
    bills,
    tasks: plannedTasks(),
    habitsMissing: (target) => {
      if (!areaOn('habits')) return 0;
      const overview = habitDayOverview(S.habits, target);
      return Math.max(0, overview.planned - overview.completed);
    },
    nextPeriod: stats?.next || null,
    cycleDiscreet: S.settings.prefs.cycleDiscreet === true,
    formatMoney: app.brl,
  });
}

let syncTimer = null;
let lastSynced = '';
let lastScheduled = '';
// Nos apps, a agenda fica no próprio celular e funciona sem internet.
async function scheduleOnPhone(items, signature) {
  if (!isNativeApp() || deviceState() !== 'on' || signature === lastScheduled) return;
  try {
    await replaceNativeReminders(items);
    lastScheduled = signature;
  } catch (error) {
    console.warn('Aurora: os lembretes não foram agendados neste celular.', error);
  }
}
async function syncReminders() {
  if (ui.preview || !userId() || !S.settings.prefs.reminders.on) return;
  const items = currentPlan();
  const signature = JSON.stringify(items);
  await scheduleOnPhone(items, signature);
  if (navigator.onLine === false) return;
  if (signature === lastSynced) return;
  const { error } = await accountSession.client.rpc('sync_reminders', { p_items: items });
  if (error) {
    // A próxima gravação ou abertura tenta de novo.
    console.warn('Aurora: a agenda de lembretes não foi atualizada.', error);
    return;
  }
  lastSynced = signature;
}
function scheduleSync(delay = SYNC_DELAY_MS) {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => void syncReminders(), delay);
}

export async function startReminders() {
  if (!userId()) return;
  // Cada gravação confirmada refaz a agenda: conta paga ou hábito marcado sai dos avisos.
  window.addEventListener('aurora:saved', () => scheduleSync());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    scheduleSync();
    // A permissão pode ter mudado nas configurações do celular.
    if (isNativeApp()) void checkNativeReminders().then(requestRender, () => {});
  });
  // Toque no aviso com o Aurora já aberto: vai para a tela certa.
  navigator.serviceWorker?.addEventListener('message', (event) => {
    if (event.data?.type === 'AURORA_OPEN' && /^\/[a-z]/.test(event.data.url)) app.openPath(event.data.url);
  });
  try {
    if (isNativeApp()) await startNativeReminders(app.openPath, platformName());
    const registration = await app.registerPwaSupport();
    await refreshReminderDevice({ client: accountSession.client, userId: userId(), registration });
  } catch (error) {
    console.warn('Aurora: não foi possível renovar os avisos deste aparelho.', error);
  }
  scheduleSync();
}

// Ao sair da conta, este aparelho (ou todos) para de receber avisos.
export async function stopReminders({ everywhere = false } = {}) {
  clearTimeout(syncTimer);
  if (!accountSession?.client || !S.settings.prefs.reminders?.on) return;
  await turnOffReminderDevice({
    client: accountSession.client,
    registration: await app.registerPwaSupport(),
    all: everywhere,
  });
}

const setReminders = (change) =>
  updateSettingsDraft((settings) => {
    settings.prefs.reminders = { ...settings.prefs.reminders, ...change };
  });
const keepFocus = (el) => el.id && document.getElementById(el.id)?.focus({ preventScroll: true });

async function toggleDevice(el) {
  if (ui.remindersBusy) return;
  const turningOn = deviceState() !== 'on';
  if (ui.preview) {
    setReminders({ on: turningOn });
    keepFocus(el);
    return;
  }
  const { client } = accountSession;
  ui.remindersBusy = true;
  try {
    if (turningOn) {
      const result = await turnOnReminderDevice({ client, userId: userId(), getRegistration: app.registerPwaSupport });
      if (result === 'on') {
        lastSynced = '';
        lastScheduled = '';
        if (S.settings.prefs.reminders.on) scheduleSync(0);
        else setReminders({ on: true });
      } else if (result === 'unsupported') showToast('Este navegador não conseguiu ligar os lembretes.', 'info');
      else if (result === 'dismissed') showToast('Os lembretes continuam desligados.', 'info');
    } else {
      const remaining = await turnOffReminderDevice({ client, registration: await app.registerPwaSupport() });
      // Só desliga na conta quando nenhum outro aparelho recebe.
      if (remaining === 0) setReminders({ on: false });
    }
  } catch (error) {
    console.error('Aurora: não foi possível mudar os lembretes deste aparelho.', error);
    showToast('Não foi possível mudar os lembretes agora. Tente de novo em um minuto.', 'error');
  } finally {
    ui.remindersBusy = false;
    requestRender();
    keepFocus(el);
  }
}

const toggle = (key) => (el) => {
  setReminders({ [key]: !settingsView().prefs.reminders[key] });
  keepFocus(el);
};
export const REMINDER_ACTIONS = {
  'reminders-on': (el) => void toggleDevice(el),
  ...Object.fromEntries([...REMINDER_KINDS, 'quiet', 'hide'].map((key) => [`reminders-${key}`, toggle(key)])),
  'reminders-test': async () => {
    if (ui.preview) return showToast('Na demonstração, nenhum aviso é enviado.', 'info');
    if (isNativeApp()) {
      try {
        await testNativeReminder();
        showToast('Pronto. O lembrete chega em alguns segundos.', 'success');
      } catch (error) {
        console.error('Aurora: não foi possível criar o lembrete de teste.', error);
        showToast('Não foi possível enviar agora. Tente de novo em um minuto.', 'error');
      }
      return;
    }
    const { error } = await accountSession.client.rpc('send_test_reminder');
    showToast(
      error
        ? 'Não foi possível enviar agora. Tente de novo em um minuto.'
        : 'Pronto. O lembrete chega em até um minuto.',
      error ? 'error' : 'success',
    );
  },
};
export const REMINDER_CHANGES = {
  'reminders-time': (el) => {
    const key = el.dataset.k;
    setReminders({ [key]: key === 'tasksBefore' ? Number(el.value) : el.value });
  },
};
