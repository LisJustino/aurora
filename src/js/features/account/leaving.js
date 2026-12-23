// @ts-check
// Apagar a conta: o motivo e a palavra que confirma. Os códigos são os que a função delete-account aceita.
export const LEAVE_REASONS = [
  { value: 'not-using', title: 'Não uso mais' },
  { value: 'other-app', title: 'Vou usar outro app' },
  { value: 'hard-to-use', title: 'Achei difícil de usar' },
  { value: 'missing-feature', title: 'Falta algo que eu preciso' },
  { value: 'privacy', title: 'Preocupação com meus dados' },
  { value: 'other', title: 'Outro motivo' },
];
const WORD = 'APAGAR';

/** O teclado do celular costuma pôr só a primeira letra maiúscula. @param {string} text */
export const isLeaveWord = (text) => text.trim().toLocaleUpperCase('pt-BR') === WORD;
