import { createClient } from 'npm:@supabase/supabase-js@2';
import { parseAllowedOrigins } from '../delete-account/allowed-origins.js';
import { handleTaskReminders, loadVapidKeys } from './logic.js';
import { importVapidKeys } from './web-push.js';

const SUBJECT = 'mailto:contato@aurora-rotinas.com.br';

const corsHeaders = (origin) => ({
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '600',
  Vary: 'Origin',
});

function jsonResponse(body, status, origin) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (origin) Object.assign(headers, corsHeaders(origin));
  return new Response(JSON.stringify(body), { status, headers });
}

let keysPromise = null;

Deno.serve(async (request) => {
  const allowedOrigins = parseAllowedOrigins(Deno.env.get('ALLOWED_ORIGINS'));
  const requestOrigin = request.headers.get('Origin') || '';
  if (requestOrigin && !allowedOrigins.includes(requestOrigin)) {
    return jsonResponse({ error: 'origin-not-allowed' }, 403);
  }
  if (request.method === 'OPTIONS') {
    if (!requestOrigin) return jsonResponse({ error: 'origin-not-allowed' }, 403);
    return new Response(null, { status: 204, headers: corsHeaders(requestOrigin) });
  }
  if (request.method !== 'POST') return jsonResponse({ error: 'method-not-allowed' }, 405, requestOrigin || undefined);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error('task-reminders: required secrets are not configured.');
    return jsonResponse({ error: 'service-unavailable' }, 503, requestOrigin || undefined);
  }

  let body = null;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'invalid-body' }, 400, requestOrigin || undefined);
  }

  const db = createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const cronHeader = request.headers.get('x-cron-secret') || '';
  let cron = false;
  if (!requestOrigin && cronHeader) {
    const { data } = await db.rpc('task_reminders_cron_ok', { p_secret: cronHeader });
    cron = data === true;
  }
  let user = null;
  const tokenMatch = /^Bearer ([^\s]+)$/.exec(request.headers.get('Authorization') || '');
  if (!cron && body?.action !== 'key') {
    if (!tokenMatch) return jsonResponse({ error: 'unauthorized' }, 401, requestOrigin || undefined);
    const userClient = createClient(supabaseUrl, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data, error } = await userClient.auth.getUser(tokenMatch[1]);
    if (error || !data.user) return jsonResponse({ error: 'unauthorized' }, 401, requestOrigin || undefined);
    user = data.user;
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
    return jsonResponse({ error: 'service-unavailable' }, 503, requestOrigin || undefined);
  }
  const result = await handleTaskReminders(body, {
    db,
    user,
    cron,
    keys,
    publicKey: keys.publicKey,
    subject: SUBJECT,
    fetchImpl: fetch,
    now: Date.now(),
  });
  return jsonResponse(result.body, result.status, requestOrigin || undefined);
});
