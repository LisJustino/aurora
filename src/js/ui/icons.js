// Bootstrap Icons. Cada ícone usado entra uma vez na página e os botões só apontam para ele.
import { h, raw } from '../utils/dom.js';

const files = import.meta.glob(
  [
    '/node_modules/bootstrap-icons/icons/{check-lg,plus-lg,dash-lg,x-lg,search,share,grip-vertical,chevron-down,chevron-left,chevron-right,chevron-expand,arrow-left,arrow-up-right,arrow-down-left,arrow-left-right,arrow-down-up,arrow-repeat,arrow-counterclockwise}.svg',
    '/node_modules/bootstrap-icons/icons/{apple,google,bank,bank2,bicycle,body-text,bullseye,capsule,cash-coin,circle-half,moisture,eyedropper,flower1,fonts,hourglass-split,journal-text,link-45deg,list-check,person-walking,thermometer-half,universal-access,wifi-off,wind,bar-chart,copy,display,download,receipt,sliders,three-dots,upload,box-arrow-up,plus-square,three-dots-vertical}.svg',
    '/node_modules/bootstrap-icons/icons/{calendar3,calendar-check,calendar-heart,calendar-week,clipboard-check,clipboard2-check,clipboard2-pulse,flag,pie-chart,credit-card,piggy-bank,heart,chat-square-text,chat-dots,droplet,megaphone,gear,person,person-plus,people,door-open}{,-fill}.svg',
    '/node_modules/bootstrap-icons/icons/{file-earmark-text,file-earmark-arrow-down,basket,gift,lightbulb,arrow-down-left-circle,house-door,moon-stars,book,heart-pulse,bag,sun,clock,alarm,folder,sticky,pencil,wallet,car-front,cup-hot,palette,phone,phone-vibrate,lightning-charge,tree,check-circle,music-player,emoji-smile,brush,fire,lock,star}{,-fill}.svg',
    '/node_modules/bootstrap-icons/icons/{airplane,archive,balloon-heart,bandaid,bell,briefcase,cloud-arrow-down,envelope,exclamation-circle,file-earmark-pdf,question-circle,eye,eye-slash,info-circle,shield-check,tag,trash3}{,-fill}.svg',
  ],
  { eager: true, query: '?raw', import: 'default' },
);

const symbols = new Map(
  Object.entries(files).map(([path, svg]) => {
    const name = path.split('/').at(-1).replace('.svg', '');
    const [, viewBox] = svg.match(/viewBox="([^"]+)"/);
    const shape = svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'));
    return [name, `<symbol id="icon-${name}" viewBox="${viewBox}">${shape}</symbol>`];
  }),
);

/** Folha com todos os desenhos. Vai uma vez no começo da página. `names` leva só alguns. */
export const iconSheet = (names = [...symbols.keys()]) =>
  raw(`<svg hidden aria-hidden="true">${names.map((name) => symbols.get(name) || '').join('')}</svg>`);

export const icon = (name, className = '') =>
  h`<svg class="icon ${className}" aria-hidden="true"><use href="#icon-${name}"></use></svg>`;

const fillOf = (name) => (name === 'bank' ? 'bank2' : `${name}-fill`);

// A cor de cada desenho, pelo que ele diz. O que não está aqui fica no marrom.
const TONES = {
  blue: [
    'universal-access',
    'cloud-arrow-down',
    'airplane',
    'briefcase',
    'droplet',
    'calendar3',
    'clock',
    'moon-stars',
    'book',
    'phone',
    'display',
  ],
  purple: [
    'chat-dots',
    'flower1',
    'palette',
    'music-player',
    'emoji-smile',
    'chat-square-text',
    'brush',
    'gift',
    'star',
  ],
  pink: ['heart', 'heart-pulse', 'balloon-heart', 'bandaid', 'calendar-heart'],
  red: ['trash3', 'capsule', 'bell', 'alarm', 'exclamation-circle', 'fire'],
  orange: ['megaphone', 'cup-hot', 'basket', 'bag', 'car-front', 'bicycle', 'lightning-charge'],
  yellow: ['sun', 'lightbulb', 'flag', 'tag'],
  green: ['wallet', 'piggy-bank', 'tree', 'check-circle', 'clipboard2-check', 'clipboard-check', 'cash-coin'],
  teal: ['eye', 'house-door', 'people', 'person', 'bank2', 'credit-card', 'pie-chart', 'bullseye'],
};
const toneOf = new Map(Object.entries(TONES).flatMap(([tone, names]) => names.map((name) => [name, tone])));

