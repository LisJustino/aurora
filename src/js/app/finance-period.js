// Finanças: o mês escolhido nos Planos (começando no dia do salário), lido na hora das preferências.
import { today } from '../utils/dates.js';
import { financeMonthOf, financeMonthRange, normalizeFinanceMonthStartDay } from '../features/finance/period.js';
import { S } from './state.js';

export const finStartDay = () => normalizeFinanceMonthStartDay(S.settings?.prefs?.financeMonthStartDay);
export const finMonthOf = (date) => financeMonthOf(date, finStartDay());
export const thisFinMonth = () => finMonthOf(today());
export const finMonthRange = (month) => financeMonthRange(month, finStartDay());
