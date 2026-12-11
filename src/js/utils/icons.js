/* Ícones SVG do Aurora (traço de 24×24). Funções puras, sem estado. */
import { esc, raw } from './dom.js';

export const IC = Object.freeze({
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  calendarCheck:
    '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/><path d="m9 15 2 2 4-4"/>',
  book: '<path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H19v17H7.5A2.5 2.5 0 0 0 5 21.5z"/><path d="M5 4.5v17"/><path d="M9 7h6"/>',
  sparkles:
    '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  wallet:
    '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H19v3"/><rect x="3" y="8" width="18" height="12" rx="3"/><circle cx="16.5" cy="14" r="1.2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  circle: '<circle cx="12" cy="12" r="8.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chevDown: '<path d="m6 9 6 6 6-6"/>',
  chevLeft: '<path d="m15 6-6 6 6 6"/>',
  chevRight: '<path d="m9 6 6 6-6 6"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  pencil: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/><path d="M10 11v5M14 11v5"/>',
  droplet: '<path d="M12 3s6 6.2 6 10.5a6 6 0 0 1-12 0C6 9.2 12 3 12 3z"/>',
  dumbbell: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  cloud: '<path d="M7 18a4.5 4.5 0 0 1-.5-9A6 6 0 0 1 18 10a4 4 0 0 1-.5 8z"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  accessibility: '<circle cx="12" cy="4.5" r="1.5"/><path d="M4 8h16M12 8v6m0 0-4 6m4-6 5 6"/>',
  undo: '<path d="M9 7 4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 8h-3"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  inbox: '<path d="M4 13l2.5-8h11L20 13v6H4z"/><path d="M4 13h5l1 2h4l1-2h5"/>',
  scale: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 9.5a5 5 0 0 1 7 0M12 13l2-2.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 0 1 5 1c0 1.8-2.5 2.2-2.5 3.8"/><path d="M12 17.5h.01"/>',
  alert: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.5h.01"/>',
  eye: '<path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/>',
  eyeOff:
    '<path d="m3 3 18 18"/><path d="M10.6 6.2A10.7 10.7 0 0 1 12 6c6.3 0 9.5 6 9.5 6a17 17 0 0 1-3.1 3.8M6.2 6.3C3.8 7.8 2.5 12 2.5 12s3.2 6 9.5 6c.9 0 1.8-.2 2.6-.4"/><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 1 1 8 0v3M12 14v3"/>',
  shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  archive: '<rect x="3" y="4" width="18" height="4.5" rx="1.5"/><path d="M5 8.5V20h14V8.5M10 13h4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  repeat:
    '<path d="M17 3l3 3-3 3"/><path d="M4 11V9a3 3 0 0 1 3-3h13"/><path d="M7 21l-3-3 3-3"/><path d="M20 13v2a3 3 0 0 1-3 3H4"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h4"/>',
  bank: '<path d="M3 10 12 4l9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>',
  bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
  utensils: '<path d="M7 3v8M4 3v5a3 3 0 0 0 6 0V3M7 11v10"/><path d="M17 3c-2 2-2.5 5-2.5 8H17v10"/>',
  car: '<path d="M5 16v-5l2-5h10l2 5v5"/><path d="M3 16h18v3H3zM7 13h.01M17 13h.01"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8" r="1"/>',
  transfer: '<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>',
  trendUp: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
  chart: '<path d="M3 20h18"/><path d="M7 16v-5M12 16V6M17 16v-3"/>',
  leaf: '<path d="M5 19c0-9 5-14 14-14 0 9-5 14-14 14Z"/><path d="M5 19 13 11"/>',
  apple:
    '<path d="M12 8c-2-1.6-6-1-6 3.8 0 4 2.5 8.2 4.6 8.2 1 0 1-.6 1.4-.6s.4.6 1.4.6c2.1 0 4.6-4.2 4.6-8.2C18 7 14 6.4 12 8Z"/><path d="M12 8c0-2.2 1-3.6 3-4.5"/>',
  bone: '<path d="M8.2 8.2 15.8 15.8"/><path d="M7.8 9.5a2.8 2.8 0 1 1-3.9-3.9 2.8 2.8 0 0 1 3.9 3.9ZM20.1 18.4a2.8 2.8 0 1 1-3.9-3.9 2.8 2.8 0 0 1 3.9 3.9Z"/><path d="M8 8l8 8"/>',
  bed: '<path d="M3 18V6.5"/><path d="M3 14h18v4"/><path d="M21 14v-1.500a3 3 0 0 0-3-3h-7V14"/><circle cx="7" cy="11" r="1.7"/>',
  bike: '<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16 9.5 8H14l4 8"/><path d="M9.5 8 12 16h-6M14 8l-1.5-2.500H10"/>',
  meditate:
    '<path d="M12 4.500c2 2.5 2 6 0 9.5-2-3.5-2-7 0-9.500Z"/><path d="M12 14c-1-3-4-4.5-7.5-4 0 4 3.5 7.5 7.5 7.500s7.5-3.5 7.5-7.500C16 9.5 13 11 12 14Z"/>',
  pill: '<rect x="2.5" y="8.5" width="19" height="7" rx="3.5" transform="rotate(-40 12 12)"/><path d="m9 9 6 6"/>',
  coffee:
    '<path d="M5 9h11v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9Z"/><path d="M16 10h1.500a2.5 2.5 0 0 1 0 5H16"/><path d="M8 3.500v2.500M12 3.500v2.5"/>',
  music: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  palette:
    '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2.2-.5-1.2.2-2.3 1.6-2.300H17a4 4 0 0 0 4-4c0-5-4-9.5-9-9.500Z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10.5" cy="7" r="1"/><circle cx="15.5" cy="8" r="1"/>',
  smile:
    '<circle cx="12" cy="12" r="9"/><path d="M8 14c1 1.6 2.3 2.3 4 2.300s3-.700 4-2.3"/><path d="M9 9.500h.01M15 9.500h.01"/>',
  acne: '<path d="M20 13a8 8 0 1 1-4-7"/><path d="M8.5 10h.01M14.5 10h.01M9 15c1.4 1 4.6 1 6 0"/><circle cx="18" cy="5" r="1.3"/><circle cx="20.5" cy="9" r=".8"/>',
  flower:
    '<circle cx="12" cy="12" r="2"/><path d="M12 10c-4-1-4.5-5.5-1.5-6 2-.3 3 2 1.5 6ZM14 12c1-4 5.5-4.5 6-1.5.3 2-2 3-6 1.5ZM12 14c4 1 4.5 5.5 1.5 6-2 .3-3-2-1.5-6ZM10 12c-1 4-5.5 4.5-6 1.5-.3-2 2-3 6-1.5Z"/>',
  hair: '<path d="M7 21c-1-3 1-5 1-8 0-3-2-4-1-7M12 21c-1-3 1-5 1-8 0-3-2-4-1-7M17 21c-1-3 1-5 1-8 0-3-2-4-1-7"/>',
  ovaries:
    '<path d="M12 7v5M12 12c-2-1-3-4-5-4-2 0-3 2-3 4s1 4 3 4c2 0 3-3 5-4Zm0 0c2-1 3-4 5-4 2 0 3 2 3 4s-1 4-3 4c-2 0-3-3-5-4Z"/><path d="M9 19h6"/>',
  spine: '<path d="M12 3v18"/><path d="M9 5h6M8 8h8M9 11h6M8 14h8M9 17h6M10 20h4"/>',
  stomach: '<path d="M10 3v5c0 2 1 3 3 3h1c3 0 5 2 5 5s-2 5-6 5H9a5 5 0 0 1-5-5c0-2 1-4 3-5V3"/>',
  egg: '<path d="M12 3c-3.5 0-7 5.6-7 11a7 7 0 0 0 14 0c0-5.4-3.5-11-7-11Z"/><circle cx="12" cy="14" r="2"/>',
  wind: '<path d="M3 8h12a2.5 2.5 0 1 0-2.5-2.5"/><path d="M3 12h16a2.5 2.5 0 1 1-2.5 2.5"/><path d="M3 16h8"/>',
  water:
    '<path d="M6 17c0-2 2-4 2-4s2 2 2 4a2 2 0 1 1-4 0Z"/><path d="M14 9c0-2 2-4 2-4s2 2 2 4a2 2 0 1 1-4 0Z"/><path d="M15 19c0-1.5 1.5-3 1.5-3s1.5 1.5 1.5 3a1.5 1.5 0 1 1-3 0Z"/>',
  blood: '<path d="M12 3s-6 6.2-6 10.5a6 6 0 0 0 12 0C18 9.2 12 3 12 3Z"/>',
  // Ícones cheios das telas de exemplo (barra de baixo e círculos de cor).
  fillHome:
    '<path d="M10.6 3.5a2.2 2.2 0 0 1 2.8 0l6.5 5.3c.5.4.8 1 .8 1.7V19a2 2 0 0 1-2 2h-3.5v-5.5a1 1 0 0 0-1-1h-4.4a1 1 0 0 0-1 1V21H5.3a2 2 0 0 1-2-2v-8.5c0-.7.3-1.3.8-1.7z" fill="currentColor" stroke="none"/>',
  fillCalendar:
    '<path d="M7 2.5a1 1 0 0 1 1 1V5h8V3.5a1 1 0 1 1 2 0V5h.5A2.5 2.5 0 0 1 21 7.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18.5v-11A2.5 2.5 0 0 1 5.5 5H6V3.5a1 1 0 0 1 1-1zM5 10v8.5c0 .3.2.5.5.5h13c.3 0 .5-.2.5-.5V10zm10.7 1.8a1 1 0 0 1 0 1.4l-4 4a1 1 0 0 1-1.4 0l-2-2a1 1 0 1 1 1.4-1.4l1.3 1.3 3.3-3.3a1 1 0 0 1 1.4 0z" fill="currentColor" stroke="none"/>',
  fillWallet:
    '<path d="M5.5 4h11A2.5 2.5 0 0 1 19 6.5V7h-.5h.5a2.5 2.5 0 0 1 2.5 2.5v9A2.5 2.5 0 0 1 19 21H5.5A2.5 2.5 0 0 1 3 18.5v-12A2.5 2.5 0 0 1 5.5 4zm11.5 9a1.5 1.5 0 1 0 0 3h1.5a1 1 0 0 0 1-1v-1a1 1 0 0 0-1-1zM5.5 6a.5.5 0 0 0 0 1H17v-.5a.5.5 0 0 0-.5-.5z" fill="currentColor" stroke="none"/>',
  fillLeaf:
    '<path d="M20.3 3.2a1 1 0 0 1 .7.9c.4 7.4-3.3 13.2-9.8 13.9a7.3 7.3 0 0 1-3.6-.5l-2.9 3.2a1 1 0 0 1-1.5-1.4l3-3.2C4 12.4 5.2 8 9 5.6c3-1.9 7.2-2.6 11.3-2.4zM15.7 8.3a1 1 0 0 0-1.4 0l-5 5a1 1 0 1 0 1.4 1.4l5-5a1 1 0 0 0 0-1.4z" fill="currentColor" stroke="none"/>',
  fillFlower:
    '<path d="M12 2.5c1.9 0 3.4 1.6 3.4 3.5v.4l.3-.2a3.4 3.4 0 0 1 4.7 1.2 3.5 3.5 0 0 1-1.2 4.7l-.3.2.3.2a3.5 3.5 0 0 1 1.2 4.7 3.4 3.4 0 0 1-4.7 1.2l-.3-.2v.4a3.4 3.4 0 1 1-6.8 0v-.4l-.3.2a3.4 3.4 0 0 1-4.7-1.2 3.5 3.5 0 0 1 1.2-4.7l.3-.2-.3-.2a3.5 3.5 0 0 1-1.2-4.7 3.4 3.4 0 0 1 4.7-1.2l.3.2V6c0-1.9 1.5-3.5 3.4-3.5zm0 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z" fill="currentColor" stroke="none"/>',
  fillDrop:
    '<path d="M11.3 2.8a1 1 0 0 1 1.4 0C14.6 4.7 19 9.6 19 14a7 7 0 0 1-14 0c0-4.4 4.4-9.3 6.3-11.2z" fill="currentColor" stroke="none"/>',
  fillCheck:
    '<path d="M19.7 6.3a1 1 0 0 1 0 1.4l-9.5 9.5a1 1 0 0 1-1.4 0l-4.5-4.5a1 1 0 1 1 1.4-1.4l3.8 3.8 8.8-8.8a1 1 0 0 1 1.4 0z" fill="currentColor" stroke="none"/>',
  spot: '<path d="M12 5s-4 4.2-4 7.2a4 4 0 0 0 8 0C16 9.2 12 5 12 5Z" fill="currentColor" stroke="none"/>',
  candy:
    '<path d="m7 9-4-3v12l4-3M17 9l4-3v12l-4-3"/><rect x="7" y="8" width="10" height="8" rx="3"/><path d="M10 8v8"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M10.5 18h3"/>',
  phoneOff: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M10.5 18h3"/><path d="m4 4 16 16"/>',
  pie: '<path d="M12 3v9h9a9 9 0 1 1-9-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
  arrowDown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/>',
  arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  refresh:
    '<path d="M20 7v5h-5"/><path d="M4.9 9A7.5 7.5 0 0 1 17.5 6L20 12"/><path d="M4 17v-5h5"/><path d="M19.1 15A7.5 7.5 0 0 1 6.5 18L4 12"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>',
  // Humor do Diário, do mesmo traço: nuvem com chuva, nuvem sobre o meio sol, meio sol, meio sol com raios e sol inteiro.
  moodHard:
    '<path d="M7 14.5a4.5 4.5 0 0 1-.5-9A6 6 0 0 1 18 6.5a4 4 0 0 1-.5 8z"/><path d="m9 17.5-1 2.5M13 17.5l-1 2.5M17 17.5l-1 2.5"/>',
  moodHeavy:
    '<path d="M3 19h18"/><path d="M6.5 19a5.5 5.5 0 0 1 4.5-5.4"/><path d="M12.5 14.5a3 3 0 0 1 .7-5.9 3.6 3.6 0 0 1 6.6 1.2 2.4 2.4 0 0 1-.3 4.7z"/>',
  moodOkay: '<path d="M3 18h18"/><path d="M6.5 18a5.5 5.5 0 0 1 11 0"/>',
  moodGood:
    '<path d="M3 18h18"/><path d="M6.5 18a5.5 5.5 0 0 1 11 0"/><path d="M12 6.5v2M5.8 9.8l1.4 1.4M18.2 9.8l-1.4 1.4"/>',
  moodGreat:
    '<path d="M3 20.5h18"/><circle cx="12" cy="12" r="4"/><path d="M12 3.5V5M5.6 5.6l1.1 1.1M18.4 5.6l-1.1 1.1M3.5 12H5M19 12h1.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="2.5"/><path d="M8 20h8M12 16v4"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  bell: '<path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  note: '<path d="M5 4h14v16H5z"/><path d="M9 9h6M9 13h6M9 17h3"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
  flame: '<path d="M12 3c2.5 3 5 5.5 5 9a5 5 0 1 1-10 0c0-2 1-3.8 2-5 .3 1.4 1.2 2.2 2 2.5C11 7.2 11.4 5 12 3Z"/>',
  snowflake: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5 4.2 16.5"/><path d="m9.5 5 2.5 2 2.5-2M9.5 19l2.5-2 2.5 2"/>',
  bolt: '<path d="M13 3 5.5 13h6l-1 8L18.5 11h-6z"/>',
  brain:
    '<path d="M9.5 5a3 3 0 0 0-3 3c-1.5.5-2.5 2-2.5 3.6a3.5 3.5 0 0 0 2.5 3.4 3 3 0 0 0 5.5 1.5V5a2.5 2.5 0 0 0-2.5 0Z"/><path d="M14.5 5a3 3 0 0 1 3 3c1.5.5 2.5 2 2.5 3.6a3.5 3.5 0 0 1-2.5 3.4A3 3 0 0 1 12 16.5V5a2.5 2.5 0 0 1 2.5 0Z"/>',
});

export const ICON_SIZES = Object.freeze({
  compact: 12,
  inline: 16,
  standard: 18,
  navigation: 20,
  emphasis: 24,
});
export const ICON_STROKE_WIDTH = 1.9;

export function iconSvg(name, size = ICON_SIZES.standard, cls = '') {
  if (typeof name !== 'string' || !Object.hasOwn(IC, name)) {
    throw new RangeError(`Ícone desconhecido: ${String(name)}.`);
  }
  if (!Number.isInteger(size) || size <= 0) {
    throw new RangeError('O tamanho do ícone deve ser um inteiro positivo.');
  }
  if (typeof cls !== 'string') {
    throw new TypeError('A classe adicional do ícone deve ser texto.');
  }
  const className = cls.trim() ? ` ${esc(cls.trim())}` : '';
  return `<svg class="ic${className}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="${ICON_STROKE_WIDTH}" stroke-linecap="round" stroke-linejoin="round"
    aria-hidden="true" focusable="false">${IC[name]}</svg>`;
}

export const icon = (name, size = ICON_SIZES.standard, cls = '') => raw(iconSvg(name, size, cls));
