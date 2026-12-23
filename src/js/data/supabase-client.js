const PROJECT_REFS = {
  development: 'cltymialatksylhzsitz',
  production: 'xeneztudcqdumfhwotry',
};

export function resolveSupabaseConfig({
  isDevelopment,
  targetEnvironment,
  localUrl,
  localAnonKey,
  previewUrl,
  previewAnonKey,
  productionUrl,
  productionAnonKey,
}) {
  let environment;
  let url;
  let anonKey;
  if (isDevelopment) {
    environment = 'development';
    url = localUrl;
    anonKey = localAnonKey;
  } else if (targetEnvironment === 'development') {
    environment = 'development';
    url = previewUrl;
    anonKey = previewAnonKey;
  } else if (targetEnvironment === 'production') {
    environment = 'production';
    url = productionUrl;
    anonKey = productionAnonKey;
  } else {
    return { url: '', anonKey: '' };
  }

  try {
    const expectedHost = `${PROJECT_REFS[environment]}.supabase.co`;
    const parsedUrl = new URL(url);
    if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== expectedHost) {
      return { url: '', anonKey: '' };
    }
  } catch {
    return { url: '', anonKey: '' };
  }
  return { url: url || '', anonKey: anonKey || '' };
}

export function isSecretSupabaseKey(key) {
  const value = String(key || '').trim();
  if (!value) return false;
  if (/^sb_secret_/i.test(value) || /service[_-]?role/i.test(value)) return true;
  const parts = value.split('.');
  if (parts.length !== 3) return false;
  try {
    const normalized = parts[1].replaceAll('-', '+').replaceAll('_', '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    return payload?.role === 'service_role' || payload?.role === 'supabase_admin';
  } catch {
    return false;
  }
}

const isDevelopment = import.meta.env?.DEV === true;
const { url: supabaseUrl, anonKey: supabaseAnonKey } = resolveSupabaseConfig({
  isDevelopment,
  targetEnvironment: isDevelopment ? '' : import.meta.env?.VITE_SUPABASE_TARGET,
  localUrl: isDevelopment ? import.meta.env?.VITE_SUPABASE_LOCAL_URL : '',
  localAnonKey: isDevelopment ? import.meta.env?.VITE_SUPABASE_LOCAL_ANON_KEY : '',
  previewUrl:
    isDevelopment || import.meta.env?.VITE_SUPABASE_TARGET !== 'development'
      ? ''
      : import.meta.env?.VITE_SUPABASE_PREVIEW_URL,
  previewAnonKey:
    isDevelopment || import.meta.env?.VITE_SUPABASE_TARGET !== 'development'
      ? ''
      : import.meta.env?.VITE_SUPABASE_PREVIEW_ANON_KEY,
  productionUrl:
    isDevelopment || import.meta.env?.VITE_SUPABASE_TARGET !== 'production'
      ? ''
      : import.meta.env?.VITE_SUPABASE_PRODUCTION_URL,
  productionAnonKey:
    isDevelopment || import.meta.env?.VITE_SUPABASE_TARGET !== 'production'
      ? ''
      : import.meta.env?.VITE_SUPABASE_PRODUCTION_ANON_KEY,
});
const supabaseEnvironment = isDevelopment ? 'development' : import.meta.env?.VITE_SUPABASE_TARGET;
/** Em `npm run dev` e no endereço de teste, as contas são outras. */
export const usesTestDatabase = () => supabaseEnvironment === 'development';

const isSafeSupabaseConfig = () => {
  if (!supabaseUrl || !supabaseAnonKey || isSecretSupabaseKey(supabaseAnonKey)) return false;
  try {
    const url = new URL(supabaseUrl);
    return url.protocol === 'https:' && url.hostname === `${PROJECT_REFS[supabaseEnvironment]}.supabase.co`;
  } catch {
    return false;
  }
};

let clientPromise;
let rememberSession = false;
let preconnected = false;

function preconnectSupabase() {
  if (preconnected || typeof document === 'undefined' || !isSafeSupabaseConfig()) return;
  try {
    const { origin } = new URL(supabaseUrl);
    if (document.head?.querySelector(`link[rel="preconnect"][href="${origin}"]`)) {
      preconnected = true;
      return;
    }
    const link = document.createElement('link');
    link.rel = 'preconnect';
    link.href = origin;
    link.crossOrigin = 'anonymous';
    document.head?.append(link);
    preconnected = true;
  } catch {
    /* preconnect opcional */
  }
}

function authStorageKey(url) {
  if (!url) return '';
  try {
    return `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
  } catch {
    return '';
  }
}

export function hasStoredAuthSession({ localStorage, sessionStorage }, url = supabaseUrl) {
  const key = authStorageKey(url);
  if (!key) return false;
  return localStorage.getItem(key) !== null || sessionStorage.getItem(key) !== null;
}

export function setRememberSession(enabled) {
  rememberSession = enabled === true;
}

export function createAuthSessionStorage({ localStorage, sessionStorage }) {
  return {
    async getItem(key) {
      const persistentSession = localStorage.getItem(key);
      if (persistentSession !== null) {
        rememberSession = true;
        return persistentSession;
      }
      return sessionStorage.getItem(key);
    },
    async setItem(key, value) {
      const preferredStorage = rememberSession ? localStorage : sessionStorage;
      const otherStorage = rememberSession ? sessionStorage : localStorage;
      preferredStorage.setItem(key, value);
      otherStorage.removeItem(key);
    },
    async removeItem(key) {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    },
  };
}

export async function getSupabaseClient() {
  if (!isSafeSupabaseConfig()) {
    const variables = isDevelopment
      ? 'VITE_SUPABASE_LOCAL_URL e VITE_SUPABASE_LOCAL_ANON_KEY do projeto aurora-dev'
      : supabaseEnvironment === 'development'
        ? 'VITE_SUPABASE_TARGET=development, VITE_SUPABASE_PREVIEW_URL e VITE_SUPABASE_PREVIEW_ANON_KEY do projeto aurora-dev'
        : supabaseEnvironment === 'production'
          ? 'VITE_SUPABASE_TARGET=production, VITE_SUPABASE_PRODUCTION_URL e VITE_SUPABASE_PRODUCTION_ANON_KEY do projeto aurora-prod'
          : 'VITE_SUPABASE_TARGET como development ou production';
    throw new Error(
      `Configuração Supabase inválida. Configure ${variables}. O Aurora bloqueia qualquer projeto diferente do ambiente esperado.`,
    );
  }
  if (!clientPromise) {
    preconnectSupabase();
    clientPromise = import('@supabase/supabase-js')
      .then(({ createClient }) =>
        createClient(supabaseUrl, supabaseAnonKey, {
          auth: {
            autoRefreshToken: true,
            detectSessionInUrl: true,
            flowType: 'pkce',
            persistSession: true,
            storageKey: authStorageKey(supabaseUrl),
            storage: createAuthSessionStorage({
              localStorage: window.localStorage,
              sessionStorage: window.sessionStorage,
            }),
          },
        }),
      )
      .catch((error) => {
        clientPromise = undefined;
        throw error;
      });
  }
  return clientPromise;
}

export function hasSupabaseConfig() {
  return isSafeSupabaseConfig();
}
