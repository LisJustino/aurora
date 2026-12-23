// @ts-check
// Criar, renomear e tirar uma categoria. As funções alteram a conta recebida; quem chama passa uma cópia.
import { categoryNames } from './entry.js';

export const CATEGORY_LENGTH = 30;
const COLOR = '#c97994';
const SEPARATOR = ' > ';

const same = (a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }) === 0;
const clean = (text) => text.replace(/[>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, CATEGORY_LENGTH);

/** As que vêm de fábrica só existem na conta depois da primeira mudança. */
function ownCategories({ settings }, type) {
  settings.cats = { out: [], in: [], ...settings.cats };
  const saved = settings.cats[type].filter(Boolean);
  settings.cats[type] = saved.length
    ? saved.map((category) => (typeof category === 'string' ? { name: category } : category))
    : categoryNames(settings, type).map((name) => ({ name, color: COLOR, icon: 'tag' }));
  return settings.cats[type];
}

/** @param {any} account @param {'out' | 'in'} type @param {string} text @returns {boolean} falso quando falta o nome ou já existe */
export function addCategory(account, type, text) {
  const name = clean(text);
  if (!name || categoryNames(account.settings, type).some((other) => same(other, name))) return false;
  ownCategories(account, type).push({ name, color: COLOR, icon: 'tag' });
  return true;
}

/** O nome muda também no que já foi lançado, nas contas fixas e no limite. */
export function renameCategory(account, type, from, text) {
  const name = clean(text);
  if (!name || name === from) return false;
  if (categoryNames(account.settings, type).some((other) => other !== from && same(other, name))) return false;
  const category = ownCategories(account, type).find((other) => other.name === from);
  if (!category) return false;
  category.name = name;
  const { [from]: color, ...colors } = account.settings.prefs.categoryColors || {};
  if (color) account.settings.prefs.categoryColors = { ...colors, [name]: color };
  const { [from]: drawing, ...icons } = account.settings.prefs.categoryIcons || {};
  if (drawing) account.settings.prefs.categoryIcons = { ...icons, [name]: drawing };
  const moved = (value) =>
    value === from ? name : value?.startsWith(from + SEPARATOR) ? name + value.slice(from.length) : value;
  const { tx, recurring, budgets } = account.finance;
  for (const record of [...tx, ...recurring]) if (record.type === type) record.category = moved(record.category);
  if (type === 'out')
    account.finance.budgets = Object.fromEntries(Object.entries(budgets).map(([key, value]) => [moved(key), value]));
  return true;
}

/** Sai da lista de escolher. O que já foi lançado com ela continua como está. */
export function removeCategory(account, type, name) {
  const categories = ownCategories(account, type);
  if (categories.length < 2) return false;
  account.settings.cats[type] = categories.filter((other) => other.name !== name);
  return true;
}
