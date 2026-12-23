// @ts-check
import { attributes, h } from '../utils/dom.js';

/**
 * A foto da pessoa ou a primeira letra do nome.
 * @param {{ name: string, photo?: string, isLarge?: boolean }} person
 */
export const avatar = ({ name, photo, isLarge }) =>
  h`<span class="avatar ${isLarge && 'is-large'}" aria-hidden="true">${avatarFace({ name, photo })}</span>`;

/** @param {{ name: string, photo?: string }} person */
export const avatarFace = ({ name, photo }) =>
  photo ? h`<img${attributes({ src: photo, alt: '' })}>` : (name.trim()[0] || '?').toLocaleUpperCase('pt-BR');
