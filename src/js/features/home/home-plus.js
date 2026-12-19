// Regras das partes novas do Início: o que precisa de você hoje e a lista de horas de hoje.
// Funções puras: recebem dados prontos e devolvem textos e listas.

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const isDay = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isTime = (value) => typeof value === 'string' && /^\d{2}:\d{2}$/.test(value);

// "9h", "9h30".
export function hourLabel(time) {
  if (!isTime(time)) return '';
  const [hours, minutes] = time.split(':');
  return minutes === '00' ? `${Number(hours)}h` : `${Number(hours)}h${minutes}`;
}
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

// Fase do dia: manhã (das 5h às 12h), tarde (até 18h) e noite. Usada pela tela do Ciclo.
export function dayPhase(hour) {
  if (!Number.isFinite(hour)) return 'day';
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  return 'evening';
}

/**
 * "Seu dia em horas" em lista (opção 2, parte B): tarefas e eventos com hora, em ordem,
 * incluindo as tarefas já concluídas. Linhas livres e eventos de dia inteiro não entram:
 * os livres não aparecem na lista, e o dia inteiro fica no bloco Hoje.
 * Recebe os blocos já calculados pelo "Meu dia" do Planejar.
 * @param {Array<{kind:string,title:string,start:number,end:number,done?:boolean,id?:string}>} blocks
 * @returns {Array<{kind:string,id:string,title:string,start:number,done:boolean}>}
 */
export function hoursRows(blocks = []) {
  return (Array.isArray(blocks) ? blocks : [])
    .filter((block) => block && (block.kind === 'task' || block.kind === 'event') && Number.isFinite(block.start))
    .map((block) => ({
      kind: block.kind,
      id: block.kind === 'task' ? block.id || '' : '',
      title: block.title,
      start: block.start,
      done: block.kind === 'task' && block.done === true,
    }))
    .sort((a, b) => a.start - b.start);
}
