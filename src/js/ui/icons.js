// Desenhos de linha fina do Lucide (lucide.dev, licença ISC). Cada ícone usado entra uma vez na página e os botões só
// apontam para ele. Os nomes são os do Bootstrap Icons, que já estão guardados nas contas; só as marcas continuam dele.
import { h, raw } from '../utils/dom.js';

const lines = import.meta.glob(
  '/node_modules/lucide-static/icons/{activity,alarm-clock,angry,annoyed,archive,arrow-down-left,arrow-down-up,arrow-left,arrow-left-right,arrow-up-right,balloon,bandage,banknote,battery,battery-full,battery-low,battery-medium,bed,bell,biceps-flexed,bike,bone,book-open,brain,briefcase,brush,calendar,calendar-check,calendar-days,calendar-heart,candy,car-front,chart-column,chart-pie,check,chevron-down,chevron-left,chevron-right,chevrons-up-down,circle-alert,circle-arrow-down,circle-check,circle-question-mark,clipboard-check,clipboard-list,clipboard-plus,clock,cloud-download,cloud-fog,cloud-lightning,cloud-moon,coffee,contrast,copy,credit-card,door-open,download,droplet,droplet-off,droplets,dumbbell,egg,ellipsis,ellipsis-vertical,eye,eye-off,feather,file-down,file-text,flag,flame,flower,folder,footprints,frown,gauge,gift,glass-water,graduation-cap,grip-vertical,heart,heart-crack,heart-pulse,hourglass,house,info,landmark,languages,leaf,lightbulb,link,list-checks,lock,mail,meh,message-circle-more,message-square-text,minus,monitor,moon-star,music,notebook-text,orbit,palette,party-popper,pencil,person-standing,piggy-bank,pill,pipette,pizza,plane,plus,rainbow,receipt,repeat,rotate-ccw,scale,scan-face,search,settings,share,share-2,shield-check,shopping-bag,shopping-basket,sliders-horizontal,smartphone,smile,snowflake,square-plus,star,sticky-note,sun,sunrise,tag,target,text-align-start,thermometer,thermometer-sun,toilet,trash-2,trees,trending-up-down,type,upload,user,user-plus,users,utensils,utensils-crossed,vibrate,wallet,waves,wifi-off,wind,x,zap}.svg',
  { eager: true, query: '?raw', import: 'default' },
);
// As duas marcas não existem no Lucide.
const brands = import.meta.glob('/node_modules/bootstrap-icons/icons/{apple,google}.svg', {
  eager: true,
  query: '?raw',
  import: 'default',
});

