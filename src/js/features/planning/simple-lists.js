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

export const SIMPLE_LIST_FOLDERS = Object.freeze(['Dia a dia', 'Cultura', 'Viagens', 'Desejos', 'Ideias']);

export const SIMPLE_LIST_TEMPLATE_CATEGORIES = Object.freeze([
  Object.freeze({ id: 'all', label: 'Todos' }),
  Object.freeze({ id: 'rotina', label: 'Dia a dia' }),
  Object.freeze({ id: 'cultura', label: 'Cultura e lazer' }),
  Object.freeze({ id: 'vida', label: 'Vida e projetos' }),
]);

const LIST_ICON_RULES = [
  [/mercad|compra|feira|supermerc|hortifr|padaria|açougue/, 'bag'],
  [/farm[aá]c|rem[eé]dio|sa[uú]de/, 'pill'],
  [/desejo|wishlist|sonho/, 'heart'],
  [/presente|natal|anivers|amigo secreto/, 'sparkles'],
  [/viage|mala|f[eé]rias|passeio|roteiro/, 'car'],
  [/livro|leitura|\bler\b/, 'book'],
  [/filme|s[eé]rie|assistir|cinema/, 'monitor'],
  [/restauran|bistr[oô]|bar|doceria|receita|comida|jantar|almo[cç]o|card[aá]pio/, 'utensils'],
  [/caf[eé]/, 'coffee'],
  [/casa|limpeza|faxina|mudan|reforma/, 'home'],
  [/ideia|anota[cç]|nota|projeto|estudo|aprender/, 'brain'],
  [/skincare|beleza|autocuidado/, 'flower'],
  [/academia|treino|exerc/, 'dumbbell'],
  [/m[uú]sica|playlist/, 'music'],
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

export const SIMPLE_LIST_TEMPLATES = Object.freeze([
  Object.freeze({
    id: 'mercado',
    name: 'Mercado',
    category: 'rotina',
    folder: 'Dia a dia',
    color: '#6f9e76',
    items: Object.freeze(['Arroz', 'Feijão', 'Frutas da semana', 'Leite', 'Ovos', 'Pão']),
  }),
  Object.freeze({
    id: 'farmacia',
    name: 'Farmácia',
    category: 'rotina',
    folder: 'Dia a dia',
    color: '#5b8fb0',
    items: Object.freeze(['Protetor solar', 'Analgésico', 'Curativos', 'Álcool 70%']),
  }),
  Object.freeze({
    id: 'casa',
    name: 'Casa e limpeza',
    category: 'rotina',
    folder: 'Dia a dia',
    color: '#c49352',
    items: Object.freeze(['Detergente', 'Sabão em pó', 'Papel higiênico', 'Saco de lixo']),
  }),
  Object.freeze({
    id: 'livros',
    name: 'Livros para ler',
    category: 'cultura',
    folder: 'Cultura',
    color: '#8e7bb8',
    items: Object.freeze(['Romance para relaxar', 'Livro de não ficção', 'Indicação de alguém especial']),
  }),
  Object.freeze({
    id: 'filmes',
    name: 'Filmes e séries',
    category: 'cultura',
    folder: 'Cultura',
    color: '#c46f8f',
    items: Object.freeze(['Filme para o fim de semana', 'Série nova para maratonar', 'Documentário indicado']),
  }),
  Object.freeze({
    id: 'restaurantes',
    name: 'Restaurantes e cafés',
    category: 'cultura',
    folder: 'Cultura',
    color: '#c0735a',
    items: Object.freeze([
      'Café aconchegante para trabalhar',
      'Restaurante para comemorar',
      'Padaria ou doceria para testar',
    ]),
  }),
  Object.freeze({
    id: 'viagem',
    name: 'Mala de viagem',
    category: 'vida',
    folder: 'Viagens',
    color: '#5b8fb0',
    items: Object.freeze([
      'Documentos e cartões',
      'Carregador de celular',
      'Roupas e pijama',
      'Itens de higiene',
      'Remédios pessoais',
    ]),
  }),
  Object.freeze({
    id: 'desejos',
    name: 'Lista de desejos',
    category: 'vida',
    folder: 'Desejos',
    color: '#c46f8f',
    items: Object.freeze(['Algo que facilita meu dia', 'Mimo que quero me dar', 'Item para deixar a casa mais bonita']),
  }),
  Object.freeze({
    id: 'presentes',
    name: 'Presentes e datas',
    category: 'vida',
    folder: 'Desejos',
    color: '#c49352',
    items: Object.freeze(['Ideia de presente de aniversário', 'Lembrancinha especial', 'Cartão escrito à mão']),
  }),
  Object.freeze({
    id: 'ideias',
    name: 'Ideias e anotações',
    category: 'vida',
    folder: 'Ideias',
    color: '#6f9e76',
    items: Object.freeze([
      'Projeto para tirar do papel',
      'Algo novo que quero aprender',
      'Pensamento para revisitar depois',
    ]),
  }),
]);

const PLACEHOLDER_RULES = [
  [/livro|leitura|\bler\b/, { add: 'Adicionar livro…', note: 'Autor, indicação ou página atual' }],
  [/filme|s[eé]rie|assistir|cinema/, { add: 'Adicionar filme ou série…', note: 'Onde assistir ou quem indicou' }],
  [/restauran|caf[eé]|bistr[oô]|bar|doceria/, { add: 'Adicionar lugar…', note: 'Bairro, prato ou ocasião' }],
  [/desejo|wishlist|sonho/, { add: 'Adicionar desejo…', note: 'Preço estimado, loja ou link' }],
  [/presente|natal|anivers/, { add: 'Adicionar ideia de presente…', note: 'Para quem, data ou valor' }],
  [
    /viage|mala|f[eé]rias|passeio|roteiro/,
    { add: 'Adicionar item da mala ou roteiro…', note: 'Quantidade ou lembrete' },
  ],
  [/ideia|anota[cç]|nota|projeto|estudo/, { add: 'Anotar ideia…', note: 'Detalhes ou próximo passo' }],
  [
    /mercad|compra|feira|supermerc|farm[aá]c/,
    { add: 'Adicionar item ou colar vários…', note: 'Quantidade, marca ou observação' },
  ],
];
const DEFAULT_PLACEHOLDERS = Object.freeze({
  add: 'Adicionar item ou colar vários (um por linha)…',
  note: 'Quantidade, link ou observação',
});

export function simpleListPlaceholders(name) {
  const key = String(name || '').toLocaleLowerCase('pt-BR');
  return PLACEHOLDER_RULES.find(([pattern]) => pattern.test(key))?.[1] || DEFAULT_PLACEHOLDERS;
}

const SUGGESTION_RULES = [
  [/mercad|compra|feira|supermerc|hortifr|padaria|açougue/, ['Café', 'Leite', 'Pão', 'Frutas', 'Ovos']],
  [/farm[aá]c|rem[eé]dio|sa[uú]de/, ['Protetor solar', 'Analgésico', 'Curativos', 'Vitamina']],
  [/viage|mala|f[eé]rias|passeio|roteiro/, ['Documentos', 'Carregador', 'Roupas', 'Itens de higiene']],
  [/casa|limpeza|faxina|mudan/, ['Detergente', 'Sabão em pó', 'Papel higiênico', 'Esponja']],
  [/livro|leitura|\bler\b/, ['Livro indicado por alguém', 'Próxima leitura do mês', 'Clássico para revisitar']],
  [/filme|s[eé]rie|assistir|cinema/, ['Filme para o fim de semana', 'Série nova', 'Documentário indicado']],
  [/restauran|caf[eé]|bistr[oô]|bar/, ['Café para trabalhar fora', 'Restaurante para jantar', 'Doceria nova']],
  [/desejo|wishlist|sonho/, ['Mimo para mim', 'Item para a casa', 'Upgrade de rotina']],
  [/presente|natal|anivers/, ['Ideia de presente', 'Cartão', 'Embalagem']],
  [/ideia|anota[cç]|nota|projeto/, ['Projeto pessoal', 'Curso para pesquisar', 'Tema para explorar']],
];
const DEFAULT_SUGGESTIONS = Object.freeze([
  'Algo que preciso resolver',
  'Ligar para alguém',
  'Ideia para guardar',
  'Presente ou mimo',
]);

export function simpleListSuggestions(name) {
  const key = String(name || '').toLocaleLowerCase('pt-BR');
  return SUGGESTION_RULES.find(([pattern]) => pattern.test(key))?.[1] || DEFAULT_SUGGESTIONS;
}

export function formatSimpleListForCopy(name, items) {
  const open = items.filter((item) => !item.done);
  const done = items.filter((item) => item.done);
  const line = (item) =>
    `- [${item.done ? 'x' : ' '}] ${item.priority === 'alta' ? '★ ' : ''}${item.title}${item.notes ? ` (${item.notes})` : ''}`;
  return [`*${name}*`, ...open.map(line), ...done.map(line)].join('\n');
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
