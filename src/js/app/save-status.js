// @ts-check
// O que a barra do topo diz enquanto houver algo por gravar, e a pergunta de quem vai sair antes disso.
import { plural } from '../features/day/labels.js';

const changes = (count) => plural(count, 'mudança', 'mudanças');

/**
 * Sem “Manter conectado”, as mudanças ficam só na memória até chegar à nuvem, e a barra pede para não fechar o app.
 * @param {{ online: boolean, waiting: number, saving: boolean, failure: any, isKept?: boolean }} status
 * @returns {{ icon: string, text: string, retry?: boolean } | null} nulo quando está tudo certo
 */
export function saveNotice({ online, waiting, saving, failure, isKept = false }) {
  const warning = isKept ? 'Fica guardado neste aparelho.' : 'Não feche o aurora.';
  if (!online)
    return {
      icon: 'wifi-off',
      text: waiting
        ? `Sem internet. ${changes(waiting)} por salvar. ${warning}`
        : 'Sem internet. O que você mudar é salvo quando ela voltar.',
    };
  if (!failure || !waiting) return null;
  if (saving) return { icon: 'arrow-repeat', text: 'Salvando…' };
  return { icon: 'exclamation-circle', text: `${changes(waiting)} sem salvar. ${warning}`, retry: true };
}

/** Aviso de quando a barra some porque deu certo. */
export const savedMessage = (count) => (count ? `${changes(count)} ${count === 1 ? 'salva' : 'salvas'}` : 'Tudo salvo');

/** @param {number} waiting */
export const leaveQuestion = (waiting) => ({
  label: 'Sair da conta',
  title: `${waiting === 1 ? 'Falta' : 'Faltam'} salvar ${changes(waiting)}`,
  text: `${waiting === 1 ? 'Ela está' : 'Elas estão'} só neste aparelho. Se você sair agora, não dá para recuperar.`,
  options: [
    { value: '', title: 'Ficar na conta', kind: 'primary' },
    { value: 'leave', title: 'Sair e perder' },
  ],
});