/** Dois tons: preenchimento claro embaixo do contorno. Desenho sem versão cheia fica só no contorno. */
export const duo = (name) =>
  h`<span class="duo" data-tone="${toneOf.get(name) || ''}" aria-hidden="true">${symbols.has(fillOf(name)) && icon(fillOf(name), 'fill')}${icon(name)}</span>`;

// A marca do Google não pode mudar de cor nem de forma. É a única cor de fora do app.
export const googleMark = raw(
  '<svg class="icon" viewBox="-1 -1 26 26" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.75 3.28-8.09z"/>' +
    '<path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/>' +
    '<path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.43.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.78.43 3.46 1.18 4.94l3.66-2.84z"/>' +
    '<path fill="#EA4335" d="M12 5.37c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.03 14.97 1 12 1a11 11 0 0 0-9.82 6.06L5.84 9.9C6.71 7.3 9.14 5.37 12 5.37z"/></svg>',
);

const BY_KIND = {
  task: 'clipboard-check',
  event: 'calendar3',
  bill: 'file-earmark-text',
  invoice: 'credit-card',
  income: 'arrow-down-left-circle',
  habit: 'heart',
  pill: 'capsule',
  appointment: 'clipboard2-pulse',
};

// Os nomes guardados na conta são os do app antigo.
const BY_SAVED_NAME = {
  activity: 'lightning-charge',
  apple: 'heart-pulse',
  bag: 'bag',
  bed: 'moon-stars',
  bike: 'bicycle',
  book: 'book',
  calendarCheck: 'calendar-check',
  car: 'car-front',
  check: 'check-circle',
  clock: 'clock',
  coffee: 'cup-hot',
  dumbbell: 'heart-pulse',
  droplet: 'droplet',
  flag: 'flag',
  flower: 'flower1',
  folder: 'folder',
  hair: 'brush',
  heart: 'heart',
  home: 'house-door',
  leaf: 'tree',
  list: 'clipboard2-check',
  meditate: 'flower1',
  moon: 'moon-stars',
  music: 'music-player',
  note: 'sticky',
  palette: 'palette',
  pencil: 'pencil',
  phoneOff: 'phone',
  pie: 'pie-chart',
  pill: 'capsule',
  smile: 'emoji-smile',
  sun: 'sun',
  target: 'bullseye',
  utensils: 'cup-hot',
  wallet: 'wallet',
  water: 'droplet',
};

export const itemIcon = (item) => duo(BY_SAVED_NAME[item.icon] || BY_KIND[item.kind]);

// Nomes usados em release-history.json que os itens guardados não têm.
const BY_NEWS_NAME = {
  alert: 'exclamation-circle',
  bell: 'bell',
  briefcase: 'briefcase',
  calendar: 'calendar3',
  card: 'credit-card',
  chart: 'bar-chart',
  cloud: 'cloud-arrow-down',
  copy: 'copy',
  download: 'download',
  flame: 'fire',
  help: 'question-circle',
  lock: 'lock',
  menuListCheck: 'list-check',
  monitor: 'display',
  more: 'three-dots',
  plus: 'plus-lg',
  receipt: 'receipt',
  repeat: 'arrow-repeat',
  search: 'search',
  shield: 'shield-check',
  sliders: 'sliders',
  sparkles: 'lightbulb',
  star: 'star',
  transfer: 'arrow-left-right',
  undo: 'arrow-counterclockwise',
  upload: 'upload',
  user: 'person',
};

export const newsIcon = (name) => duo(BY_SAVED_NAME[name] || BY_NEWS_NAME[name] || 'lightbulb');
