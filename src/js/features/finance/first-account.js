import { contaIllustration } from '../../utils/illustrations.js';

// Tela vazia de Finanças (sem nenhuma conta): ensina com exemplos que abrem "Nova conta" já com o nome.
export const FIRST_ACCOUNT_EMPTY = Object.freeze({
  title: 'Comece pela conta onde seu dinheiro fica',
  text: 'Os gastos e as entradas vão para ela. Dá para ter mais de uma.',
  examples: [
    ['Conta corrente', 'checking'],
    ['Carteira', 'checking'],
    ['Poupança', 'savings'],
  ].map(([label, type]) => ({ label, action: 'acct-new-named', data: { v: label, type } })),
  button: { label: 'Criar minha primeira conta', action: 'acct-new' },
  iconName: 'wallet',
  illustration: contaIllustration,
});
