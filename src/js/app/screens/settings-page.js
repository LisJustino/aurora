// O que as telas de Ajustes dividem: o cabeçalho com a volta e a linha de ligar.
import { backLink, switchRow } from '../../ui/controls.js';
import { duo } from '../../ui/icons.js';
import { listRow } from '../../ui/lists.js';
import { h } from '../../utils/dom.js';
import { hrefOf } from '../navigation.js';

export const settingsPage = (title, content, { back = 'Ajustes', href = hrefOf('ajustes') } = {}) =>
  h`<div class="settings">${backLink({ title: back, href })}<h1 tabindex="-1">${title}</h1>${content}</div>`;

export const smallButton = (title, data) =>
  h`<button class="btn btn-light btn-sm" type="button" data-action="${data.action}" data-value="${data.value}">${title}</button>`;

/** A cor de um assunto dos Ajustes, pelo nome: `blue`, `teal`. Sem nome, o desenho fica no tom do texto. */
export const hueColor = (hue) => hue && `var(--c-${hue})`;

/** @param {{ title: string, note?: any, icon: string, hue?: string, id?: string, href?: string, data?: any, trail?: any, danger?: boolean }} row */
export const settingRow = ({ icon, hue = '', color = hueColor(hue), id, href, ...row }) =>
  listRow({
    lead: color ? h`<span style="--duo:${color}">${duo(icon)}</span>` : duo(icon),
    href: id ? hrefOf(id) : href,
    ...row,
  });

export const toggleRow = ({ action = 'toggle', key, hue = '', ...row }) =>
  switchRow({ color: hueColor(hue), ...row, data: { action, value: key } });