/** Onde o nome de cá é outro no Lucide. */
const DRAWN_AS = {
  'flag-fill': 'flag',
  'check-lg': 'check',
  'plus-lg': 'plus',
  'dash-lg': 'minus',
  'x-lg': 'x',
  share: 'share-2',
  'chevron-expand': 'chevrons-up-down',
  'arrow-repeat': 'repeat',
  'arrow-counterclockwise': 'rotate-ccw',
  bank: 'landmark',
  bank2: 'landmark',
  bicycle: 'bike',
  'body-text': 'text-align-start',
  bullseye: 'target',
  capsule: 'pill',
  'cash-coin': 'banknote',
  'circle-half': 'contrast',
  moisture: 'droplets',
  eyedropper: 'pipette',
  flower1: 'flower',
  fonts: 'type',
  'hourglass-split': 'hourglass',
  'journal-text': 'notebook-text',
  'link-45deg': 'link',
  'list-check': 'list-checks',
  'person-walking': 'footprints',
  'thermometer-half': 'thermometer',
  'universal-access': 'person-standing',
  'bar-chart': 'chart-column',
  display: 'monitor',
  sliders: 'sliders-horizontal',
  'three-dots': 'ellipsis',
  'box-arrow-up': 'share',
  'plus-square': 'square-plus',
  'three-dots-vertical': 'ellipsis-vertical',
  calendar3: 'calendar',
  'calendar-week': 'calendar-days',
  'clipboard2-check': 'clipboard-list',
  'clipboard2-pulse': 'clipboard-plus',
  'pie-chart': 'chart-pie',
  'chat-square-text': 'message-square-text',
  'chat-dots': 'message-circle-more',
  gear: 'settings',
  person: 'user',
  'person-plus': 'user-plus',
  people: 'users',
  'file-earmark-text': 'file-text',
  'file-earmark-arrow-down': 'file-down',
  basket: 'shopping-basket',
  'arrow-down-left-circle': 'circle-arrow-down',
  'house-door': 'house',
  'moon-stars': 'moon-star',
  book: 'book-open',
  bag: 'shopping-bag',
  alarm: 'alarm-clock',
  sticky: 'sticky-note',
  'cup-hot': 'coffee',
  phone: 'smartphone',
  'phone-vibrate': 'vibrate',
  'lightning-charge': 'zap',
  tree: 'trees',
  'check-circle': 'circle-check',
  'music-player': 'music',
  'emoji-smile': 'smile',
  fire: 'flame',
  airplane: 'plane',
  'balloon-heart': 'party-popper',
  bandaid: 'bandage',
  'cloud-arrow-down': 'cloud-download',
  envelope: 'mail',
  'exclamation-circle': 'circle-alert',
  'file-earmark-pdf': 'file-text',
  'question-circle': 'circle-question-mark',
  'eye-slash': 'eye-off',
  'info-circle': 'info',
  trash3: 'trash-2',
};
const ALSO_SAME = [
  'search',
  'grip-vertical',
  'chevron-down',
  'chevron-left',
  'chevron-right',
  'arrow-left',
  'arrow-up-right',
  'arrow-down-left',
  'arrow-left-right',
  'arrow-down-up',
  'wifi-off',
  'wind',
  'copy',
  'download',
  'receipt',
  'upload',
  'calendar-check',
  'calendar-heart',
  'clipboard-check',
  'flag',
  'credit-card',
  'piggy-bank',
  'heart',
  'droplet',
  'door-open',
  'gift',
  'party-popper',
  'lightbulb',
  'heart-pulse',
  'sun',
  'clock',
  'folder',
  'pencil',
  'wallet',
  'car-front',
  'palette',
  'brush',
  'lock',
  'star',
  'sunrise',
  'archive',
  'bell',
  'briefcase',
  'eye',
  'shield-check',
  'tag',
  'activity',
  'angry',
  'annoyed',
  'balloon',
  'battery',
  'battery-full',
  'battery-low',
  'battery-medium',
  'bed',
  'biceps-flexed',
  'bone',
  'brain',
  'candy',
  'cloud-fog',
  'cloud-lightning',
  'cloud-moon',
  'droplet-off',
  'dumbbell',
  'egg',
  'feather',
  'frown',
  'gauge',
  'glass-water',
  'graduation-cap',
  'languages',
  'heart-crack',
  'leaf',
  'meh',
  'orbit',
  'pizza',
  'rainbow',
  'scale',
  'scan-face',
  'snowflake',
  'thermometer-sun',
  'toilet',
  'trending-up-down',
  'utensils',
  'utensils-crossed',
  'waves',
];

const DROP =
  '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5S5 13 5 15a7 7 0 0 0 7 7" />';
