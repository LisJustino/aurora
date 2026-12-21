import { isSimpleListItem } from '../features/planning/simple-lists.js';
import { categoryLeafName, categoryPathParts, norm, normalizeCategoryEntry } from './core.js';
import { S, settingsView } from './state.js';

// Leituras do estado: semana, tarefas planejadas, etiquetas e categorias
export const weekStartDay = () => {
  try {
    const start = Number(settingsView().look.weekStart);
    return [0, 1, 5].includes(start) ? start : 1;
  } catch (e) {
    return 1;
  }
};
// Itens das listas simples (mercado, presentes…) não são tarefas: ficam fora de Tarefas, Início e revisões.
export const plannedTasks = () => S.tasks.filter((task) => !isSimpleListItem(task));
export const allTags = () =>
  [...new Set(S.tasks.flatMap((t) => t.tags || []))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
export const categoryEntries = (kind) =>
  (Array.isArray(S.settings.cats?.[kind]) ? S.settings.cats[kind] : [])
    .map((category) => normalizeCategoryEntry(category, kind))
    .filter(Boolean);
export const topCategoryNames = (kind) => categoryEntries(kind).map((category) => category.name);
export const categoryMatch = (kind, value) => {
  const target = String(value ?? '').trim();
  if (!target) return null;
  const { parent, child } = categoryPathParts(target);
  const categories = categoryEntries(kind);
  if (parent) {
    const parentEntry = categories.find((category) => norm(category.name) === norm(parent));
    if (!parentEntry) return null;
    const subcategory = (parentEntry.subcategories || []).find(
      (category) => norm(categoryLeafName(category)) === norm(child),
    );
    return subcategory
      ? { category: parentEntry, subcategory, fullName: `${parentEntry.name} > ${categoryLeafName(subcategory)}` }
      : null;
  }
  const direct = categories.find((category) => norm(category.name) === norm(target));
  if (direct) return { category: direct, subcategory: null, fullName: direct.name };
  for (const category of categories) {
    const subcategory = (category.subcategories || []).find((item) => norm(categoryLeafName(item)) === norm(target));
    if (subcategory) return { category, subcategory, fullName: `${category.name} > ${categoryLeafName(subcategory)}` };
  }
  return null;
};
export const catNames = (k) =>
  categoryEntries(k).flatMap((category) => {
    const subcategories = Array.isArray(category.subcategories)
      ? category.subcategories.map((subcategory) => `${category.name} > ${categoryLeafName(subcategory)}`)
      : [];
    return [category.name, ...subcategories];
  });
export const catInfo = (k, n) => {
  const match = categoryMatch(k, n);
  if (!match) return { c: '#8e8079', i: 'tag' };
  const source = match.subcategory || match.category;
  return { c: source.color || '#8e8079', i: source.icon || 'tag' };
};
