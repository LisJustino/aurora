// Palavras que já foram gasto antes: deixam "uber 25" virar gasto no "+" sem vírgula nem R$.
import { quickFinanceKnownWords } from '../features/finance/quick-entry.js';
import { catNames, S } from './state.js';

export const captureKnownWords = () =>
  quickFinanceKnownWords({
    transactions: (S.finance?.tx || []).filter((tx) => tx.type === 'out'),
    categories: catNames('out'),
  });
