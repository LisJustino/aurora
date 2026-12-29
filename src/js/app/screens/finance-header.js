import { meiAccounts } from '../../features/finance/mei.js';
import { areaHeader } from './area-title.js';

/** O alto de Finanças. @param {string} current @param {{ finance: any, prefs: any, detail?: any }} options `detail` é o período */
export const financeHeader = (current, { finance, detail, prefs }) =>
  areaHeader({
    area: 'Finanças',
    current,
    pages: ['mes', 'gastos', 'contas', 'planos', ...(meiAccounts(finance).length || current === 'mei' ? ['mei'] : [])],
    prefs,
    detail,
  });
