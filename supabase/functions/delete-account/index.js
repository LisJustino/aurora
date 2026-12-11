import { createClient } from 'npm:@supabase/supabase-js@2';
import { deleteAccountPermanently } from './account-deletion.js';
import {
  decryptRefreshToken,
  importEncryptionKey,
  revokeGoogleToken,
} from '../_shared/google-calendar-tokens.js';
import { parseAllowedOrigins } from './allowed-origins.js';
import { readDeletionReason, recordDeletionReason } from './deletion-reasons.js';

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
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'method-not-allowed' }, 405, requestOrigin || undefined);
  }

  const authorization = request.headers.get('Authorization') || '';
  const tokenMatch = /^Bearer ([^\s]+)$/.exec(authorization);
  if (!tokenMatch) return jsonResponse({ error: 'unauthorized' }, 401, requestOrigin || undefined);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error('delete-account: required Supabase secrets are not configured.');
    return jsonResponse({ error: 'service-unavailable' }, 503, requestOrigin || undefined);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser(tokenMatch[1]);
  if (userError || !userData.user) {
    return jsonResponse({ error: 'unauthorized' }, 401, requestOrigin || undefined);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  // Revoga no Google as conexões do Agenda antes de apagar a conta (a linha some por cascade).
  const googleSecret = Deno.env.get('GOOGLE_TOKEN_ENCRYPTION_KEY');
  const { data: googleRows, error: googleError } = await adminClient
    .from('google_calendar_connections')
    .select('refresh_token_encrypted')
    .eq('user_id', userData.user.id);
  if (googleError) {
    console.error('delete-account: Google connections could not be loaded.');
    return jsonResponse({ error: 'account-deletion-unavailable' }, 503, requestOrigin || undefined);
  }
  let googleRevocationWarning = false;
  if (googleRows?.length) {
    if (!googleSecret) {
      googleRevocationWarning = true;
      console.error('delete-account: GOOGLE_TOKEN_ENCRYPTION_KEY is missing; skipping Google token revocation.');
    } else {
      let key = null;
      try {
        key = await importEncryptionKey(googleSecret);
      } catch {
        googleRevocationWarning = true;
        console.error('delete-account: GOOGLE_TOKEN_ENCRYPTION_KEY is invalid.');
      }
      if (key) {
        for (const row of googleRows) {
          try {
            const token = await decryptRefreshToken(row.refresh_token_encrypted, key, userData.user.id);
            const revoked = await revokeGoogleToken(token);
            if (!revoked) {
              googleRevocationWarning = true;
              console.error('delete-account: Google revocation was not confirmed.');
            }
          } catch {
            googleRevocationWarning = true;
            console.error('delete-account: Google revocation failed for a connection.');
          }
        }
      }
    }
  }

  const reason = await readDeletionReason(request);
  const { error: deleteError } = await deleteAccountPermanently(adminClient, userData.user.id);
  if (deleteError) {
    console.error('delete-account: Supabase did not confirm account deletion.');
    return jsonResponse({ error: 'account-deletion-unavailable' }, 503, requestOrigin || undefined);
  }
  if (reason && !(await recordDeletionReason(adminClient, reason))) {
    console.error('delete-account: the deletion reason was not recorded.');
  }

  return jsonResponse({ deleted: true, googleRevocationWarning }, 200, requestOrigin || undefined);
});
