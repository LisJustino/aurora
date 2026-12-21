// @ts-check

/**
 * Dia do calendário local em `AAAA-MM-DD`, sempre no fuso do aparelho e nunca em UTC.
 * @typedef {string} DayKey
 */

/**
 * @param {number | string} value
 * @returns {string}
 */
export const pad = (value) => String(value).padStart(2, '0');

/**
 * Formata uma `Date` como dia local (usa os getters locais, nunca `toISOString`).
 * @param {Date} [date]
 * @returns {DayKey}
 */
export const dk = (date = new Date()) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/**
 * Lê um dia como meia-noite local (ou o primeiro instante válido desse dia).
 * @param {DayKey} key
 * @returns {Date}
 */
export const pk = (key) => {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
};

/** @returns {DayKey} */
export const today = () => dk();

/**
 * @param {DayKey} key
 * @param {number} amount
 * @returns {DayKey}
 */
export const addDays = (key, amount) => {
  const date = pk(key);
  date.setDate(date.getDate() + amount);
  return dk(date);
};

/**
 * Soma meses; o dia é limitado ao último dia do mês de destino.
 * @param {DayKey} key
 * @param {number} amount
 * @returns {DayKey}
 */
export const addMonths = (key, amount) => {
  const date = pk(key);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + amount);
  date.setDate(Math.min(day, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()));
  return dk(date);
};

export const shiftMonth = (ym, n) => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

export const ymLabel = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return `${MESES_L[m - 1]} de ${y}`;
};

/**
 * Dias inteiros entre dois dias (`a - b`), arredondado para o horário de verão não interferir.
 * @param {DayKey} a
 * @param {DayKey} b
 * @returns {number}
 */
export const dayDiff = (a, b) => Math.round((pk(a).getTime() - pk(b).getTime()) / 864e5);

/**
 * @param {DayKey} key
 * @param {number} [startDay] 0 = domingo, 1 = segunda…
 * @returns {DayKey}
 */
export const weekStart = (key, startDay = 1) => {
  const date = pk(key);
  date.setDate(date.getDate() - ((date.getDay() + 7 - startDay) % 7));
  return dk(date);
};

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Dia local de um instante ou `Date`. Um `AAAA-MM-DD` puro já é dia local e volta igual
 * (`new Date('AAAA-MM-DD')` lê como UTC e recua um dia a oeste de Greenwich).
 * Entrada inválida devolve `''`.
 * @param {string | number | Date} iso
 * @returns {DayKey}
 */
export const isoDay = (iso) => {
  if (typeof iso === 'string' && DAY_KEY_PATTERN.test(iso.trim())) return normalizeDay(iso);
  const date = iso instanceof Date ? iso : new Date(iso);
  return Number.isFinite(date.getTime()) ? dk(date) : '';
};
export const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const MESES_L = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];
export const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/**
 * @param {DayKey} key
 * @returns {string}
 */
export const shortDate = (key) => {
  const date = pk(key);
  return `${date.getDate()} ${MESES[date.getMonth()]}`;
};

/**
 * @param {DayKey} key
 * @returns {string}
 */
export const longDate = (key) => {
  const date = pk(key);
  return `${DIAS[date.getDay()]}, ${date.getDate()} de ${MESES_L[date.getMonth()]}`;
};

/**
 * @param {number} seconds
 * @returns {string} `HH:MM:SS`
 */
export const clock = (seconds) => {
  const value = Math.max(0, Math.floor(seconds));
  return `${pad(Math.floor(value / 3600))}:${pad(Math.floor(value / 60) % 60)}:${pad(value % 60)}`;
};

/**
 * @param {number} seconds
 * @returns {string}
 */
/**
 * Aceita `AAAA-MM-DD` ou `AAAA/M/D` e devolve um dia válido ou `''`.
 * @param {unknown} value
 * @returns {DayKey | ''}
 */
export const normalizeDay = (value) => {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';

  if (DAY_KEY_PATTERN.test(trimmed)) {
    const [year, month, day] = trimmed.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? trimmed : '';
  }

  const cleaned = trimmed.replace(/[^\d]/g, '-').replace(/-+/g, '-');
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(cleaned);
  if (!match) return '';

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return '';
  return `${year}-${pad(month)}-${pad(day)}`;
};

/**
 * @param {unknown} value
 * @returns {value is DayKey}
 */
export const isDay = (value) => {
  const match = typeof value === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [, year, month, day] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  return date.getFullYear() === Number(year) && date.getMonth() === Number(month) - 1 && date.getDate() === Number(day);
};

// "Quinta, 10 de dezembro" (com o ano quando não é o ano de hoje).
export function fullDayLabel(key, today = '') {
  const [y, m, d] = String(key).split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const weekday = date.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '');
  const day = date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
  const year = today && String(today).slice(0, 4) !== String(y) ? ` de ${y}` : '';
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${day}${year}`;
}
