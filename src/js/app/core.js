import { h } from '../utils/dom.js';
import { isPlainObject } from '../core/data-integrity.js';
import { PROFILE_SEX } from '../features/profile/model.js';
import { defaultHomeLayout as defaultHomeLayoutModel } from '../features/home/personalization.js';
import { hexOk } from '../features/appearance/palettes.js';

// Núcleo: templates, datas, estado e persistência
export const isTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export const orderOf = (t) => (t.order != null ? t.order : t.createdAt || 0);
export function parseTags(raw_) {
  const tags = [];
  const title = String(raw_)
    .replace(/(^|\s)#([\p{L}\d_-]{1,24})/gu, (m, sp, tg) => {
      const k = tg.toLowerCase();
      if (!tags.includes(k)) tags.push(k);
      return sp;
    })
    .replace(/\s{2,}/g, ' ')
    .trim();
  return { title: title || String(raw_).trim(), tags };
}
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
export const norm = (s) => String(s).toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[̀-ͯ]/g, '');
export const plural = (n, a, b) => (n === 1 ? a : b);

export const LIST_COLORS = [
  '#a6603a',
  '#c8643f',
  '#c98b3e',
  '#b09472',
  '#6f8c5b',
  '#4e8580',
  '#8d5b45',
  '#866486',
  '#94506b',
  '#b4493d',
  '#8e8079',
  '#ad8c76',
];
export const CAT_ICONS = [
  'utensils',
  'home',
  'car',
  'heart',
  'book',
  'sparkles',
  'bag',
  'repeat',
  'user',
  'tag',
  'wallet',
  'plus',
  'trendUp',
  'calendar',
  'card',
  'bank',
];
export const CATEGORY_ICON_LABELS = {
  utensils: 'Alimentação',
  home: 'Casa',
  car: 'Transporte',
  heart: 'Saúde',
  book: 'Educação',
  sparkles: 'Brilho',
  bag: 'Compras',
  repeat: 'Recorrência',
  user: 'Pessoa',
  tag: 'Etiqueta',
  wallet: 'Carteira',
  plus: 'Mais',
  trendUp: 'Rendimentos',
  calendar: 'Calendário',
  card: 'Cartão',
  bank: 'Banco',
};
export const DEF_LISTS = [];
const DEF_CATS = {
  out: [
    ['Alimentação', '#a6603a', 'utensils'],
    ['Moradia', '#8d5b45', 'home'],
    ['Transporte', '#6f8c5b', 'car'],
    ['Saúde', '#c98b3e', 'heart'],
    ['Educação', '#866486', 'book'],
    ['Lazer', '#c46f58', 'sparkles'],
    ['Compras', '#4e8580', 'bag'],
    ['Assinaturas', '#b09472', 'repeat'],
    ['Cuidados pessoais', '#b78a6e', 'user'],
    ['Outros', '#8e8079', 'tag'],
  ],
  in: [
    ['Salário', '#5c7d47', 'wallet'],
    ['Renda extra', '#7a9659', 'plus'],
    ['Rendimentos', '#93a46f', 'trendUp'],
    ['Presente', '#a8b58a', 'sparkles'],
    ['Reembolso', '#688a50', 'repeat'],
    ['Outros', '#8e8079', 'tag'],
  ],
};
const DEFAULT_CATEGORY_SUBCATEGORIES = {
  out: new Map(
    [
      [
        'Alimentação',
        [
          ['Mercado', 'bag', '#4e8580'],
          ['Feira', 'sparkles', '#6f8c5b'],
          ['Restaurante', 'utensils', '#c98b3e'],
          ['Delivery', 'car', '#c46f58'],
        ],
      ],
      [
        'Moradia',
        [
          ['Aluguel', 'home', '#8d5b45'],
          ['Contas da casa', 'bank', '#4e8580'],
          ['Condomínio', 'card', '#94506b'],
          ['Manutenção', 'repeat', '#6f8c5b'],
        ],
      ],
      [
        'Transporte',
        [
          ['Combustível', 'car', '#c98b3e'],
          ['Estacionamento', 'card', '#8d5b45'],
          ['Transporte público', 'calendar', '#4e8580'],
          ['Manutenção', 'repeat', '#6f8c5b'],
        ],
      ],
      [
        'Saúde',
        [
          ['Consultas', 'heart', '#c46f58'],
          ['Exames', 'calendar', '#8d5b45'],
          ['Medicamentos', 'plus', '#6f8c5b'],
          ['Plano de saúde', 'card', '#4e8580'],
        ],
      ],
      [
        'Educação',
        [
          ['Mensalidade', 'book', '#866486'],
          ['Cursos', 'calendar', '#4e8580'],
          ['Material escolar', 'bag', '#c98b3e'],
        ],
      ],
      [
        'Lazer',
        [
          ['Viagens', 'calendar', '#4e8580'],
          ['Passeios', 'sparkles', '#b09472'],
          ['Eventos', 'sparkles', '#c46f58'],
        ],
      ],
      [
        'Compras',
        [
          ['Roupas', 'bag', '#c46f58'],
          ['Eletrônicos', 'card', '#8d5b45'],
          ['Casa', 'home', '#6f8c5b'],
        ],
      ],
      [
        'Assinaturas',
        [
          ['Streaming', 'sparkles', '#94506b'],
          ['Aplicativos', 'plus', '#4e8580'],
          ['Serviços', 'repeat', '#c98b3e'],
        ],
      ],
      [
        'Cuidados pessoais',
        [
          ['Higiene', 'user', '#4e8580'],
          ['Beleza', 'sparkles', '#c46f58'],
          ['Academia', 'heart', '#6f8c5b'],
        ],
      ],
    ].map(([name, subcategories]) => [
      norm(name),
      subcategories.map(([subcategory, icon, color]) => ({ name: subcategory, icon, color })),
    ]),
  ),
  in: new Map(
    [
      [
        'Salário',
        [
          ['Salário mensal', 'wallet', '#5c7d47'],
          ['13º salário', 'calendar', '#93a46f'],
          ['Férias', 'sparkles', '#4e8580'],
        ],
      ],
      [
        'Renda extra',
        [
          ['Freelance', 'user', '#7a9659'],
          ['Vendas', 'bag', '#c98b3e'],
          ['Serviços', 'bank', '#8d5b45'],
        ],
      ],
      [
        'Rendimentos',
        [
          ['Juros', 'trendUp', '#6f8c5b'],
          ['Dividendos', 'wallet', '#8d5b45'],
        ],
      ],
      [
        'Presente',
        [
          ['Aniversário', 'sparkles', '#c46f58'],
          ['Datas comemorativas', 'calendar', '#94506b'],
        ],
      ],
      [
        'Reembolso',
        [
          ['Despesas reembolsadas', 'repeat', '#4e8580'],
          ['Devoluções', 'wallet', '#6f8c5b'],
        ],
      ],
    ].map(([name, subcategories]) => [
      norm(name),
      subcategories.map(([subcategory, icon, color]) => ({ name: subcategory, icon, color })),
    ]),
  ),
};
const DEFAULT_CATEGORY_STYLES = Object.fromEntries(
  Object.entries(DEF_CATS).map(([kind, categories]) => [
    kind,
    new Map(categories.map(([name, color, iconName]) => [norm(name), { color, icon: iconName }])),
  ]),
);
export const defCats = () =>
  Object.fromEntries(
    Object.entries(DEF_CATS).map(([kind, categories]) => [
      kind,
      categories.map(([name, color, icon]) => ({
        name,
        color,
        icon,
        subcategories: (DEFAULT_CATEGORY_SUBCATEGORIES[kind]?.get(norm(name)) || []).map((subcategory) => ({
          ...subcategory,
          subcategories: [],
        })),
      })),
    ]),
  );
