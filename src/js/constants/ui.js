// UI constants for Aurora
// Centralized definitions for colors, icons, and labels.

export const LIST_COLORS = [
  '#c97994',
  '#e07a5f',
  '#d9a05b',
  '#a3b55a',
  '#5fa68a',
  '#5aa5b8',
  '#7c8fd4',
  '#8a7ac4',
  '#a24f9e',
  '#d6455d',
  '#8b8b95',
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

// Settings navigation paths (used in router.js)
export const SETTINGS_SECTION_PATHS = Object.freeze({
  profile: 'perfil',
  personalization: 'aparencia',
  routine: 'rotina',
  notifications: 'avisos',
  home: 'areas',
  calendars: 'agendas',
  data: 'privacidade',
  help: 'ajuda',
  'mental-health': 'apoio',
});

// Endereços antigos continuam abrindo a tela certa.
const LEGACY_SETTINGS_PATHS = Object.freeze({ inicio: 'home', dados: 'data', conta: 'profile' });

export const SETTINGS_PATH_SECTIONS = Object.freeze({
  ...LEGACY_SETTINGS_PATHS,
  ...Object.fromEntries(Object.entries(SETTINGS_SECTION_PATHS).map(([section, path]) => [path, section])),
});

export const LEGACY_SETTINGS_SECTIONS = Object.freeze({
  appearance: 'personalization',
  preferences: 'routine',
  calendar: 'personalization',
  areas: 'home',
  navigation: 'home',
  'areas-navigation': 'home',
  account: 'profile',
});
