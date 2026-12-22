// Avisos deste aparelho: permissão, inscrição no navegador e conversa com o banco.
import { isNativeApp } from '../utils/platform.js';
import {
  askNativeReminders,
  checkNativeReminders,
  clearNativeReminders,
  nativeReminderPermission,
} from './reminder-local.js';

const DEVICE_KEY = 'aurora-reminders-device';

const readOwner = () => {
  try {
    return localStorage.getItem(DEVICE_KEY) || '';
  } catch {
    return '';
  }
};
const writeOwner = (userId) => {
  try {
    if (userId) localStorage.setItem(DEVICE_KEY, userId);
    else localStorage.removeItem(DEVICE_KEY);
  } catch {
    // Sem armazenamento local, a inscrição ainda vale até a próxima abertura.
  }
};
export const reminderDeviceOwner = readOwner;

const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isInstalled = () =>
  navigator.standalone === true || Boolean(window.matchMedia?.('(display-mode: standalone)').matches);

// 'on' | 'off' | 'blocked' (negado no aparelho) | 'install' (iPhone fora da Tela de Início) | 'unsupported'
export function reminderDeviceState(userId) {
  if (typeof window === 'undefined') return 'unsupported';
  if (isNativeApp()) {
    if (nativeReminderPermission() === 'denied') return 'blocked';
    return userId && readOwner() === userId && nativeReminderPermission() === 'granted' ? 'on' : 'off';
  }
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (!supported) return isIos() && !isInstalled() ? 'install' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return userId && readOwner() === userId && Notification.permission === 'granted' ? 'on' : 'off';
}

const keyBytes = (value) => {
  const base = value.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base.padEnd(Math.ceil(base.length / 4) * 4, '=')), (char) => char.charCodeAt(0));
};

async function rpc(client, name, params) {
  const { data, error } = await client.rpc(name, params);
  if (error) throw error;
  return data;
}

async function register(client, registration) {
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    const key = await rpc(client, 'reminder_public_key');
    if (!key) throw new Error('A chave dos avisos ainda não está pronta.');
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(key),
    });
  }
  const { endpoint, keys } = subscription.toJSON();
  await rpc(client, 'register_reminder_device', {
    p_endpoint: endpoint,
    p_p256dh: keys.p256dh,
    p_auth: keys.auth,
    p_time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo',
  });
}

// Chamar direto do toque: o iPhone só mostra o pedido de permissão assim.
export async function turnOnReminderDevice({ client, userId, getRegistration }) {
  if (isNativeApp()) {
    const answer = await askNativeReminders();
    if (answer !== 'granted') return answer === 'denied' ? 'blocked' : 'dismissed';
    writeOwner(userId);
    return 'on';
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'dismissed';
  const registration = await getRegistration();
  if (!registration) return 'unsupported';
  // Uma inscrição antiga pode ter sido feita com outra chave: começa do zero.
  await (await registration.pushManager.getSubscription())?.unsubscribe();
  await register(client, registration);
  writeOwner(userId);
  return 'on';
}

// Ao abrir: renova o endereço deste aparelho; se a permissão saiu, esquece.
export async function refreshReminderDevice({ client, userId, registration }) {
  if (isNativeApp()) {
    const permission = await checkNativeReminders();
    if (!readOwner()) return false;
    if (readOwner() === userId && permission === 'granted') return true;
    await turnOffReminderDevice({ client });
    return false;
  }
  if (!registration?.pushManager || !readOwner()) return false;
  if (readOwner() !== userId || Notification.permission !== 'granted') {
    await turnOffReminderDevice({ client, registration });
    return false;
  }
  await register(client, registration);
  return true;
}

// Devolve quantos aparelhos da conta ainda recebem avisos (null se o banco não respondeu).
export async function turnOffReminderDevice({ client, registration, all = false }) {
  if (!all && !readOwner()) return null;
  if (isNativeApp()) {
    await clearNativeReminders();
    writeOwner('');
    // Sair de todos os aparelhos também solta os navegadores que recebem avisos desta conta.
    if (all) await rpc(client, 'forget_reminder_device', { p_endpoint: null }).catch(() => {});
    return null;
  }
  let remaining = null;
  try {
    const subscription = await registration?.pushManager?.getSubscription();
    if (all || subscription) {
      remaining = await rpc(client, 'forget_reminder_device', { p_endpoint: all ? null : subscription.endpoint });
    }
    await subscription?.unsubscribe();
  } catch (error) {
    // O endereço desfeito no navegador já não recebe nada; o servidor o tira na próxima tentativa.
    console.warn('Aurora: não foi possível confirmar a saída dos avisos.', error);
    await (await registration?.pushManager?.getSubscription())?.unsubscribe().catch(() => {});
  }
  writeOwner('');
  return remaining;
}
