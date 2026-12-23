// @ts-check
import { attributes, h } from '../utils/dom.js';
import { iconButton } from './controls.js';

/** @typedef {Record<string, string | number | boolean | undefined>} Attributes */

/** @param {string} id @param {Attributes} [options] */
export const textInput = (id, options) => h`<input class="form-control" id="${id}"${attributes(options)}>`;

/**
 * Campo com o nome em cima.
 * @param {string} id
 * @param {string} label
 * @param {any} control
 * @param {any} [after] dica ou erro
 */
export const field = (id, label, control, after) =>
  h`<div class="field"><label class="form-label" for="${id}">${label}</label>${control}${after}</div>`;

/** @param {string} id @param {Attributes} [options] @param {any} [after] */
export const emailField = (id, options, after) =>
  field(
    id,
    'E-mail',
    textInput(id, {
      name: 'email',
      type: 'email',
      autocomplete: 'username',
      autocapitalize: 'none',
      spellcheck: 'false',
      placeholder: 'nome@exemplo.com',
      ...options,
    }),
    after,
  );

/**
 * Senha com o botão de mostrar.
 * @param {string} id
 * @param {{ label?: string, link?: any, after?: any } & Attributes} [options] `link` fica à direita do nome
 */
export const passwordField = (id, { label = 'Senha', link, after, ...options } = {}) =>
  h`<div class="field"><div class="password-field"><label class="form-label" for="${id}">${label}</label>
    ${textInput(id, { name: 'password', type: 'password', autocomplete: 'current-password', ...options })}
    ${iconButton({ title: 'Mostrar a senha', icon: 'eye', data: { action: 'show-password' } })}${link}</div>${after}</div>`;

/** @param {string} id @param {Attributes} [options] */
export const codeField = (id, options) =>
  h`<input class="form-control code-field" id="${id}"${attributes({
    name: 'code',
    inputmode: 'numeric',
    autocomplete: 'one-time-code',
    placeholder: '000000',
    'aria-label': 'Código de 6 números',
    ...options,
  })}>`;
