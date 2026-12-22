import { Capacitor } from '@capacitor/core';

const SITE_ORIGIN = 'https://aurora-rotinas.com.br';

export function isNativeApp() {
  return Capacitor.isNativePlatform();
}

// Endereço para links que outra pessoa vai abrir: dentro do app, location.origin é um endereço interno do aparelho.
export function publicOrigin() {
  return isNativeApp() ? SITE_ORIGIN : location.origin;
}
