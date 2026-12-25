import { isNativeApp } from '../utils/platform.js';

let prompt = null;

/** O Android avisa uma vez só, cedo, que o app pode ser instalado. */
export function listenForInstall() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    prompt = event;
  });
  window.addEventListener('appinstalled', () => (prompt = null));
}

const isInstalled = () => navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;

export const canInstall = () => !isNativeApp() && !isInstalled();

export const hasInstallPrompt = () => Boolean(prompt);

export const isApplePhone = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** A janela do navegador só abre uma vez para cada aviso. */
export async function install() {
  const event = prompt;
  prompt = null;
  await event?.prompt();
}
