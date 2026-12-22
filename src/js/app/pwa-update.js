import { $ } from '../utils/dom.js';
import { isNativeApp } from '../utils/platform.js';
import { reminderDeviceOwner } from '../services/reminder-device.js';
import { confirmInDialog } from './dialogs.js';
import { Persist } from './persistence.js';
import { toast } from './samples-backup.js';
import {
  pwaApplying,
  pwaRegistration,
  pwaReloading,
  pwaSupportPromise,
  setPwaApplying,
  setPwaReloading,
  setPwaRegistration,
  setPwaSupportPromise,
  setPwaUpdateAutoBlocked,
  settingsDraftDirty,
  ui,
} from './state.js';

export function hasUnsavedPwaChanges() {
  return settingsDraftDirty() || Boolean(ui.profileDraft) || Boolean(ui.dlg) || ui.persistFailed.size > 0;
}
export function renderPwaUpdateNotice() {
  let notice = $('#pwa-update-notice');
  if (!ui.pwaUpdateAvailable || ui.pwaUpdateDismissed || ui.dlg) {
    notice?.remove();
    return;
  }
  if (notice) return;
  notice = document.createElement('section');
  notice.id = 'pwa-update-notice';
  notice.className = 'pwa-update-notice';
  notice.setAttribute('role', 'status');
  notice.setAttribute('aria-label', 'Atualização do Aurora disponível');
  const message = document.createElement('p');
  message.textContent = 'Nova versão disponível. Atualize quando terminar o que estiver fazendo.';
  const actions = document.createElement('div');
  actions.className = 'pwa-update-actions';
  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.className = 'btn back';
  dismiss.dataset.action = 'pwa-update-dismiss';
  dismiss.textContent = 'Agora não';
  const apply = document.createElement('button');
  apply.type = 'button';
  apply.className = 'btn primary';
  apply.dataset.action = 'pwa-update-apply';
  apply.textContent = 'Atualizar';
  actions.append(dismiss, apply);
  notice.append(message, actions);
  document.body.append(notice);
}
export function pageWasReloaded() {
  try {
    return performance.getEntriesByType('navigation')[0]?.type === 'reload';
  } catch {
    return false;
  }
}
function watchPwaRegistration(registration) {
  setPwaRegistration(registration);
  let announcedWorker = null;
  const announceWaitingWorker = () => {
    const waiting = registration.waiting;
    if (!waiting || !navigator.serviceWorker.controller || waiting === announcedWorker) return;
    announcedWorker = waiting;
    ui.pwaUpdateAvailable = true;
    ui.pwaUpdateDismissed = false;
    setPwaUpdateAutoBlocked(false);
    renderPwaUpdateNotice();
    // Uma página que acabou de ser recarregada não recarrega de novo sozinha: assim uma atualização nunca vira um
    // laço de recarregar. Nesse caso fica só o aviso de nova versão, com o botão Atualizar.
    if (!pageWasReloaded()) void applyPwaUpdate({ automatic: true });
  };
  registration.addEventListener('updatefound', () => {
    const installing = registration.installing;
    installing?.addEventListener('statechange', () => {
      if (installing.state === 'installed') announceWaitingWorker();
    });
  });
  announceWaitingWorker();
  const checkForUpdate = () => {
    if (document.visibilityState !== 'hidden') {
      void registration.update().catch((error) => {
        console.warn('O Aurora não conseguiu verificar se há uma atualização disponível.', error);
      });
    }
  };
  window.addEventListener('focus', checkForUpdate);
  document.addEventListener('visibilitychange', checkForUpdate);
}
export function registerPwaSupport() {
  if (
    !import.meta.env.PROD ||
    import.meta.env.VITE_PWA_ENABLED === 'false' ||
    isNativeApp() ||
    !('serviceWorker' in navigator)
  )
    return Promise.resolve(null);
  if (!pwaSupportPromise) {
    setPwaSupportPromise(
      (async () => {
        try {
          const registration = await navigator.serviceWorker.register('/service-worker.js');
          // Inscrição de avisos de versões antigas, que ninguém ligou neste aparelho: desfaz.
          if (!reminderDeviceOwner())
            void registration.pushManager
              ?.getSubscription()
              .then((subscription) => subscription?.unsubscribe())
              .catch(() => {});
          watchPwaRegistration(registration);
          await navigator.serviceWorker.ready;
          return registration;
        } catch (error) {
          setPwaSupportPromise(null);
          console.error('O Aurora não conseguiu iniciar o suporte offline.', error);
          return null;
        }
      })(),
    );
  }
  return pwaSupportPromise;
}
export async function applyPwaUpdate({ automatic = false } = {}) {
  if (pwaReloading || pwaApplying) return;
  if (!automatic) setPwaUpdateAutoBlocked(false);
  const waiting = pwaRegistration?.waiting;
  if (!waiting) {
    ui.pwaUpdateAvailable = false;
    renderPwaUpdateNotice();
    if (!automatic) toast('Não há uma atualização aguardando. Tente recarregar o app mais tarde.', 'info');
    return;
  }
  if (hasUnsavedPwaChanges()) {
    if (automatic) return;
    if (
      !(await confirmInDialog(
        'Há alterações que ainda não foram salvas. Aplicar a atualização pode descartá-las. Deseja continuar?',
      ))
    )
      return;
  }
  setPwaApplying(true);
  try {
    if (Persist.store && !(await Persist.flush())) {
      setPwaUpdateAutoBlocked(true);
      toast('A atualização foi adiada porque não foi possível confirmar os dados salvos. Tente novamente.', 'error');
      return;
    }
    setPwaReloading(true);
    const button = $('[data-action="pwa-update-apply"]');
    if (button) {
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
    }
    navigator.serviceWorker.addEventListener(
      'controllerchange',
      () => {
        window.location.reload();
      },
      { once: true },
    );
    waiting.postMessage({ type: 'SKIP_WAITING' });
  } finally {
    setPwaApplying(false);
  }
}
