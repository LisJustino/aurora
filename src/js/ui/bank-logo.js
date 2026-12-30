// O logo de cada banco, só para dizer de quem é a conta. As marcas são dos bancos: não mudam de cor nem de forma.
// Vão dentro do código para aparecerem sem internet. A origem dos arquivos está no NOTAS.md.
import { h } from '../utils/dom.js';

const files = import.meta.glob('/src/images/banks/*.svg', { eager: true, query: '?inline', import: 'default' });

/**
 * @param {string} bank a chave em `BANKS`. Sem ela, não desenha nada
 * @param {string} [name] o nome do banco, para quando o texto ao lado não diz
 */
export const bankLogo = (bank, name = '') =>
  bank &&
  h`<img class="bank-logo" src="${files[`/src/images/banks/${bank}.svg`]}" alt="${name}" width="36" height="36">`;
