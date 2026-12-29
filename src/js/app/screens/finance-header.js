import { meiAccounts } from '../../features/finance/mei.js';
import { segmented } from '../../ui/controls.js';
import { hrefOf, inMenuOrder, screenOf } from '../navigation.js';
import { areaHelpButton } from '../area-help.js';
import { areaHeader } from './area-title.js';

/** Título e abas de Finanças. @param {string} current @param {{ finance: any, detail?: any }} options `detail` fica abaixo das abas, para elas não mudarem de lugar */
export const financeHeader = (current, { finance, detail, prefs }) =>
  areaHeader({
    area: 'Finanças',
    help: areaHelpButton(current),
    tabs: segmented(
      'Finanças',
      inMenuOrder(
        prefs,
        ['mes', 'gastos', 'contas', 'planos', ...(meiAccounts(finance).length || current === 'mei' ? ['mei'] : [])],
        (id) => id,
      ).map((id) => ({
        title: screenOf(id).title,
        href: hrefOf(id),
        selected: id === current,
      })),
    ),
    detail,
  });
