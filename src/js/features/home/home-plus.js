// Regras das partes novas do Início: o que precisa de você hoje, a frase do dia pela hora,
// e a linha do tempo de hoje. Funções puras: recebem dados prontos e devolvem textos e listas.

const plural = (count, one, many) => (count === 1 ? one : many);
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const isDay = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isTime = (value) => typeof value === 'string' && /^\d{2}:\d{2}$/.test(value);

// "9h", "9h30".
export function hourLabel(time) {
  if (!isTime(time)) return '';
  const [hours, minutes] = time.split(':');
  return minutes === '00' ? `${Number(hours)}h` : `${Number(hours)}h${minutes}`;
}
const minutesOf = (time) => (isTime(time) ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) : null);
const dayMonth = (key) => (isDay(key) ? `${Number(key.slice(8, 10))} de ${MESES[Number(key.slice(5, 7)) - 1]}` : '');

// Quantos dias faltam até o próximo fechamento do cartão (0 = fecha hoje). Dia 31 cai no último dia do mês.
export function daysUntilClosing(closingDay, todayKey) {
  const day = Number(closingDay);
  if (!Number.isInteger(day) || day < 1 || day > 31 || !isDay(todayKey)) return null;
  const [year, month, date] = todayKey.split('-').map(Number);
  const lastDay = (y, m) => new Date(y, m, 0).getDate();
  const thisMonth = Math.min(day, lastDay(year, month));
  if (date <= thisMonth) return thisMonth - date;
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return lastDay(year, month) - date + Math.min(day, lastDay(nextYear, nextMonth));
}

// Ordem do bloco: o que já passou do prazo, o que vence hoje, o que tem hora hoje e o que fecha logo.
const RANK = Object.freeze({
  billsOverdue: 0,
  billsToday: 1,
  pill: 2,
  appointment: 3,
  closingToday: 4,
  tasksOverdue: 5,
  closingTomorrow: 6,
});

/**
 * "O que precisa de você hoje": um bloco só, do mais urgente ao menos urgente.
 * @param {object} input
 * @param {string} input.todayKey AAAA-MM-DD
 * @param {Array<{key:string,date:string,label:string,cents:number}>} [input.dues] Contas e faturas não pagas.
 * @param {Array<{id:string,name:string,closingDay:number}>} [input.cards] Cartões de crédito.
 * @param {{pill:number,active:number}|null} [input.pill] Comprimido de hoje ainda não marcado.
 * @param {Array<{id:string,date:string,time?:string,title:string}>} [input.appointments] Consultas.
 * @param {Array<{id:string,title:string,dueDate:string}>} [input.overdueTasks] Tarefas atrasadas.
 * @param {boolean} [input.hidden] Valores das Finanças ocultos.
 * @param {(cents:number)=>string} [input.money]
 */
