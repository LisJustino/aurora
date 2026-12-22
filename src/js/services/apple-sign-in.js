// Entrar com Apple no app do iPhone, pela janela do próprio sistema (ios/App/App/AppleSignInPlugin.swift).
import { registerPlugin } from '@capacitor/core';

const AppleSignIn = registerPlugin('AuroraAppleSignIn');

const hex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

// Devolve false quando a pessoa fecha a janela da Apple.
export async function signInWithApple(client) {
  // A Apple assina o resumo do nonce e o Supabase confere com o original: um token roubado não serve de novo.
  const nonce = hex(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce));
  let token;
  try {
    ({ token } = await AppleSignIn.authorize({ nonce: hex(new Uint8Array(digest)) }));
  } catch (error) {
    if (error?.code === 'CANCELED') return false;
    throw error;
  }
  const { error } = await client.auth.signInWithIdToken({ provider: 'apple', token, nonce });
  if (error) throw error;
  return true;
}
