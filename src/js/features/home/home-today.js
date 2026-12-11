import { say } from '../../utils/voice.js';
// Regras do topo do Início: o sol do dia, a fila de avisos e os sóis pequenos das áreas.
// Funções puras: recebem números já calculados e devolvem textos e listas, sem tocar no estado.

const plural = (count, one, many) => (count === 1 ? one : many);
const count = (value) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

/**
 * O sol grande soma tarefas e hábitos de hoje. Água e Finanças ficam nos sóis pequenos.
 * @returns {{done:number,total:number,complete:boolean,big:string,small:string,detail:string,label:string}|null}
 */
export function homeDaySun({ tasks = {}, habits = null } = {}) {
  const tasksTotal = count(tasks.total);
  const tasksDone = Math.min(count(tasks.done), tasksTotal);
  const habitsTotal = count(habits?.total);
  const habitsDone = Math.min(count(habits?.done), habitsTotal);
  const total = tasksTotal + habitsTotal;
  if (!total) return null;
  const done = tasksDone + habitsDone;
  const complete = done === total;
  const parts = [];
  if (tasksTotal) parts.push(`${tasksDone} ${plural(tasksDone, 'tarefa', 'tarefas')}`);
  if (habitsTotal) parts.push(`${habitsDone} ${plural(habitsDone, 'hábito', 'hábitos')}`);
  const doneWord =
    tasksTotal && habitsTotal
      ? 'feitos'
      : tasksTotal
        ? plural(tasksDone, 'feita', 'feitas')
        : plural(habitsDone, 'feito', 'feitos');
  const detail = complete
    ? say('Dia completo. Bom descanso.', 'Dia completo! Você mandou bem.')
    : `${parts.join(' e ')} ${doneWord}`;
  const left = total - done;
  return {
    done,
    total,
    complete,
    big: `${done} de ${total}`,
    small: complete ? say('tudo feito', 'tudo feito!') : 'para hoje',
    detail,
    label: complete
      ? `Hoje: ${total} de ${total} feitos. Dia completo.`
      : `Hoje: ${done} de ${total} feitos (${parts.join(' e ')}). ${left === 1 ? 'Falta 1' : `Faltam ${left}`}.`,
  };
}

// As pétalas caem só quando o último item do dia é fechado com o Início aberto,
// não a cada nova renderização nem ao abrir um dia que já estava completo.
export function shouldCelebrateDay(previous, current) {
  return Boolean(
    current?.complete && previous && previous.day === current.day && previous.complete === false && current.total > 0,
  );
}

// Ordem da fila: vence hoje > atrasadas > dinheiro > resto; novidades sempre por último.
const NOTICE_RANK = Object.freeze({ today: 0, overdue: 1, money: 2, other: 3, release: 9 });

/**
 * Monta a fila de avisos do Início. Mostra um por vez; fechar ou resolver mostra o próximo.
 * @param {object} input
 * @param {number} [input.billsDueToday] Contas e faturas que vencem hoje.
 * @param {number} [input.billsOverdue] Contas e faturas vencidas e não pagas.
 * @param {number} [input.tasksOverdue] Tarefas com data anterior a hoje.
 * @param {string[]} [input.budgetsOver] Categorias que passaram do limite do mês.
 * @param {string} [input.monthName] Nome do mês, para o aviso de orçamento.
 * @param {{count:number,days:number}|null} [input.billsUpcoming] Contas a vencer nos próximos dias.
 * @param {{never:boolean,days:number}|null} [input.backup] Lembrete de cópia dos dados.
 * @param {boolean} [input.release] Há novidades desde a última visita.
 * @param {number} [input.releaseCount] Quantas mudanças saíram desde a última visita.
 * @param {string[]} [input.dismissed] Ids já fechados hoje.
 */
