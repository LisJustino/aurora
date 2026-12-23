// @ts-check
// Regras de entrada: o que falta preencher e para onde ir depois.
import { plural } from '../day/labels.js';

/** @typedef {{ field: string, message: string }} FieldProblem */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MINIMUM_AGE = 16;
const CODE_LENGTH = 6;
const PASSWORD_MIN_LENGTH = 12;
// O Supabase não aceita mais que isso.
const PASSWORD_MAX_LENGTH = 72;
const APP_PATH = /^\/(?:inicio|planejar|buscar|financas|habitos|ciclo|ajustes)(?:[/?][\w\-/?=&%.]*)?$/;

/** @returns {FieldProblem | null} */
export function checkEmail(email, message = 'Confira o e-mail. Ex.: nome@exemplo.com') {
  return EMAIL.test(email.trim()) ? null : { field: 'email', message };
}

/** @returns {FieldProblem | null} */
export function checkPassword({ email, password }) {
  if (password) return checkEmail(email);
  return checkEmail(email) || { field: 'password', message: 'Falta a senha. Se preferir, entre com código.' };
}

export const readCode = (text) => text.replace(/\D/g, '').slice(0, CODE_LENGTH);

/** @returns {FieldProblem | null} */
export const checkCode = (code) =>
  code.length === CODE_LENGTH ? null : { field: 'code', message: `O código tem ${CODE_LENGTH} números.` };

/** @returns {FieldProblem | null} */
export function checkNewPassword(password) {
  const problem = (message) => ({ field: 'password', message });
  if (!password) return problem('Falta a senha.');
  if (password.length < PASSWORD_MIN_LENGTH)
    return problem(`A senha precisa de ${PASSWORD_MIN_LENGTH} caracteres. Tem ${password.length}.`);
  // O servidor mede em bytes: letra com acento conta por duas.
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_LENGTH)
    return problem(`A senha pode ter até ${PASSWORD_MAX_LENGTH} caracteres.`);
  return null;
}

/** @param {{ age?: string, terms?: string }} answers @returns {FieldProblem | null} */
export function missingConsent({ age, terms }) {
  if (!age) return { field: 'age', message: `O aurora é para quem tem ${MINIMUM_AGE} anos ou mais.` };
  return terms ? null : { field: 'terms', message: 'Falta aceitar os termos.' };
}

export function passwordHint(password) {
  const missing = PASSWORD_MIN_LENGTH - password.length;
  if (!password) return `Use ${PASSWORD_MIN_LENGTH} caracteres ou mais. Uma frase curta funciona bem.`;
  return missing > 0
    ? `${missing === 1 ? 'Falta' : 'Faltam'} ${plural(missing, 'caractere', 'caracteres')}.`
    : 'Tamanho bom.';
}

/** Tela que a pessoa pediu antes de entrar. Qualquer outro endereço leva para Hoje. */
export const returnPath = (path) => (APP_PATH.test(path || '') ? path : '/inicio');
