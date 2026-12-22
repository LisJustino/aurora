import { createClient } from 'npm:@supabase/supabase-js@2';
import { handleTaskReminders, loadVapidKeys } from './logic.js';
import { importVapidKeys } from './web-push.js';

const SUBJECT = 'mailto:contato@aurora-rotinas.com.br';

const jsonResponse = (body, status) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

let keysPromise = null;

// Só o banco chama esta função, com a senha guardada no Vault. O app fala direto com o banco.
Deno.serve(async (request) => {
  if (request.method !== 'POST') return jsonResponse({ error: 'method-not-allowed' }, 405);
  const secret = request.headers.get('x-cron-secret') || '';
  if (!secret) return jsonResponse({ error: 'unauthorized' }, 401);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    console.error('task-reminders: required secrets are not configured.');
    return jsonResponse({ error: 'service-unavailable' }, 503);
  }
  const db = createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: cron } = await db.rpc('task_reminders_cron_ok', { p_secret: secret });
  if (cron !== true) return jsonResponse({ error: 'unauthorized' }, 401);

  let body = null;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'invalid-body' }, 400);
  }

  keysPromise ||= loadVapidKeys(db, {
    publicKey: Deno.env.get('VAPID_PUBLIC_KEY'),
    privateKey: Deno.env.get('VAPID_PRIVATE_KEY'),
  }).then(importVapidKeys);
  let keys = null;
  try {
    keys = await keysPromise;
  } catch {
    keysPromise = null;
    console.error('task-reminders: VAPID keys are unavailable.');
    return jsonResponse({ error: 'service-unavailable' }, 503);
  }
  const result = await handleTaskReminders(body, {
    db,
    cron: true,
    keys,
    subject: SUBJECT,
    fetchImpl: fetch,
    now: Date.now(),
  });
  return jsonResponse(result.body, result.status);
});