export function homeNotices({
  billsDueToday = 0,
  billsOverdue = 0,
  tasksOverdue = 0,
  budgetsOver = [],
  monthName = '',
  billsUpcoming = null,
  backup = null,
  release = false,
  releaseCount = 0,
  fullDay = null,
  repeatedFixed = [],
  dismissed = [],
} = {}) {
  const list = [];
  const dueToday = count(billsDueToday);
  if (dueToday) {
    list.push({
      id: 'bills-today',
      rank: NOTICE_RANK.today,
      tone: 'warn',
      icon: 'wallet',
      text: `${dueToday === 1 ? 'Uma conta vence' : `${dueToday} contas vencem`} hoje.`,
      actions: [{ label: 'Ver contas', href: '/financas' }],
    });
  }
  const overdueTasks = count(tasksOverdue);
  if (overdueTasks) {
    list.push({
      id: 'tasks-overdue',
      rank: NOTICE_RANK.overdue,
      tone: 'danger',
      icon: 'alert',
      text: `${overdueTasks} ${plural(overdueTasks, 'tarefa ficou', 'tarefas ficaram')} para trás.`,
      actions: [{ label: 'Passar para hoje', action: 'tasks-reschedule-overdue' }],
    });
  }
  const overdueBills = count(billsOverdue);
  if (overdueBills) {
    list.push({
      id: 'bills-overdue',
      rank: NOTICE_RANK.overdue,
      tone: 'danger',
      icon: 'wallet',
      text: `${overdueBills === 1 ? 'Uma conta venceu' : `${overdueBills} contas venceram`} e ainda não ${overdueBills === 1 ? 'foi paga' : 'foram pagas'}.`,
      actions: [{ label: 'Ver contas', href: '/financas' }],
    });
  }
  if (fullDay) {
    list.push({
      id: 'full-day',
      rank: NOTICE_RANK.overdue,
      tone: 'info',
      icon: 'calendarCheck',
      text: `Hoje tem ${fullDay.total} tarefas. Você costuma concluir ${fullDay.usual}. Quer escolher o que fica para amanhã?`,
      actions: [
        { label: 'Escolher', action: 'tomorrow-pick-open' },
        { label: 'Deixar assim', action: 'home-notice-close' },
      ],
    });
  }
  const over = Array.isArray(budgetsOver) ? budgetsOver.filter(Boolean) : [];
  if (over.length) {
    const month = monthName ? ` de ${monthName}` : ' do mês';
    list.push({
      id: 'budget-over',
      rank: NOTICE_RANK.money,
      tone: 'warn',
      icon: 'chart',
      text:
        over.length === 1
          ? `${over[0]} passou do orçamento${month}.`
          : `${over.length} categorias passaram do orçamento${month}.`,
      actions: [{ label: 'Ver orçamento', href: '/financas' }],
    });
  }
  const repeated = Array.isArray(repeatedFixed) ? repeatedFixed.filter(Boolean) : [];
  if (repeated.length) {
    const month = monthName ? ` em ${monthName}` : ' neste mês';
    list.push({
      id: 'fixed-repeated',
      rank: NOTICE_RANK.money,
      tone: 'warn',
      icon: 'wallet',
      text:
        repeated.length === 1
          ? `${repeated[0]} parece ter sido lançado duas vezes${month}.`
          : `${repeated.length} gastos fixos parecem ter sido lançados duas vezes${month}.`,
      actions: [{ label: 'Ver lançamentos', href: '/financas' }],
    });
  }
  const upcoming = count(billsUpcoming?.count) - dueToday - overdueBills;
  if (upcoming > 0) {
    list.push({
      id: 'bills-upcoming',
      rank: NOTICE_RANK.money,
      tone: 'info',
      icon: 'calendar',
      text: `${upcoming} ${plural(upcoming, 'conta vence', 'contas vencem')} nos próximos ${billsUpcoming.days} dias.`,
      actions: [{ label: 'Ver contas', href: '/financas' }],
    });
  }
  if (backup) {
    list.push({
      id: 'backup',
      rank: NOTICE_RANK.other,
      tone: 'info',
      icon: 'download',
      text: backup.never
        ? 'Você ainda não baixou uma cópia dos seus dados.'
        : `Faz ${backup.days} dias desde a última cópia dos seus dados.`,
      actions: [
        { label: 'Baixar cópia', action: 'export' },
        { label: 'Em 7 dias', action: 'backup-snooze' },
      ],
    });
  }
  if (release) {
    list.push({
      id: 'release',
      rank: NOTICE_RANK.release,
      tone: 'info',
      icon: 'sparkles',
      text:
        releaseCount > 1
          ? `O Aurora tem ${releaseCount} novidades desde a sua última visita.`
          : 'O Aurora tem novidades.',
      actions: [{ label: 'Ver', action: 'release-notes-open' }],
    });
  }
  const closed = new Set(Array.isArray(dismissed) ? dismissed : []);
  return list
    .filter((notice) => !closed.has(notice.id))
    .map((notice, index) => ({ ...notice, order: index }))
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .map(({ order, ...notice }) => notice);
}

const liters = (ml) =>
  `${(Math.round((count(ml) / 1000) * 10) / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L`;

/**
 * Sóis pequenos das áreas ligadas, na ordem Hábitos, Água, Finanças, Ciclo.
 * Cada um traz a fração do arco, o texto do centro e a frase para leitor de tela.
 */
