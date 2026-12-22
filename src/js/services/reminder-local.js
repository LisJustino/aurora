// Lembretes dentro dos apps de Android e iPhone: o próprio celular guarda e mostra os avisos, sem servidor.
import { LocalNotifications } from '@capacitor/local-notifications';

const CHANNEL = 'lembretes';
const TEST_ID = 9999;
const TEST_DELAY_MS = 5000;
// O iPhone guarda no máximo 64 avisos por app; os mais próximos entram primeiro.
const MAX_SCHEDULED = 60;

let permission = 'prompt';
export const nativeReminderPermission = () => permission;

export async function checkNativeReminders() {
  permission = (await LocalNotifications.checkPermissions()).display;
  return permission;
}
export async function askNativeReminders() {
  permission = (await LocalNotifications.requestPermissions()).display;
  return permission;
}

const toNotification = (id, { title, body, url }, at) => ({
  id,
  title,
  body,
  channelId: CHANNEL,
  schedule: { at, allowWhileIdle: true },
  extra: { url },
});

async function cancelScheduled() {
  const { notifications } = await LocalNotifications.getPending();
  const old = notifications.filter(({ id }) => id !== TEST_ID).map(({ id }) => ({ id }));
  if (old.length) await LocalNotifications.cancel({ notifications: old });
}

// Uma troca por vez: duas gravações seguidas não podem misturar a agenda velha com a nova.
let queue = Promise.resolve();
const inOrder = (work) => {
  const result = queue.then(work);
  queue = result.catch(() => {});
  return result;
};

export function replaceNativeReminders(items) {
  return inOrder(async () => {
    await cancelScheduled();
    const next = items
      .filter((item) => Date.parse(item.fire_at) > Date.now())
      .slice(0, MAX_SCHEDULED)
      .map((item, index) => toNotification(index + 1, item, new Date(item.fire_at)));
    if (next.length) await LocalNotifications.schedule({ notifications: next });
  });
}
export const clearNativeReminders = () => inOrder(cancelScheduled);

export const testNativeReminder = () =>
  LocalNotifications.schedule({
    notifications: [
      toNotification(
        TEST_ID,
        { title: 'Os lembretes estão funcionando', body: 'É assim que o Aurora avisa.', url: '/inicio' },
        new Date(Date.now() + TEST_DELAY_MS),
      ),
    ],
  });

export async function startNativeReminders(openPath, platform) {
  await LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
    const url = notification?.extra?.url;
    if (typeof url === 'string' && /^\/[a-z]/.test(url)) openPath(url);
  });
  if (platform === 'android') {
    await LocalNotifications.createChannel({ id: CHANNEL, name: 'Lembretes', importance: 3 });
  }
}