export function needsYouItems({
  todayKey,
  dues = [],
  cards = [],
  pill = null,
  appointments = [],
  overdueTasks = [],
  hidden = false,
  money = (cents) => `R$ ${(cents / 100).toFixed(2).replace('.', ',')}`,
} = {}) {
  if (!isDay(todayKey)) return [];
  const items = [];
  const value = (cents) => (hidden ? '••••' : money(cents));
  const list = Array.isArray(dues) ? dues.filter((item) => isDay(item?.date)) : [];
  const late = list.filter((item) => item.date < todayKey);
  if (late.length === 1) {
    items.push({
      id: 'bills-overdue',
      rank: RANK.billsOverdue,
      tone: 'danger',
      icon: 'wallet',
      text: `${late[0].label} venceu em ${dayMonth(late[0].date)}`,
      detail: `${value(late[0].cents)} ainda não pago`,
      href: '/financas',
      cta: 'Ver',
    });
  } else if (late.length > 1) {
    items.push({
      id: 'bills-overdue',
      rank: RANK.billsOverdue,
      tone: 'danger',
      icon: 'wallet',
      text: `${late.length} contas venceram e não foram pagas`,
      detail: value(late.reduce((sum, item) => sum + (item.cents || 0), 0)),
      href: '/financas',
      cta: 'Ver',
    });
  }
  const dueToday = list.filter((item) => item.date === todayKey);
  if (dueToday.length === 1) {
    items.push({
      id: 'bills-today',
      rank: RANK.billsToday,
      tone: 'warn',
      icon: 'wallet',
      text: `${dueToday[0].label} vence hoje`,
      detail: value(dueToday[0].cents),
      href: '/financas',
      cta: 'Ver',
    });
  } else if (dueToday.length > 1) {
    items.push({
      id: 'bills-today',
      rank: RANK.billsToday,
      tone: 'warn',
      icon: 'wallet',
      text: `${dueToday.length} contas vencem hoje`,
      detail: value(dueToday.reduce((sum, item) => sum + (item.cents || 0), 0)),
      href: '/financas',
      cta: 'Ver',
    });
  }
  if (pill && Number.isInteger(pill.pill)) {
    items.push({
      id: 'pill',
      rank: RANK.pill,
      tone: 'cycle',
      icon: 'pill',
      text: 'Tomar a pílula de hoje',
      detail: `Comprimido ${pill.pill} de ${pill.active}`,
      action: 'cycle-pill-taken',
      cta: 'Tomei',
    });
  }
  const todaysAppointments = (Array.isArray(appointments) ? appointments : [])
    .filter((item) => item?.date === todayKey)
    .sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
  for (const item of todaysAppointments) {
    items.push({
      id: `appointment-${item.id}`,
      rank: RANK.appointment,
      tone: 'cycle',
      icon: 'calendar',
      text: item.time ? `${item.title} às ${hourLabel(item.time)}` : `${item.title} hoje`,
      detail: 'Consulta marcada no Ciclo',
      href: '/ciclo',
      cta: 'Ver',
    });
  }
  for (const card of Array.isArray(cards) ? cards : []) {
    const days = daysUntilClosing(card?.closingDay, todayKey);
    if (days === null || days > 1) continue;
    items.push({
      id: `closing-${card.id}`,
      rank: days === 0 ? RANK.closingToday : RANK.closingTomorrow,
      tone: 'info',
      icon: 'card',
      text: `Fatura ${card.name ? `do ${card.name}` : 'do cartão'} fecha ${days === 0 ? 'hoje' : 'amanhã'}`,
      detail: days === 0 ? 'Compras a partir de amanhã vão para a próxima' : 'Compras de amanhã já vão para a próxima',
      href: '/financas',
      cta: 'Ver',
    });
  }
  const lateTasks = (Array.isArray(overdueTasks) ? overdueTasks : []).filter(Boolean);
  if (lateTasks.length) {
    items.push({
      id: 'tasks-overdue',
      rank: RANK.tasksOverdue,
      tone: 'danger',
      icon: 'alert',
      text:
        lateTasks.length === 1
          ? `${lateTasks[0].title} ficou atrasada`
          : `${lateTasks.length} tarefas ficaram atrasadas`,
      detail: lateTasks.length === 1 ? 'Desde antes de hoje' : lateTasks.map((task) => task.title).join(', '),
      action: 'tasks-reschedule-overdue',
      cta: 'Passar para hoje',
    });
  }
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => a.item.rank - b.item.rank || a.index - b.index)
    .map(({ item }) => item);
}

// Fase do dia para a frase de cima: manhã (das 5h às 12h), tarde (até 18h) e noite.
export function dayPhase(hour) {
  if (!Number.isFinite(hour)) return 'day';
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  return 'evening';
}

const joinNames = (names) =>
  names.length <= 1 ? names[0] || '' : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;

/**
 * A frase do dia logo abaixo da saudação. Manhã: o plano. Tarde: o que vem agora. Noite: o que foi feito
 * e o que passa para amanhã.
 * @param {object} input
 * @param {number} input.hour Hora local.
 * @param {string} [input.now] "HH:MM", para achar o próximo compromisso.
 * @param {Array<{title:string,time:string,allDay?:boolean}>} [input.events] Agenda de hoje.
 * @param {Array<{title:string,time?:string,done?:boolean}>} [input.tasks] Tarefas de hoje e atrasadas.
 * @param {{done:number,total:number}|null} [input.habits]
 * @param {string[]} [input.focus] Títulos das 3 do dia.
 * @returns {{phase:string,text:string,action?:{label:string,action:string}}|null}
 */
