// @ts-check
// A cor de cada categoria, escolhida pela pessoa ou tirada da paleta.
import { categoryNames } from './entry.js';

export const CATEGORY_COLORS = Object.freeze([
  ['#7b4bc4', 'Roxo'],
  ['#d9467a', 'Rosa'],
  ['#d64541', 'Vermelho'],
  ['#e8803a', 'Laranja'],
  ['#d9a514', 'Amarelo'],
  ['#3f9b57', 'Verde'],
  ['#1b9aaa', 'Turquesa'],
  ['#3577d4', 'Azul'],
  ['#8a5a3b', 'Marrom'],
  ['#6b7280', 'Cinza'],
]);

const isColor = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const parentOf = (name) => name.split(' > ')[0];

/** Sem escolha, a cor segue o lugar da categoria na lista, e a subcategoria fica com a da mãe. */
export function categoryColor({ settings }, name) {
  const chosen = settings.prefs.categoryColors || {};
  const own = chosen[name] || chosen[parentOf(name)];
  if (isColor(own)) return own;
  const spending = categoryNames(settings, 'out').indexOf(parentOf(name));
  const index = spending < 0 ? categoryNames(settings, 'in').indexOf(parentOf(name)) : spending;
  const position = index < 0 ? [...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) : index;
  return CATEGORY_COLORS[position % CATEGORY_COLORS.length][0];
}

export function setCategoryColor({ settings }, name, color) {
  if (isColor(color)) settings.prefs.categoryColors = { ...settings.prefs.categoryColors, [name]: color };
}

export const CATEGORY_ICONS = Object.freeze([
  ['basket', 'Mercado'],
  ['cup-hot', 'Café'],
  ['house-door', 'Casa'],
  ['car-front', 'Carro'],
  ['airplane', 'Viagem'],
  ['heart-pulse', 'Saúde'],
  ['flower1', 'Cuidados'],
  ['book', 'Estudo'],
  ['bag', 'Compras'],
  ['gift', 'Presente'],
  ['emoji-smile', 'Lazer'],
  ['phone', 'Celular'],
  ['briefcase', 'Trabalho'],
  ['cash-coin', 'Dinheiro'],
  ['piggy-bank', 'Guardado'],
  ['wallet', 'Carteira'],
  ['lightning-charge', 'Energia'],
  ['tag', 'Outro'],
]);

const DEFAULT_ICONS = {
  Alimentação: 'basket',
  Moradia: 'house-door',
  Transporte: 'car-front',
  Saúde: 'heart-pulse',
  Educação: 'book',
  Lazer: 'emoji-smile',
  Compras: 'bag',
  Assinaturas: 'phone',
  'Cuidados pessoais': 'flower1',
  Salário: 'briefcase',
  'Renda extra': 'cash-coin',
  Rendimentos: 'piggy-bank',
  Presente: 'gift',
  Reembolso: 'wallet',
};

export function categoryIcon({ settings }, name) {
  const chosen = settings.prefs.categoryIcons || {};
  return chosen[name] || chosen[parentOf(name)] || DEFAULT_ICONS[parentOf(name)] || 'tag';
}

export function setCategoryIcon({ settings }, name, drawing) {
  settings.prefs.categoryIcons = { ...settings.prefs.categoryIcons, [name]: drawing };
}