export function homeAreaSuns({ habits = null, water = null, finance = null, cycle = null } = {}) {
  const suns = [];
  if (habits && count(habits.total)) {
    const done = Math.min(count(habits.done), count(habits.total));
    suns.push({
      id: 'habits',
      href: '/habitos',
      name: 'Hábitos',
      value: done,
      total: count(habits.total),
      big: `${done} de ${count(habits.total)}`,
      label: `Hábitos: ${done} de ${count(habits.total)} feitos hoje.`,
    });
  }
  if (water && count(water.goal)) {
    suns.push({
      id: 'water',
      href: '/habitos',
      name: 'Água',
      value: count(water.total),
      total: count(water.goal),
      big: liters(water.total),
      small: `de ${liters(water.goal)}`,
      label: `Água: ${liters(water.total)} de ${liters(water.goal)} hoje.`,
    });
  }
  if (finance && count(finance.monthLimitCents)) {
    // Com limites no mês, o sol mostra quanto do orçamento já foi usado (como na tela de exemplo).
    const limit = count(finance.monthLimitCents);
    const used = count(finance.monthSpentCents);
    const pct = Math.round((used / limit) * 100);
    suns.push({
      id: 'finances',
      href: '/financas',
      name: 'Orçamento',
      value: Math.min(used, limit),
      total: limit,
      big: finance.hidden ? '••' : `${pct}%`,
      small: 'do mês',
      label: finance.hidden ? 'Orçamento: valores ocultos.' : `Orçamento: ${pct}% dos limites do mês usados.`,
    });
  } else if (finance) {
    const spent = count(finance.spentTodayCents);
    const room = count(finance.perDayCents);
    const text = finance.hidden ? '••••' : finance.format(spent);
    suns.push({
      id: 'finances',
      href: '/financas',
      name: 'Finanças',
      // Com orçamento, o arco mostra quanto do valor do dia já foi usado; sem orçamento, fica vazio.
      value: room ? Math.min(spent, room) : 0,
      total: room || 1,
      big: text,
      small: 'hoje',
      label: finance.hidden
        ? 'Finanças: valores ocultos.'
        : `Finanças: ${finance.format(spent)} gastos hoje${room ? ` de ${finance.format(room)} por dia` : ''}.`,
    });
  }
  if (cycle) {
    const day = Number.isFinite(cycle.day) && cycle.day > 0 ? cycle.day : null;
    const length = count(cycle.length) || 28;
    suns.push({
      id: 'cycle',
      href: '/ciclo',
      name: 'Ciclo',
      value: day ? Math.min(day, length) : 0,
      total: length,
      // Sem dia: no modo discreto o número fica escondido; sem registros, o sol convida a registrar.
      big: day ? `Dia ${day}` : cycle.discreet ? '••' : 'Registrar',
      small: !day && cycle.discreet ? 'discreto' : '',
      label: day
        ? `Ciclo: dia ${day}.`
        : cycle.discreet
          ? 'Ciclo: modo discreto.'
          : 'Ciclo: nenhum registro ainda. Abrir para registrar.',
    });
  }
  return suns;
}

const DAY_MS = 86400000;
const dayKeyOf = (value) => (typeof value === 'string' ? value.slice(0, 10) : '');

/**
 * Quantas tarefas a pessoa costuma concluir por dia, olhando as últimas 4 semanas.
 * Conta só os dias em que ela concluiu alguma coisa; com menos de 7 dias assim, ainda não há média.
 * @param {Array<{done?:boolean,doneAt?:string}>} tasks
 * @param {string} todayKey AAAA-MM-DD
 */
export function usualDailyCompletions(tasks, todayKey, { days = 28, minDays = 7 } = {}) {
  const end = Date.parse(`${todayKey}T00:00:00Z`);
  if (!Number.isFinite(end)) return null;
  const start = new Date(end - days * DAY_MS).toISOString().slice(0, 10);
  const perDay = new Map();
  for (const task of Array.isArray(tasks) ? tasks : []) {
    if (!task?.done) continue;
    const key = dayKeyOf(task.doneAt);
    // Hoje fica de fora: o dia ainda não terminou.
    if (!key || key < start || key >= todayKey) continue;
    perDay.set(key, (perDay.get(key) || 0) + 1);
  }
  if (perDay.size < minDays) return null;
  const total = [...perDay.values()].reduce((sum, value) => sum + value, 0);
  return Math.max(1, Math.round(total / perDay.size));
}

// "Dia cheio" só aparece quando hoje passa bem da média da pessoa (ao menos 3 tarefas a mais).
export function fullDayInfo(totalToday, usual) {
  const total = count(totalToday);
  if (!usual || total < usual + 3) return null;
  return { total, usual };
}

// O Início entra no modo da noite a partir das 20h, ou antes disso quando tudo do dia já foi feito.
export function isHomeNight(hour, dayComplete = false) {
  return (Number.isFinite(hour) && hour >= 20) || Boolean(dayComplete);
}

/**
 * Lista de amanhã: tarefas com data de amanhã (as com hora primeiro, em ordem) e hábitos previstos.
 * @returns {{tasks:Array<{id:string,title:string,time:string}>, habits:Array<{id:string,name:string}>}}
 */
