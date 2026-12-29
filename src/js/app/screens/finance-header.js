import { meiAccounts } from '../../features/finance/mei.js';
import { segmented } from '../../ui/controls.js';
import { h } from '../../utils/dom.js';
import { hrefOf, inMenuOrder, screenOf } from '../navigation.js';
import { areaHelpButton } from '../area-help.js';
import { areaTitle } from './area-title.js';

/** Título e abas de Finanças. @param {string} current @param {{ finance: any, detail?: any }} options `detail` fica abaixo das abas, para elas não mudarem de lugar */
export const financeHeader = (current, { finance, detail, prefs }) =>
  h`<div class="page-title"><div class="title-help">${areaTitle('Finanças', 'finances')}${areaHelpButton(current)}</div></div>${segmented(
    'Finanças',
    inMenuOrder(
      prefs,
      ['mes', 'contas', 'planos', ...(meiAccounts(finance).length || current === 'mei' ? ['mei'] : [])],
      (id) => id,
    ).map((id) => ({
      title: screenOf(id).title,
      href: hrefOf(id),
      selected: id === current,
    })),
  )}${detail && h`<div class="period-row">${detail}</div>`}`;
