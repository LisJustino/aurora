// Lembretes de tarefa: inscrever o aparelho, tirar, testar e mandar os avisos que venceram (chamado pelo banco).
import { generateVapidKeys, sendWebPush } from './web-push.js';

const MAX_SUBSCRIPTIONS = 10;

// Chaves VAPID: das variáveis da função, se existirem; senão da tabela, criando o par na primeira vez.
export async function loadVapidKeys(db, env = {}, generate = generateVapidKeys) {
  if (env.publicKey && env.privateKey) return { publicKey: env.publicKey, privateKey: env.privateKey };
  const read = async () => {
    const { data, error } = await db
      .from('push_server_keys')
      .select('public_key, private_key')
      .eq('id', 1)
      .maybeSingle();
    if (error) throw new Error('keys-unavailable');
    return data ? { publicKey: data.public_key, privateKey: data.private_key } : null;
  };
  const existing = await read();
  if (existing) return existing;
  const fresh = await generate();
  await db
    .from('push_server_keys')
    .upsert(
      { id: 1, public_key: fresh.publicKey, private_key: fresh.privateKey },
      { onConflict: 'id', ignoreDuplicates: true },
    );
  return (await read()) || fresh;
}
const isTimeZone = (value) => {
  if (typeof value !== 'string' || !value || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

export function readSubscription(input) {
  const endpoint = typeof input?.endpoint === 'string' ? input.endpoint : '';
  const p256dh = typeof input?.keys?.p256dh === 'string' ? input.keys.p256dh : '';
  const auth = typeof input?.keys?.auth === 'string' ? input.keys.auth : '';
  let url = null;
  try {
    url = new URL(endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || endpoint.length > 1000) return null;
  if (!/^[A-Za-z0-9_-]{40,200}$/.test(p256dh) || !/^[A-Za-z0-9_-]{16,64}$/.test(auth)) return null;
  return { endpoint, p256dh, auth };
}

// Texto do aviso. remind 0 = na hora; senão diz a hora da tarefa.
export function reminderMessage({ title, planned_time: time, remind_minutes: remind }) {
  const hour = String(time || '').slice(0, 5);
  const when = remind === 0 ? 'Agora' : remind === 1440 ? `Amanhã às ${hour}` : `Às ${hour}`;
  return { title: String(title || 'Tarefa').slice(0, 120), body: `${when} · Aurora` };
}

export async function sendToSubscriptions(rows, message, ctx) {
  let sent = 0;
  const gone = [];
  for (const row of rows) {
    try {
      const status = await sendWebPush(
        { endpoint: row.endpoint, p256dh: row.p256dh, auth: row.auth },
        JSON.stringify(message),
        ctx.keys,
        { subject: ctx.subject, fetchImpl: ctx.fetchImpl, now: ctx.now },
      );
      if (status === 404 || status === 410) gone.push(row.subscription_id ?? row.id);
      else if (status >= 200 && status < 300) sent += 1;
      else console.error('task-reminders: push service answered', status);
    } catch (error) {
      console.error('task-reminders: push failed', error?.message || error);
    }
  }
  if (gone.length) await ctx.db.from('push_subscriptions').delete().in('id', gone);
  return { sent, gone: gone.length };
}

// Fim de uma rodada do Pomodoro: foco acabou (hora da pausa) ou pausa acabou (hora de voltar).
export function pomodoroMessage(kind) {
  return kind === 'break'
    ? { title: 'Pausa terminou', body: 'Hora de voltar ao foco · Aurora', tag: 'aurora-pomodoro', url: '/inicio' }
    : { title: 'Foco terminou', body: 'Hora da pausa · Aurora', tag: 'aurora-pomodoro', url: '/inicio' };
}

const POMODORO_MAX_AHEAD_MS = 4 * 60 * 60 * 1000;

// Hora válida para o aviso: depois de agora (com 5 s de folga) e no máximo 4 horas à frente.
export function readPomodoroAlert(body, now) {
  const kind = body?.kind === 'break' ? 'break' : body?.kind === 'focus' ? 'focus' : '';
  const at = typeof body?.fireAt === 'string' ? Date.parse(body.fireAt) : NaN;
  if (!kind || !Number.isFinite(at) || at < now - 5000 || at > now + POMODORO_MAX_AHEAD_MS) return null;
  return { kind, fire_at: new Date(at).toISOString() };
}

async function dispatchPomodoroAlerts(ctx) {
  const { data, error } = await ctx.db.rpc('due_pomodoro_alerts', { p_now: new Date(ctx.now).toISOString() });
  if (error) return { sent: 0, alerts: 0 };
  let sent = 0;
  const done = new Map();
  for (const row of data || []) {
    const result = await sendToSubscriptions([row], pomodoroMessage(row.kind), ctx);
    sent += result.sent;
    done.set(row.user_id, row.fire_at);
  }
  for (const [userId, fireAt] of done) {
    await ctx.db.from('pomodoro_alerts').delete().eq('user_id', userId).eq('fire_at', fireAt);
  }
  return { sent, alerts: done.size };
}

// ctx: { db (service role), user (ou null), keys, publicKey, subject, fetchImpl, now }
export async function handleTaskReminders(body, ctx) {
  const action = body?.action;
  if (action === 'key') return { status: 200, body: { publicKey: ctx.publicKey } };
  if (action === 'dispatch') {
    if (!ctx.cron) return { status: 401, body: { error: 'unauthorized' } };
    const { data, error } = await ctx.db.rpc('due_task_reminders', { p_now: new Date(ctx.now).toISOString() });
    if (error) return { status: 503, body: { error: 'unavailable' } };
    let sent = 0;
    const done = new Map();
    for (const row of data || []) {
      const result = await sendToSubscriptions(
        [row],
        { ...reminderMessage(row), tag: row.task_id, url: '/planejar?aba=dia' },
        ctx,
      );
      sent += result.sent;
      done.set(`${row.task_id}|${row.remind_at}`, { task_id: row.task_id, remind_at: row.remind_at });
    }
    if (done.size) await ctx.db.from('task_reminder_sends').upsert([...done.values()], { ignoreDuplicates: true });
    return { status: 200, body: { sent, reminders: done.size } };
  }
  if (action === 'dispatch-pomodoro') {
    if (!ctx.cron) return { status: 401, body: { error: 'unauthorized' } };
    const result = await dispatchPomodoroAlerts(ctx);
    return { status: 200, body: { sent: result.sent, pomodoro: result.alerts } };
  }
  if (!ctx.user) return { status: 401, body: { error: 'unauthorized' } };
  if (action === 'subscribe') {
    const subscription = readSubscription(body.subscription);
    if (!subscription) return { status: 400, body: { error: 'invalid-subscription' } };
    const timeZone = isTimeZone(body.timeZone) ? body.timeZone : 'America/Sao_Paulo';
    const { count } = await ctx.db
      .from('push_subscriptions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', ctx.user.id)
      .neq('endpoint', subscription.endpoint);
    if ((count || 0) >= MAX_SUBSCRIPTIONS) {
      const { data: oldest } = await ctx.db
        .from('push_subscriptions')
        .select('id')
        .eq('user_id', ctx.user.id)
        .order('created_at', { ascending: true })
        .limit(1);
      if (oldest?.[0]) await ctx.db.from('push_subscriptions').delete().eq('id', oldest[0].id);
    }
    const { error } = await ctx.db
      .from('push_subscriptions')
      .upsert({ ...subscription, user_id: ctx.user.id, time_zone: timeZone }, { onConflict: 'endpoint' });
    if (error) return { status: 503, body: { error: 'unavailable' } };
    return { status: 200, body: { ok: true } };
  }
  if (action === 'unsubscribe') {
    if (typeof body.endpoint !== 'string') return { status: 400, body: { error: 'invalid-endpoint' } };
    await ctx.db.from('push_subscriptions').delete().eq('user_id', ctx.user.id).eq('endpoint', body.endpoint);
    return { status: 200, body: { ok: true } };
  }
  if (action === 'pomodoro-schedule') {
    const alert = readPomodoroAlert(body, ctx.now);
    if (!alert) return { status: 400, body: { error: 'invalid-alert' } };
    const { error } = await ctx.db
      .from('pomodoro_alerts')
      .upsert({ ...alert, user_id: ctx.user.id }, { onConflict: 'user_id' });
    if (error) return { status: 503, body: { error: 'unavailable' } };
    return { status: 200, body: { ok: true } };
  }
  if (action === 'pomodoro-cancel') {
    await ctx.db.from('pomodoro_alerts').delete().eq('user_id', ctx.user.id);
    return { status: 200, body: { ok: true } };
  }
  if (action === 'test') {
    const { data, error } = await ctx.db
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', ctx.user.id);
    if (error) return { status: 503, body: { error: 'unavailable' } };
    const result = await sendToSubscriptions(
      data || [],
      { title: 'Aurora', body: 'Os avisos estão funcionando neste aparelho.', tag: 'aurora-test', url: '/planejar' },
      ctx,
    );
    return { status: 200, body: result };
  }
  return { status: 400, body: { error: 'unknown-action' } };
}