export const categoryLeafName = (category) => {
  if (typeof category === 'string') return category.trim();
  if (isPlainObject(category) && typeof category.name === 'string') return category.name.trim();
  return '';
};
export const categoryPathParts = (value) => {
  const text = String(value ?? '').trim();
  const parts = text
    .split(/\s*>\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (!parts.length) return { parent: '', child: '' };
  if (parts.length === 1) return { parent: '', child: parts[0] };
  return { parent: parts[0], child: parts.slice(1).join(' > ') };
};
// Paleta antiga das categorias (azul, verde e rosa vivos) → tons da paleta marrom do aurora.
// Categorias salvas com uma cor antiga passam a usar o tom equivalente da paleta nova.
const CATEGORY_COLOR_UPGRADES = new Map([
  ['#b9627a', '#a6603a'],
  ['#98954a', '#b09472'],
  ['#c97994', '#a6603a'],
  ['#e07a5f', '#c8643f'],
  ['#d9a05b', '#c98b3e'],
  ['#a3b55a', '#b09472'],
  ['#5fa68a', '#6f8c5b'],
  ['#5aa5b8', '#4e8580'],
  ['#7c8fd4', '#8d5b45'],
  ['#8a7ac4', '#866486'],
  ['#a24f9e', '#94506b'],
  ['#d6455d', '#b4493d'],
  ['#8b8b95', '#8e8079'],
  ['#d27a6a', '#c46f58'],
  ['#3d9a6b', '#5c7d47'],
  ['#5fb08a', '#7a9659'],
  ['#7bb89c', '#93a46f'],
  ['#8fc7a8', '#a8b58a'],
  ['#4f9a74', '#688a50'],
]);
export const upgradeCategoryColor = (color) => CATEGORY_COLOR_UPGRADES.get(String(color).toLowerCase()) || color;
export const normalizeCategoryEntry = (
  category,
  kind,
  inherited = {},
  includeDefaults = true,
  upgradeInheritedStyles = false,
) => {
  const source = typeof category === 'string' ? { name: category } : category;
  if (!isPlainObject(source) || typeof source.name !== 'string') return null;
  const name = source.name.trim();
  if (!name) return null;
  const defaults = DEFAULT_CATEGORY_STYLES[kind]?.get(norm(name));
  const color = upgradeCategoryColor(
    hexOk(source.color) ? source.color : inherited.color || defaults?.color || '#8e8079',
  );
  const iconName = CAT_ICONS.includes(source.icon) ? source.icon : defaults?.icon || inherited.icon || 'tag';
  const defaultSubcategories = includeDefaults ? DEFAULT_CATEGORY_SUBCATEGORIES[kind]?.get(norm(name)) || [] : [];
  const savedSubcategories = (Array.isArray(source.subcategories) ? source.subcategories : [])
    .map((item) => normalizeCategoryEntry(item, kind, { color, icon: iconName }, false))
    .filter(Boolean)
    .map((subcategory) => {
      const preset = defaultSubcategories.find((item) => norm(item.name) === norm(subcategory.name));
      if (!upgradeInheritedStyles || !preset || subcategory.color !== color || subcategory.icon !== iconName)
        return subcategory;
      return {
        ...subcategory,
        color: preset.color,
        icon: preset.icon,
      };
    });
  const candidates = [...savedSubcategories, ...defaultSubcategories];
  const seenSubcategories = new Set();
  const subcategories = candidates
    .map((item) => normalizeCategoryEntry(item, kind, { color, icon: iconName }, false))
    .filter((subcategory) => {
      if (!subcategory || seenSubcategories.has(norm(subcategory.name))) return false;
      seenSubcategories.add(norm(subcategory.name));
      return true;
    });
  return {
    name: name.slice(0, 30),
    color,
    icon: iconName,
    subcategories: subcategories.slice(0, 20),
  };
};
export const OTHER_BANK = 'other';
export const BANKS = {
  nubank: { name: 'Nubank', logo: new URL('../../assets/bank-logos/18236120.svg', import.meta.url).href },
  itau: { name: 'Itaú', logo: new URL('../../assets/bank-logos/60701190.svg', import.meta.url).href },
  bradesco: { name: 'Bradesco', logo: new URL('../../assets/bank-logos/60746948.svg', import.meta.url).href },
  banco_do_brasil: {
    name: 'Banco do Brasil',
    logo: new URL('../../assets/bank-logos/00000000.svg', import.meta.url).href,
  },
  santander: { name: 'Santander', logo: new URL('../../assets/bank-logos/90400888.svg', import.meta.url).href },
  caixa: { name: 'Caixa', logo: new URL('../../assets/bank-logos/00360305.svg', import.meta.url).href },
  inter: { name: 'Inter', logo: new URL('../../assets/bank-logos/00416968.svg', import.meta.url).href },
  c6: { name: 'C6 Bank', logo: new URL('../../assets/bank-logos/31872495.svg', import.meta.url).href },
  picpay: { name: 'PicPay', logo: new URL('../../assets/bank-logos/22896431.svg', import.meta.url).href },
  mercado_pago: { name: 'Mercado Pago', logo: new URL('../../assets/bank-logos/10573521.svg', import.meta.url).href },
  sicredi: { name: 'Sicredi', logo: new URL('../../assets/bank-logos/01181521.svg', import.meta.url).href },
  sicoob: { name: 'Sicoob', logo: new URL('../../assets/bank-logos/02038232.svg', import.meta.url).href },
};
// Cores do cartãozinho de crédito de cada banco (só a cor, sem logo): início e fim do degradê e, se precisar, a cor do texto.
export const BANK_CARD_COLORS = {
  nubank: ['#9a3ddb', '#5b0f96'],
  itau: ['#ff8a1f', '#ec6a00', '#10285c'],
  bradesco: ['#e0233f', '#94061f'],
  banco_do_brasil: ['#ffe14d', '#f2c200', '#12398a'],
  santander: ['#f0281e', '#a80000'],
  caixa: ['#1a6fc0', '#0a3d77'],
  inter: ['#ff7a00', '#c94c00'],
  c6: ['#3a3a3a', '#0f0f0f'],
  picpay: ['#14b85a', '#0b7a37'],
  mercado_pago: ['#0f9be0', '#005f99'],
  sicredi: ['#3f9e1c', '#226b0c'],
  sicoob: ['#0e7c7b', '#00363f'],
};
export const bankCardStyle = (bank) => {
  const colors = Object.hasOwn(BANK_CARD_COLORS, bank) ? BANK_CARD_COLORS[bank] : null;
  if (!colors) return '';
  const [from, to, ink] = colors;
  return `--cc-from:${from};--cc-to:${to}${ink ? `;--cc-ink:${ink}` : ''}`;
};
export const findBankByName = (value, allowPrefix = false) => {
  const query = norm(String(value || '').trim());
  if (!query) return null;
  const entries = Object.entries(BANKS);
  return (
    entries.find(([key, bank]) => norm(key) === query || norm(bank.name) === query) ||
    (allowPrefix ? entries.find(([, bank]) => norm(bank.name).startsWith(query)) : null) ||
    null
  );
};
export const bankFieldValue = (value) =>
  value === OTHER_BANK ? 'Outro / não listado' : Object.hasOwn(BANKS, value) ? BANKS[value].name : value || '';
export const AREAS = {
  finances: ['Finanças', 'Contas, entradas e saídas'],
  cycle: ['Ciclo', 'Registro e estimativas'],
  habits: ['Hábitos', 'Rotinas e histórico semanal'],
};
export const SEX = PROFILE_SEX;
const CASE_TERMS = new Set([
  'Android',
  'CSV',
  'Google',
  'HTTPS',
  'iPhone',
  'JSON',
  'MB',
  'mL',
  'OFX',
  'Push',
  'URL',
  'VAPID',
]);
export const preserveCopyTerms = (text) =>
  h`${String(text)
    .split(/\b(Android|CSV|Google|HTTPS|iPhone|JSON|MB|mL|OFX|Push|URL|VAPID)\b/g)
    .map((part) => {
      return CASE_TERMS.has(part) ? h`<span class="case-preserve">${part}</span>` : part;
    })}`;
export const PRIO = { low: 'Baixa', normal: 'Normal', high: 'Alta' };
export const defaultHomeLayout = defaultHomeLayoutModel;
export function saveActiveHomeMode(settings) {
  const { homeMode, homeLayout, homeShortcuts } = settings.prefs;
  settings.prefs.homeModes[homeMode] = {
    layout: { order: [...homeLayout.order], visible: [...homeLayout.visible] },
    shortcuts: [...homeShortcuts],
  };
}
