// Avisos de tarefa no celular (Web Push). O aparelho só guarda a inscrição de avisos do próprio navegador;
// a inscrição vai para a conta, e é o servidor que manda o aviso na hora marcada.
const FUNCTION_NAME = 'task-reminders';

const base64UrlToBytes = (value) => {
  const padded = `${value}${'='.repeat((4 - (value.length % 4)) % 4)}`.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
};

export function pushEnvironment(win = globalThis) {
  const nav = win.navigator || {};
  const ua = String(nav.userAgent || '');
  const isIos = /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && Number(nav.maxTouchPoints) > 1);
  const standalone = nav.standalone === true || Boolean(win.matchMedia?.('(display-mode: standalone)')?.matches);
  const hasPush = 'serviceWorker' in nav && 'PushManager' in win && 'Notification' in win;
  return { isIos, standalone, hasPush, permission: hasPush ? win.Notification.permission : 'default' };
}

async function invoke(client, body) {
  const { data, error } = await client.functions.invoke(FUNCTION_NAME, { body });
  if (error) throw error;
  return data || {};
}

export async function currentPushSubscription(win = globalThis) {
  if (!pushEnvironment(win).hasPush) return null;
  const registration = await win.navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager?.getSubscription()) || null;
}

// Pede a permissão (precisa vir de um toque da pessoa) e inscreve este aparelho na conta.
// Devolve 'on', 'denied', 'install', 'unsupported' ou 'error'.
export async function enablePushOnThisDevice(client, win = globalThis) {
  const env = pushEnvironment(win);
  if (env.isIos && !env.standalone) return 'install';
  if (!env.hasPush) return 'unsupported';
  // A pergunta precisa sair antes de qualquer espera, senão o Safari não mostra.
  const permission = await win.Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'error';
  try {
    const registration = await win.navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const { publicKey } = await invoke(client, { action: 'key' });
      if (!publicKey) return 'error';
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: base64UrlToBytes(publicKey),
      });
    }
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';
    await invoke(client, { action: 'subscribe', subscription: subscription.toJSON(), timeZone });
    return 'on';
  } catch (error) {
    console.error('Aurora: não foi possível ligar os avisos neste aparelho.', error);
    return 'error';
  }
}

export async function disablePushOnThisDevice(client, win = globalThis) {
  const subscription = await currentPushSubscription(win);
  if (!subscription) return true;
  try {
    await invoke(client, { action: 'unsubscribe', endpoint: subscription.endpoint });
  } catch (error) {
    console.error('Aurora: não foi possível tirar este aparelho da conta.', error);
  }
  return subscription.unsubscribe();
}

// Manda um aviso de teste para os aparelhos da conta.
export async function sendTestPush(client) {
  const data = await invoke(client, { action: 'test' });
  return Number(data.sent) || 0;
}

// Pomodoro: marca na conta a hora em que a rodada acaba, para o aviso chegar com a tela bloqueada.
// kind 'focus' = o foco acaba (hora da pausa); 'break' = a pausa acaba.
export async function schedulePomodoroAlert(client, { fireAt, kind }) {
  await invoke(client, { action: 'pomodoro-schedule', fireAt, kind });
}

export async function cancelPomodoroAlert(client) {
  await invoke(client, { action: 'pomodoro-cancel' });
}