export function tomorrowPlan({ tasks = [], habits = [], tomorrowKey, weekday, startedBy = () => true } = {}) {
  const dayTasks = (Array.isArray(tasks) ? tasks : [])
    .filter((task) => !task.done && task.dueDate === tomorrowKey)
    .map((task) => ({ id: task.id, title: task.title, time: typeof task.time === 'string' ? task.time : '' }))
    .sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
  const dayHabits = (Array.isArray(habits) ? habits : [])
    .filter(
      (habit) =>
        (habit.status || 'active') === 'active' &&
        Array.isArray(habit.days) &&
        habit.days.includes(weekday) &&
        startedBy(habit, tomorrowKey),
    )
    .map((habit) => ({ id: habit.id, name: habit.name }));
  return { tasks: dayTasks, habits: dayHabits };
}

/**
 * Três primeiros passos: conta criada, meta de água e primeira tarefa. O sol mostra "1 de 3" logo de início,
 * porque a conta já existe quando a pessoa chega ao Início.
 */
export function firstStepsState({ hasAccount = true, hasWaterGoal = false, hasTask = false } = {}) {
  const steps = [
    { id: 'account', label: 'Criar sua conta', done: Boolean(hasAccount) },
    { id: 'water', label: 'Definir sua meta de água', done: Boolean(hasWaterGoal) },
    { id: 'task', label: 'Criar sua primeira tarefa', done: Boolean(hasTask) },
  ];
  const done = steps.filter((step) => step.done).length;
  return { steps, done, total: steps.length, complete: done === steps.length };
}

const plainText = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

/**
 * Gastos fixos que parecem lançados duas vezes no mês: o fixo já gerou o lançamento do mês
 * e existe outro, feito à mão, com o mesmo valor e a mesma descrição (ou a mesma categoria, quando não há descrição).
 * @returns {string[]} Nome de cada gasto fixo repetido.
 */
export function repeatedFixedExpenses({ recurring = [], tx = [], month } = {}) {
  const list = Array.isArray(tx) ? tx : [];
  const names = [];
  for (const fixed of Array.isArray(recurring) ? recurring : []) {
    if (fixed?.type !== 'out' || fixed.paused) continue;
    const generated = list.some((item) => item.recId === fixed.id && String(item.date || '').startsWith(month));
    if (!generated) continue;
    const fixedDesc = plainText(fixed.desc);
    const manual = list.some(
      (item) =>
        item.type === 'out' &&
        !item.recId &&
        item.cents === fixed.cents &&
        String(item.date || '').startsWith(month) &&
        (fixedDesc ? plainText(item.desc) === fixedDesc : !plainText(item.desc) && item.category === fixed.category),
    );
    if (manual) names.push(String(fixed.desc || fixed.category || 'Gasto fixo').trim());
  }
  return names;
}

export const CHECKIN_ENERGY = Object.freeze([
  ['low', 'Pouca'],
  ['medium', 'Média'],
  ['high', 'Muita'],
]);
export const CHECKIN_TIME = Object.freeze([
  ['30m', 'Pouco'],
  ['2h', 'Algum'],
  ['day', 'Bastante'],
]);

/**
 * Check-in da manhã (das 5h às 12h). Fica na tela até as duas perguntas terem resposta ou a pessoa pular.
 * Com pouco tempo livre, vira "Dia apertado" com as 3 tarefas essenciais, até ser fechado.
 * @returns {{mode:'ask'|'tight'|null, record:object|null}}
 */
export function checkinState({ hour, todayKey, checkins = [] } = {}) {
  const record = (Array.isArray(checkins) ? checkins : []).find((item) => item?.date === todayKey) || null;
  if (record?.dismissed) return { mode: null, record };
  if (record?.energy && record?.time) return { mode: record.time === '30m' ? 'tight' : null, record };
  if (!Number.isFinite(hour) || hour < 5 || hour >= 12) return { mode: null, record };
  return { mode: 'ask', record };
}

const PRIORITY_RANK = { high: 0, normal: 1, low: 2 };

// As 3 essenciais do dia: atrasadas e prioridade alta primeiro, depois as com hora mais cedo.
export function essentialTasks(tasks, todayKey, limit = 3) {
  return (Array.isArray(tasks) ? tasks : [])
    .filter((task) => !task.done && typeof task.dueDate === 'string' && task.dueDate <= todayKey)
    .map((task, index) => ({ task, index }))
    .sort(
      (a, b) =>
        (PRIORITY_RANK[a.task.priority] ?? 1) - (PRIORITY_RANK[b.task.priority] ?? 1) ||
        Number(b.task.dueDate < todayKey) - Number(a.task.dueDate < todayKey) ||
        (a.task.time || '99:99').localeCompare(b.task.time || '99:99') ||
        a.index - b.index,
    )
    .slice(0, limit)
    .map(({ task }) => task);
}
