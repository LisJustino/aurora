// @ts-check
// O service worker mostra os lembretes e a página sem internet.
import { isNativeApp } from '../utils/platform.js';

/** @type {Promise<ServiceWorkerRegistration | null> | null} */
let registration = null;

export function registerWorker() {
  if (!import.meta.env.PROD || import.meta.env.VITE_PWA_ENABLED === 'false') return Promise.resolve(null);
  if (isNativeApp() || !('serviceWorker' in navigator)) return Promise.resolve(null);
  registration ??= navigator.serviceWorker.register('/service-worker.js').catch((error) => {
    console.warn('aurora: os lembretes e a página sem internet não ficaram prontos.', error);
    return null;
  });
  return registration;
}

/**
 * Toque num lembrete com o app já aberto.
 * @param {(path: string) => void} open
 * @param {AbortSignal} signal
 */
export function onReminderTap(open, signal) {
  navigator.serviceWorker?.addEventListener(
    'message',
    ({ data }) => {
      if (data?.type === 'AURORA_OPEN' && /^\/[a-z]/.test(data.url)) open(data.url);
    },
    { signal },
  );
}
