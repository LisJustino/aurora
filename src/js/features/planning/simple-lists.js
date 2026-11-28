export const SIMPLE_LIST_LIMITS = Object.freeze({
  lists: 60,
  name: 30,
  item: 120,
  itemsPerBatch: 30,
});

export const SIMPLE_LIST_COLORS = Object.freeze([
  Object.freeze({ id: 'rosa', label: 'Rosa', value: '#c46f8f' }),
  Object.freeze({ id: 'verde', label: 'Verde', value: '#6f9e76' }),
  Object.freeze({ id: 'azul', label: 'Azul', value: '#5b8fb0' }),
  Object.freeze({ id: 'lilas', label: 'Lilás', value: '#8e7bb8' }),
  Object.freeze({ id: 'ambar', label: 'Âmbar', value: '#c49352' }),
  Object.freeze({ id: 'terracota', label: 'Terracota', value: '#c0735a' }),
]);
const LEGACY_DEFAULT_COLOR = '#c97994';

// Listas antigas usam todas o mesmo rosa padrão; nesse caso a cor vem da posição, para cada lista ficar diferente.
export function simpleListColor(list, index = 0) {
  const color = String(list?.color || '').toLowerCase();
  if (SIMPLE_LIST_COLORS.some((item) => item.value === color)) return color;
  if (/^#[0-9a-f]{6}$/.test(color) && color !== LEGACY_DEFAULT_COLOR) return color;
  return SIMPLE_LIST_COLORS[index % SIMPLE_LIST_COLORS.length].value;
}

const LIST_ICON_RULES = [
  [/mercad|compra|feira|supermerc|hortifr|padaria|açougue/, 'bag'],
  [/farm[aá]c|rem[eé]dio|sa[uú]de/, 'pill'],
  [/presente|natal|anivers|amigo secreto/, 'sparkles'],
  [/viage|mala|f[eé]rias|passeio/, 'car'],
  [/livro|leitura|\bler\b/, 'book'],
  [/filme|s[eé]rie|assistir/, 'monitor'],
  [/casa|limpeza|faxina|mudan/, 'home'],
  [/receita|comida|jantar|almo[cç]o|card[aá]pio/, 'utensils'],
  [/academia|treino|exerc/, 'dumbbell'],
  [/m[uú]sica|playlist/, 'music'],
  [/caf[eé]/, 'coffee'],
  [/planta|jardim/, 'leaf'],
];
export function simpleListIcon(name) {
  const key = String(name || '').toLocaleLowerCase('pt-BR');
  return LIST_ICON_RULES.find(([pattern]) => pattern.test(key))?.[1] || 'note';
}

export function isSimpleListItem(task) {
  return typeof task?.list === 'string' && task.list.trim() !== '';
}

export function normalizeSimpleListName(value) {
  if (typeof value !== 'string') return '';
  const name = value.trim().normalize('NFC');
  return name.length > SIMPLE_LIST_LIMITS.name ? '' : name;
}

export function simpleListNameKey(value) {
  return normalizeSimpleListName(value).normalize('NFKC').toLocaleLowerCase('pt-BR');
}

export function parseSimpleListItems(value) {
  if (typeof value !== 'string') return { items: [], error: 'Escreva pelo menos um item.' };
  const items = value
    .split(/\r?\n/)
    .map((item) =>
      item
        .trim()
        .replace(/^(?:[-*•]\s+|\d+[.)]\s+)/, '')
        .trim(),
    )
    .filter(Boolean);
  if (!items.length) return { items: [], error: 'Escreva pelo menos um item.' };
  if (items.length > SIMPLE_LIST_LIMITS.itemsPerBatch) {
    return { items: [], error: `Adicione até ${SIMPLE_LIST_LIMITS.itemsPerBatch} itens por vez.` };
  }
  if (items.some((item) => item.length > SIMPLE_LIST_LIMITS.item)) {
    return { items: [], error: `Cada item pode ter até ${SIMPLE_LIST_LIMITS.item} caracteres.` };
  }
  return { items, error: '' };
}