const fill = (d) => `<path fill="currentColor" stroke="none" d="${d}" />`;
/** O que o Lucide não tem, feito aqui no mesmo traço e no mesmo quadro de 24. */
const OURS = {
  uterus:
    '<path d="M8 7h8c0 5-2 6-2 10v4h-4v-4c0-4-2-5-2-10Z" /><path d="M8 7C6.5 4 3 4.5 3 8" /><path d="M16 7c1.5-3 5-2.5 5 1" /><circle cx="3.5" cy="10.5" r="1.5" /><circle cx="20.5" cy="10.5" r="1.5" />',
  breasts:
    '<path d="M3 6c-1 6 1 12 5 12 2.5 0 4-2 4-4 0 2 1.5 4 4 4 4 0 6-6 5-12" /><path d="M7.5 13.5h.01" /><path d="M16.5 13.5h.01" />',
  spine:
    '<rect x="8.5" y="2.5" width="7" height="4" rx="1.5" /><rect x="8.5" y="10" width="7" height="4" rx="1.5" /><rect x="8.5" y="17.5" width="7" height="4" rx="1.5" /><path d="M12 6.5V10" /><path d="M12 14v3.5" /><path d="M5 4.5h3.5" /><path d="M15.5 4.5H19" /><path d="M5 12h3.5" /><path d="M15.5 12H19" /><path d="M5 19.5h3.5" /><path d="M15.5 19.5H19" />',
  'drop-spot': `${DROP}<circle cx="12" cy="15.5" r="1.6" fill="currentColor" stroke="none" />`,
  'drop-light': `${DROP}${fill('M5.7 17.5h12.6A7 7 0 0 1 12 22a7 7 0 0 1-6.3-4.5')}`,
  'drop-medium': `${DROP}${fill('M5.3 13h13.4c.2.6.3 1.3.3 2a7 7 0 0 1-14 0c0-.7.1-1.4.3-2')}`,
  'drop-heavy': `${DROP}${fill('M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5S5 13 5 15a7 7 0 0 0 7 7')}`,
};

const nameOfFile = (path) => path.split('/').at(-1).replace('.svg', '');
const inside = (svg) => svg.slice(svg.indexOf('>', svg.indexOf('<svg')) + 1, svg.lastIndexOf('</svg>'));
const shapes = new Map(Object.entries(lines).map(([path, svg]) => [nameOfFile(path), inside(svg)]));
const LINE = 'fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"';

const symbols = new Map([
  ...[...Object.entries(DRAWN_AS), ...ALSO_SAME.map((name) => [name, name])].map(
    ([name, file]) =>
      /** @type {[string, string]} */ ([
        name,
        `<symbol id="icon-${name}" viewBox="0 0 24 24"><g ${name === 'flag-fill' ? LINE.replace('none', 'currentColor') : LINE}>${shapes.get(file)}</g></symbol>`,
      ]),
  ),
  ...Object.entries(OURS).map(
    ([name, shape]) =>
      /** @type {[string, string]} */ ([
        name,
        `<symbol id="icon-${name}" viewBox="0 0 24 24"><g ${LINE}>${shape}</g></symbol>`,
      ]),
  ),
  ...Object.entries(brands).map(([path, svg]) => {
    const name = nameOfFile(path);
    return /** @type {[string, string]} */ ([
      name,
      `<symbol id="icon-${name}" viewBox="0 0 16 16">${inside(svg)}</symbol>`,
    ]);
  }),
]);

/** Folha com todos os desenhos. Vai uma vez no começo da página. `names` leva só alguns. */
export const iconSheet = (names = [...symbols.keys()]) =>
  raw(`<svg hidden aria-hidden="true">${names.map((name) => symbols.get(name) || '').join('')}</svg>`);

export const icon = (name, className = '') =>
  h`<svg class="icon ${className}" aria-hidden="true"><use href="#icon-${name}"></use></svg>`;

// Fora o marrom, só o vermelho de apagar e de atenção.
const DANGER = new Set(['trash3', 'exclamation-circle']);

/** O desenho das listas e dos títulos, na cor do app. */
export const duo = (name) =>
  h`<span class="duo" data-tone="${DANGER.has(name) ? 'red' : ''}" aria-hidden="true">${icon(name)}</span>`;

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

const HUE_BY_KIND = {
  task: 'orange',
  event: 'blue',
  bill: 'purple',
  invoice: 'purple',
  income: 'green',
  habit: 'teal',
  pill: 'pink',
  appointment: 'pink',
};
const HUE_BY_NAME = { water: 'blue', droplet: 'blue', moon: 'purple', bed: 'purple' };

/** A cor de uma coisa do dia, pelo tipo dela. */
export const hueOf = (item) => (item.kind === 'habit' && HUE_BY_NAME[item.icon]) || HUE_BY_KIND[item.kind] || 'orange';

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
  gift: 'gift',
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
