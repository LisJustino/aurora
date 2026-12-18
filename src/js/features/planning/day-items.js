// Itens do dia do Planejar: um único conjunto alimenta a lista do Hoje e todos os
// contadores (frase do dia, selo do arco, células da semana), para a contagem nunca
// contradizer a lista — inclusive os eventos da Agenda Google (etapa 23).
import { DEFAULT_DURATION, normalizeDuration, toMinutes } from './day-blocks.js';
import { isDay } from '../../utils/dates.js';

// Durações da captura ("Adicionar num toque"): 5 min a 3h, 30 min pré-selecionada.
export const CAPTURE_DURATIONS = [5, 15, 30, 45, 60, 90, 120, 180];

// Estado da captura ("Adicionar num toque"): dia de destino (ou 'algum-dia'), com/sem
// hora, hora e duração. Sem dia válido, vale o dia aberto; sem duração válida, 30 min.
export const CAPTURE_SOMEDAY = 'algum-dia';

export function normalizePlanCapture(value, fallbackDay) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const day = source.day === CAPTURE_SOMEDAY ? CAPTURE_SOMEDAY : isDay(source.day) ? source.day : fallbackDay;
  const duration = CAPTURE_DURATIONS.includes(Number(source.duration)) ? Number(source.duration) : DEFAULT_DURATION;
  return {
    title: typeof source.title === 'string' ? source.title : '',
    day,
    withTime: source.withTime === true,
    time: /^\d{2}:\d{2}$/.test(source.time || '') ? source.time : '',
    timeTouched: source.timeTouched === true,
    duration,
  };
}

// Chave do espelho de um evento (a mesma regra de calendarEventTaskKey, em
// app/google-agenda.js): com ela, o evento e a tarefa-espelho contam como um item só.
export function googleEventKey(event) {
  if (!event || typeof event !== 'object') return '';
  const { accountIdentity, calendarId, id } = event;
  if (typeof accountIdentity !== 'string' || !accountIdentity) return '';
  if (typeof calendarId !== 'string' || !calendarId) return '';
  if (typeof id !== 'string' || !id) return '';
  return `google-calendar:${accountIdentity}:${calendarId}:${id}`;
}

const isListItem = (task) => typeof task.list === 'string' && task.list.trim() !== '';
const isMirror = (task) => String(task.groupId || '').startsWith('google-calendar:');

function taskDuration(task, extras) {
  return normalizeDuration(task.duration) || normalizeDuration(extras[task.id]?.duration) || DEFAULT_DURATION;
}

function eventDuration(event) {
  const start = toMinutes(event.time);
  const end = toMinutes(event.end);
  if (start !== null && end !== null && end > start) return end - start;
  return 60;
}

// Tudo o que o dia mostra: tarefas do dia (sem itens de lista e sem espelhos de evento —
// o evento já conta) + eventos da Agenda Google do dia. Com hora primeiro, por hora;
// sem hora depois, na ordem em que entraram.
export function dayItems({ tasks = [], events = [], day, extras = {} }) {
  const items = [];
  const mirrorDone = new Map();
  for (const task of tasks || []) {
    if (isMirror(task)) mirrorDone.set(task.groupId, task.done === true);
  }
  for (const task of tasks || []) {
    if (task.dueDate !== day || isListItem(task) || isMirror(task)) continue;
    items.push({
      kind: 'task',
      id: task.id,
      title: task.title,
      time: task.time || '',
      done: task.done === true,
      duration: taskDuration(task, extras),
      priority: task.priority,
      task,
    });
  }
  for (const event of events || []) {
    if (event.day !== day) continue;
    const key = googleEventKey(event);
    items.push({
      kind: 'event',
      id: key || `google-event:${event.title}:${event.day}:${event.time || ''}`,
      title: event.title,
      time: event.allDay ? '' : event.time || '',
      done: key ? mirrorDone.get(key) === true : false,
      duration: eventDuration(event),
      event,
    });
  }
  return items.sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
}

export function dayItemCounts(items) {
  const total = items.length;
  const done = items.filter((item) => item.done).length;
  return { total, done, open: total - done };
}

// Duração compacta do retorno da captura ("3h30", "1h", "30 min"), como no protótipo.
export function compactDurationLabel(minutes) {
  if (!minutes) return '';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h${String(rest).padStart(2, '0')}` : `${hours}h`;
}

// Carga do dia: soma das durações dos itens (tarefas + eventos). Trajeto ainda não existe
// como campo (Parte 4): quando existir, entra aqui (carga = duração + trajeto).
export function dayLoad(items) {
  return items.reduce((sum, item) => sum + (item.duration || 0), 0);
}

// Pontos da célula da semana: até 3 — verde pelas feitas, vermelho pelas de prioridade
// alta em aberto (nesta ordem). Definido por extensão: o protótipo só diz as cores.
export function weekDayDots({ done = 0, high = 0 } = {}) {
  const dots = Array(Math.min(done, 3)).fill('done');
  while (dots.length < 3 && dots.length - Math.min(done, 3) < high) dots.push('high');
  return dots;
}

// Estatística de um dia para a célula da semana: total, feitas, alta prioridade e carga.
export function weekDayStats({ tasks = [], events = [], day, extras = {} }) {
  const items = dayItems({ tasks, events, day, extras });
  const { total, done } = dayItemCounts(items);
  const high = items.filter((item) => item.kind === 'task' && !item.done && item.priority === 'high').length;
  return {
    day,
    total,
    done,
    high,
    load: dayLoad(items),
    weekend: [0, 6].includes(new Date(`${day}T12:00:00`).getDay()),
  };
}
