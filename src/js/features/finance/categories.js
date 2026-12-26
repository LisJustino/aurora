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

/**
 * @param {any} account
 * @param {'out' | 'in'} type
 * @param {string} text
 * @param {string} [parent] cria dentro dela, como subcategoria
 * @returns {boolean} falso quando falta o nome ou já existe
 */
export function addCategory(account, type, text, parent = '') {
  const own = clean(text);
  const name = own && parent ? `${parent}${SEPARATOR}${own}` : own;
  if (!name || categoryNames(account.settings, type).some((other) => same(other, name))) return false;
  ownCategories(account, type).push({ name, color: COLOR, icon: 'tag' });
  return true;
}

/** O nome muda também no que já foi lançado, nas contas fixas e no limite. */
export function renameCategory(account, type, from, text) {
  const own = clean(text);
  const [parent, child] = from.split(SEPARATOR);
  const name = own && child ? `${parent}${SEPARATOR}${own}` : own;
  if (!name || name === from) return false;
  if (categoryNames(account.settings, type).some((other) => other !== from && same(other, name))) return false;
  const categories = ownCategories(account, type);
  if (!categories.some((other) => other.name === from)) return false;
  const moved = (value) =>
    value === from ? name : value?.startsWith(from + SEPARATOR) ? name + value.slice(from.length) : value;
  for (const category of categories) category.name = moved(category.name);
  const { prefs } = account.settings;
  for (const key of ['categoryColors', 'categoryIcons'])
    if (prefs[key])
      prefs[key] = Object.fromEntries(Object.entries(prefs[key]).map(([other, value]) => [moved(other), value]));
  const { tx, recurring, budgets } = account.finance;
  for (const record of [...tx, ...recurring]) if (record.type === type) record.category = moved(record.category);
  if (type === 'out')
    account.finance.budgets = Object.fromEntries(Object.entries(budgets).map(([key, value]) => [moved(key), value]));
  return true;
}

/** Sai da lista de escolher, com as subcategorias. O que já foi lançado com ela continua como está. */
export function removeCategory(account, type, name) {
  const categories = ownCategories(account, type);
  const kept = categories.filter((other) => other.name !== name && !other.name.startsWith(name + SEPARATOR));
  if (!kept.length) return false;
  account.settings.cats[type] = kept;
  return true;
}
