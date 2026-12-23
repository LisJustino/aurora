// Cada ambiente só aceita o próprio banco, e chave secreta nunca vai para o navegador.
import assert from 'node:assert/strict';
import test from 'node:test';
import { isSecretSupabaseKey, resolveSupabaseConfig } from '../src/js/data/supabase-client.js';

const DEVELOPMENT = 'https://cltymialatksylhzsitz.supabase.co';
const PRODUCTION = 'https://xeneztudcqdumfhwotry.supabase.co';
const NONE = { url: '', anonKey: '' };
const everything = {
  localUrl: DEVELOPMENT,
  localAnonKey: 'local',
  previewUrl: DEVELOPMENT,
  previewAnonKey: 'teste',
  productionUrl: PRODUCTION,
  productionAnonKey: 'site',
};

test('no computador, no endereço de teste e no site, cada um com o seu banco', () => {
  assert.deepEqual(resolveSupabaseConfig({ ...everything, isDevelopment: true }), {
    url: DEVELOPMENT,
    anonKey: 'local',
  });
  assert.deepEqual(resolveSupabaseConfig({ ...everything, targetEnvironment: 'development' }), {
    url: DEVELOPMENT,
    anonKey: 'teste',
  });
  assert.deepEqual(resolveSupabaseConfig({ ...everything, targetEnvironment: 'production' }), {
    url: PRODUCTION,
    anonKey: 'site',
  });
});

test('banco trocado, ou ambiente que ninguém disse qual é, fica sem acesso', () => {
  assert.deepEqual(resolveSupabaseConfig({ ...everything, isDevelopment: true, localUrl: PRODUCTION }), NONE);
  const preview = { ...everything, targetEnvironment: 'development', previewUrl: PRODUCTION };
  assert.deepEqual(resolveSupabaseConfig(preview), NONE);
  assert.deepEqual(
    resolveSupabaseConfig({ ...everything, targetEnvironment: 'production', productionUrl: DEVELOPMENT }),
    NONE,
  );
  assert.deepEqual(resolveSupabaseConfig(everything), NONE);
});

test('branch no Cloudflare usa o banco de desenvolvimento, mesmo configurada para o de produção', async () => {
  const targetOf = async (branch) => {
    process.env.CF_PAGES_BRANCH = branch;
    process.env.VITE_SUPABASE_TARGET = 'production';
    await import(`../vite.config.js?${branch}`);
    return process.env.VITE_SUPABASE_TARGET;
  };
  assert.equal(await targetOf('develop'), 'development');
  assert.equal(await targetOf('main'), 'production');
});

test('chave secreta é recusada', () => {
  const jwt = (role) => `cabeçalho.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.assinatura`;
  assert.equal(isSecretSupabaseKey(jwt('anon')), false);
  assert.equal(isSecretSupabaseKey('sb_publishable_exemplo'), false);
  assert.equal(isSecretSupabaseKey(jwt('service_role')), true);
  assert.equal(isSecretSupabaseKey('sb_secret_exemplo'), true);
});
