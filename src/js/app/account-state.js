// @ts-check
// A conta aberta. Toda mudança passa por aqui, vale na hora na tela e é gravada em seguida, uma de cada vez.
import { isSame, mergeAccounts } from '../data/merge-accounts.js';

/**
 * @typedef {object} AccountStateOptions
 * @property {((next: any, previous: any) => Promise<any>) | null} [save] grava a diferença. Devolve a conta quando
 *   ela ficou diferente do que foi pedido, porque outro aparelho mudou junto. Sem ela, nada é gravado (exemplo)
 * @property {() => void} [onStatus] mudou o quanto falta gravar
 * @property {() => void} [onMerge] chegou mudança de outro aparelho
 */

/**
 * @param {any} initial conta como veio do banco
 * @param {AccountStateOptions} [options]
 */
export function createAccountState(initial, { save = null, onStatus = () => {}, onMerge = () => {} } = {}) {
  let current = initial;
  let saved = initial;
  let waiting = 0;
  /** @type {Promise<void> | null} */
  let saving = null;
  /** @type {any} */
  let failure = null;

  async function sendChanges() {
    if (!save) return;
    while (current !== saved) {
      const next = current;
      const sent = waiting;
      const stored = (await save(next, saved)) || next;
      saved = stored;
      waiting -= sent;
      if (stored === next) continue;
      current = mergeAccounts(next, current, stored);
      onMerge();
    }
  }

  function flush() {
    if (!save || saving || current === saved) return saving || Promise.resolve();
    saving = sendChanges()
      .then(
        () => {
          failure = null;
        },
        (error) => {
          failure = error;
          // O que não foi gravado já tinha sido desfeito.
          if (current === saved) waiting = 0;
        },
      )
      .finally(() => {
        saving = null;
        onStatus();
      });
    onStatus();
    return saving;
  }

  function move(next) {
    current = next;
    // Com uma gravação em curso, voltar ao que já estava salvo também falta gravar.
    waiting = save && (saving || current !== saved) ? waiting + 1 : 0;
    onStatus();
    flush();
  }

  return {
    get: () => current,
    /** Última versão que a nuvem confirmou. */
    saved: () => saved,
    status: () => ({ waiting, saving: Boolean(saving), failure }),
    retry: flush,
    /** Aplica a mudança numa cópia e devolve a função que desfaz só ela. */
    change(mutate) {
      const before = current;
      const next = structuredClone(before);
      mutate(next);
      // Sair de um campo sem mudar nada não é mudança, e não há o que salvar.
      if (isSame(next, before)) return () => {};
      move(next);
      return () => move(mergeAccounts(next, before, current));
    },
    /**
     * Troca pela versão que a nuvem tem agora. Não vale se algo mudou aqui desde `since`, quando a leitura começou.
     * @returns {boolean} se a versão nova valeu
     */
    replace(latest, since) {
      if (current !== since || current !== saved) return false;
      if (!isSame(latest, current)) {
        current = latest;
        saved = latest;
        onMerge();
      }
      return true;
    },
  };
}
