// @ts-check
// Versões antigas guardavam aqui uma cópia da conta para usar sem internet. A Política de Privacidade diz que os
// registros ficam só na memória e na nuvem, então a cópia é apagada quando a conta abre.
const LEGACY_DATABASE = 'aurora-offline-queue-v1';

export function removeLegacyCopy() {
  try {
    globalThis.indexedDB?.deleteDatabase(LEGACY_DATABASE);
  } catch (error) {
    console.warn('aurora: a cópia antiga do aparelho não pôde ser apagada.', error);
  }
}
