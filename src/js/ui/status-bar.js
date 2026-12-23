// @ts-check
import { h } from '../utils/dom.js';
import { icon } from './icons.js';

/** @param {{ icon: string, text: string, retry?: boolean }} notice */
export const statusBar = ({ icon: drawing, text, retry }) =>
  h`<div class="status-bar ${retry && 'is-error'}">${icon(drawing)}<span>${text}</span>${
    retry && h`<button class="btn btn-light" type="button" data-action="retry">Tentar de novo</button>`
  }</div>`;