export function dayPlanLine({ hour, now = '', events = [], tasks = [], habits = null, focus = [] } = {}) {
  const phase = dayPhase(hour);
  const open = tasks.filter((task) => !task.done);
  const done = tasks.filter((task) => task.done);
  const timedEvents = events.filter((event) => !event.allDay && isTime(event.time));
  const timed = [
    ...timedEvents.map((event) => ({ title: event.title, time: event.time })),
    ...open.filter((task) => isTime(task.time)).map((task) => ({ title: task.title, time: task.time })),
  ].sort((a, b) => a.time.localeCompare(b.time));
  const habitsLeft = habits ? Math.max(0, habits.total - habits.done) : 0;

  if (phase === 'morning') {
    const parts = [];
    if (events.length) parts.push(`${events.length} ${plural(events.length, 'compromisso', 'compromissos')}`);
    if (open.length) parts.push(`${open.length} ${plural(open.length, 'tarefa', 'tarefas')}`);
    if (habitsLeft) parts.push(`${habitsLeft} ${plural(habitsLeft, 'hábito', 'hábitos')}`);
    if (!parts.length) return { phase, text: 'Seu dia está livre. Nada marcado para hoje.' };
    const first = timed[0];
    const lead = `Hoje tem ${joinNames(parts)}.`;
    const firstLine = first ? ` O primeiro é às ${hourLabel(first.time)}: ${first.title}.` : '';
    if (focus.length) return { phase, text: `${lead}${firstLine} As 3 do dia: ${joinNames(focus)}.` };
    return {
      phase,
      text: `${lead}${firstLine}`,
      ...(open.length > 1 ? { action: { label: 'Escolher as 3 do dia', action: 'home-open-my-day' } } : {}),
    };
  }

  if (phase === 'afternoon') {
    const nowMin = minutesOf(now);
    const next = nowMin === null ? timed[0] : timed.find((item) => minutesOf(item.time) >= nowMin);
    const left = [];
    if (open.length) left.push(`${open.length} ${plural(open.length, 'tarefa', 'tarefas')}`);
    if (habitsLeft) left.push(`${habitsLeft} ${plural(habitsLeft, 'hábito', 'hábitos')}`);
    if (!left.length && !next) return { phase, text: 'Tudo do dia já foi feito. Aproveite a tarde.' };
    const nextLine = next ? `Próximo: ${next.title}, às ${hourLabel(next.time)}.` : '';
    const leftLine = left.length
      ? `Ainda ${plural(open.length + habitsLeft, 'falta', 'faltam')} ${joinNames(left)}.`
      : '';
    return { phase, text: [nextLine, leftLine].filter(Boolean).join(' ') };
  }

  const madeParts = [];
  if (done.length) madeParts.push(`${done.length} ${plural(done.length, 'tarefa', 'tarefas')}`);
  if (habits?.done) madeParts.push(`${habits.done} ${plural(habits.done, 'hábito', 'hábitos')}`);
  const made = madeParts.length ? `Hoje você fez ${joinNames(madeParts)}.` : '';
  if (!open.length) return { phase, text: made ? `${made} Nada ficou aberto.` : 'Hoje foi um dia mais calmo.' };
  const openLine = open.length === 1 ? '1 tarefa ficou aberta' : `${open.length} tarefas ficaram abertas`;
  return {
    phase,
    text: made ? `${made} ${openLine}.` : `${openLine} hoje.`,
    action: { label: 'Passar para amanhã', action: 'tasks-move-open-tomorrow' },
  };
}

/**
 * Linha do tempo do Início: o que ainda vem hoje (compromissos e tarefas com hora) e os horários livres
 * entre eles (só quando há algo com hora; o último, sem prazo, vem com open: true). Recebe os blocos e os horários livres já calculados pelo "Meu dia" do Planejar.
 * @param {Array<{kind:string,title:string,start:number,end:number,done?:boolean,id?:string}>} blocks
 * @param {Array<{start:number,end:number}>} slots
 * @param {number} nowMinute Minuto do dia agora.
 * @returns {{rows:Array<object>, past:number}}
 */
// Horário livre só faz sentido entre compromissos: sem nada com hora no dia, não aparece nenhum; depois do último
// compromisso, o livre não tem prazo ("Livre pelo resto do dia" em vez de "Livre até 22h").
function freeRows(live, slots) {
  if (!live.length) return [];
  const lastEnd = Math.max(...live.map((block) => block.end));
  return slots
    .filter((slot) => slot.end - slot.start >= 30)
    .map((slot) => ({ kind: 'free', ...slot, open: slot.start >= lastEnd }));
}
export function timelineRows(blocks = [], slots = [], nowMinute = 0) {
  const live = blocks.filter((block) => block.end > nowMinute && !(block.kind === 'task' && block.done));
  const past = blocks.length - live.length;
  const rows = [
    ...live.map((block) => ({
      kind: block.kind,
      id: block.id || '',
      title: block.title,
      start: block.start,
      end: block.end,
      now: block.start <= nowMinute && block.end > nowMinute,
    })),
    ...freeRows(live, slots),
  ].sort((a, b) => a.start - b.start || (a.kind === 'free' ? 1 : -1));
  return { rows, past };
}
