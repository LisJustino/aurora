// Envio dos lembretes que venceram (chamado pelo banco, a cada minuto, quando há algum).
import { generateVapidKeys, sendWebPush } from './web-push.js';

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
async function sendToSubscriptions(rows, message, ctx) {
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

// ctx: { db (service role), cron, keys, subject, fetchImpl, now }. Inscrever o aparelho e montar a agenda
// ficam no banco (register_reminder_device, sync_reminders); aqui só sai o envio.
export async function handleTaskReminders(body, ctx) {
  if (!ctx.cron) return { status: 401, body: { error: 'unauthorized' } };
  if (body?.action !== 'dispatch-reminders') return { status: 400, body: { error: 'unknown-action' } };
  const { data, error } = await ctx.db.rpc('claim_due_reminders');
  if (error) return { status: 503, body: { error: 'unavailable' } };
  let sent = 0;
  for (const row of data || []) {
    const message = { title: row.title, body: row.body, url: row.url, tag: row.key };
    sent += (await sendToSubscriptions([row], message, ctx)).sent;
  }
  return {
    status: 200,
    body: { sent, reminders: new Set((data || []).map((row) => `${row.user_id}|${row.key}`)).size },
  };
}
