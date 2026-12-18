// Tarefa vira compromisso na agenda sem pedir acesso de escrita: o link abre a Agenda Google já preenchida
// (a pessoa confirma lá) e o arquivo .ics abre a agenda do aparelho (no iPhone, o Calendário).
import { DEFAULT_DURATION, normalizeDuration } from './day-blocks.js';

const pad = (value) => String(value).padStart(2, '0');
const compact = (day, time) => `${day.replaceAll('-', '')}T${time.replace(':', '')}00`;

function endOf(day, time, minutes) {
  const [year, month, date] = day.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const end = new Date(year, month - 1, date, hour, minute + minutes);
  return {
    day: `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`,
    time: `${pad(end.getHours())}:${pad(end.getMinutes())}`,
  };
}

const nextDay = (day) => {
  const [year, month, date] = day.split('-').map(Number);
  const next = new Date(year, month - 1, date + 1);
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`;
};

// Período do evento: com hora, dura o tempo da tarefa (30 min se não tiver); sem hora, é o dia inteiro.
export function eventSpan(task) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(task?.dueDate || '')) return null;
  if (!/^\d{2}:\d{2}$/.test(task.time || '')) return { allDay: true, start: task.dueDate, end: nextDay(task.dueDate) };
  const end = endOf(task.dueDate, task.time, normalizeDuration(task.duration) || DEFAULT_DURATION);
  return { allDay: false, start: compact(task.dueDate, task.time), end: compact(end.day, end.time) };
}

export function googleCalendarTemplateUrl(task, timeZone = 'America/Sao_Paulo') {
  const span = eventSpan(task);
  if (!span) return '';
  const dates = span.allDay
    ? `${span.start.replaceAll('-', '')}/${span.end.replaceAll('-', '')}`
    : `${span.start}/${span.end}`;
  const params = new URLSearchParams({ action: 'TEMPLATE', text: String(task.title || '').slice(0, 200), dates });
  if (!span.allDay) params.set('ctz', timeZone);
  if (task.notes) params.set('details', String(task.notes).slice(0, 1000));
  return `https://calendar.google.com/calendar/render?${params}`;
}

// No app instalado no iPhone, um link para fora abre uma janela do Safari por cima do Aurora. Quando a Agenda Google
// passa para o próprio app dela, essa janela fica em branco, e a pessoa volta para uma tela vazia com um X. O endereço
// x-safari-https:// abre o link no Safari de verdade e o Aurora fica como estava.
/** Só o que outsideAppUrl precisa saber do aparelho. */
export function deviceEnvironment(win = globalThis) {
  const nav = win.navigator || {};
  const ua = String(nav.userAgent || '');
  const isIos = /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && Number(nav.maxTouchPoints) > 1);
  const standalone = nav.standalone === true || Boolean(win.matchMedia?.('(display-mode: standalone)')?.matches);
  return { isIos, standalone };
}

export function outsideAppUrl(url, { isIos = false, standalone = false } = {}) {
  return isIos && standalone && /^https:\/\//.test(url) ? `x-safari-${url}` : url;
}

const escapeIcs = (value) =>
  String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');

// Linhas de até 75 caracteres, como pede o formato.
const fold = (line) => {
  const parts = [];
  for (let index = 0; index < line.length; index += 73) parts.push((index ? ' ' : '') + line.slice(index, index + 73));
  return parts.join('\r\n');
};

export function taskIcs(task, { timeZone = 'America/Sao_Paulo', now = new Date() } = {}) {
  const span = eventSpan(task);
  if (!span) return '';
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Aurora//Planejar//PT',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${String(task.id || 'tarefa').replace(/[^\w-]/g, '')}@aurora`,
    `DTSTAMP:${stamp}`,
    span.allDay ? `DTSTART;VALUE=DATE:${span.start.replaceAll('-', '')}` : `DTSTART;TZID=${timeZone}:${span.start}`,
    span.allDay ? `DTEND;VALUE=DATE:${span.end.replaceAll('-', '')}` : `DTEND;TZID=${timeZone}:${span.end}`,
    `SUMMARY:${escapeIcs(task.title)}`,
    ...(task.notes ? [`DESCRIPTION:${escapeIcs(task.notes)}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.map(fold).join('\r\n')}\r\n`;
}
