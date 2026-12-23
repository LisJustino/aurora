// @ts-check
import { h } from '../utils/dom.js';
import { sun } from './sun.js';

const BANDS = 4;

/** @param {{ text: string, share: number }} notice `share` vai de 0 a 1 e acende as faixas do sol */
export const pullNotice = ({ text, share }) =>
  h`<div class="pull-notice">${sun(BANDS, Math.floor(share * BANDS))}<span>${text}</span></div>`;
