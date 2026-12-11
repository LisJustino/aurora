// O Ciclo olhando para a frente: avisos quando algo sai do padrão, o que costuma vir nos próximos dias
// pelos registros, a fase de cada dia (para o Planejar) e ideias de hábitos para cada fase.
// Funções puras: recebem os dados e devolvem textos e listas; nada é guardado.
import { addDays, dayDiff, isDay } from '../../utils/dates.js';
import {
  averagePeriodLength,
  cycleDayNumber,
  cycleHistory,
  cycleStats,
  periodDelay,
  predictedPeriodDaySet,
  upcomingCycleForecasts,
} from './calculations.js';
import { cyclePhaseDetails } from './phases.js';

// Referências do material da FEBRASGO para pacientes sobre sangramento uterino anormal:
// ciclo entre 24 e 38 dias, menstruação de até 8 dias, e procurar o médico quando houver sangramento
// entre as menstruações ou depois da relação.
export const CYCLE_REFERENCE = Object.freeze({ cycleMin: 24, cycleMax: 38, periodMax: 8 });
export const CYCLE_ALERT_SOURCE = Object.freeze({
  label: 'FEBRASGO · Sangramento uterino anormal',
  url: 'https://www.febrasgo.org.br/images/pec/WEB_SUA-Febrasgo-paciente.pdf',
});

// Diferença para o seu próprio padrão que já vale um aviso (em dias).
const OWN_PATTERN_GAP = 8;
const SPOT_LOOKBACK_DAYS = 60;
const SPOT_MIN_DAYS = 2;

const plural = (count, one, many) => (count === 1 ? one : many);
const daysText = (count) => `${count} ${plural(count, 'dia', 'dias')}`;

function nearPeriod(day, periodSet, margin = 2) {
  for (let offset = -margin; offset <= margin; offset += 1) {
    if (periodSet.has(addDays(day, offset))) return true;
  }
  return false;
}

// Avisos em palavras simples. Cada um diz o que aconteceu e, quando vale, quando procurar o médico.
// Nada aqui é diagnóstico: só compara os registros com as referências gerais e com o seu próprio padrão.
export function cycleAlerts({ cycleLog, stats, asOfDate, goalKind = 'track', onPill = false }) {
  if (!stats || !isDay(asOfDate) || goalKind === 'pregnant' || !stats.starts?.length) return [];
  const alerts = [];
  const lastStart = stats.starts[stats.starts.length - 1];
  const transition = goalKind === 'perimenopause';
  const transitionNote = transition ? ' Na transição para a menopausa, ciclos irregulares são comuns.' : '';

  // Menstruação longa: a atual (ainda sem fim) ou a última registrada.
  let periodLength = 0;
  while (stats.set.has(addDays(lastStart, periodLength)) && periodLength < 40) periodLength += 1;
  if (periodLength > CYCLE_REFERENCE.periodMax) {
    const ongoing = stats.set.has(asOfDate);
    alerts.push({
      key: 'long-period',
      tone: 'doctor',
      title: ongoing
        ? `Sua menstruação já dura ${daysText(periodLength)}`
        : `Sua última menstruação durou ${daysText(periodLength)}`,
      text: `A referência é de até ${CYCLE_REFERENCE.periodMax} dias.`,
      doctor: 'Menstruação com mais de 8 dias é motivo para procurar o médico.',
    });
  }

  // Atraso em relação à data estimada e ao seu padrão.
  const currentDay = stats.set.has(asOfDate) ? null : cycleDayNumber(asOfDate, stats.starts);
  const delay = onPill ? null : periodDelay(stats, asOfDate);
  if (delay) {
    const pastReference = currentDay && currentDay > CYCLE_REFERENCE.cycleMax;
    alerts.push({
      key: 'late',
      tone: pastReference ? 'doctor' : delay.insideRange ? 'calm' : 'note',
      title: `Menstruação ${daysText(delay.days)} depois da data estimada`,
      text: delay.insideRange
        ? `Ainda está dentro da variação dos seus ciclos (até ${stats.max} dias).`
        : `Já passou do seu ciclo mais longo dos últimos meses (${stats.max} dias). Atrasos podem vir de estresse, mudança de rotina, de peso ou de remédio.${transitionNote} Se houver chance de gravidez, um teste de farmácia tira a dúvida.`,
      doctor: pastReference
        ? `Hoje é o dia ${currentDay} do ciclo, acima de ${CYCLE_REFERENCE.cycleMax} dias. Vale marcar uma consulta.`
        : '',
    });
  } else if (!onPill && currentDay && currentDay > CYCLE_REFERENCE.cycleMax && !stats.next) {
    alerts.push({
      key: 'long-cycle-now',
      tone: 'doctor',
      title: `Hoje é o dia ${currentDay} do ciclo`,
      text: `A referência é de ${CYCLE_REFERENCE.cycleMin} a ${CYCLE_REFERENCE.cycleMax} dias.${transitionNote}`,
      doctor: `Ciclo acima de ${CYCLE_REFERENCE.cycleMax} dias é motivo para conversar com o médico.`,
    });
  }

  // Ciclos completos: fora da referência ou fora do seu próprio padrão.
  if (!onPill) {
    const completed = cycleHistory(stats.starts, stats.set, 12).filter((row) => row.length);
    const last = completed[0];
    if (last) {
      const recent = completed.slice(0, 3);
      const outside = (row) => row.length < CYCLE_REFERENCE.cycleMin || row.length > CYCLE_REFERENCE.cycleMax;
      const outsideCount = recent.filter(outside).length;
      const others = completed.slice(1, 7).map((row) => row.length);
      const ownAverage = others.length >= 2 ? Math.round(others.reduce((a, b) => a + b, 0) / others.length) : null;
      if (outside(last)) {
        const repeated = outsideCount >= 2;
        alerts.push({
          key: 'cycle-range',
          tone: repeated && !transition ? 'doctor' : 'note',
          title: `Seu último ciclo teve ${daysText(last.length)}`,
          text: `A referência é de ${CYCLE_REFERENCE.cycleMin} a ${CYCLE_REFERENCE.cycleMax} dias.${
            repeated ? ` Isso aconteceu em ${outsideCount} dos seus últimos ${recent.length} ciclos.` : ''
          }${transitionNote}`,
          doctor: repeated
            ? 'Quando se repete, vale conversar com o médico.'
            : 'Um ciclo fora da faixa pode acontecer. Se repetir, vale conversar com o médico.',
        });
      } else if (ownAverage && Math.abs(last.length - ownAverage) >= OWN_PATTERN_GAP) {
        const diff = last.length - ownAverage;
        alerts.push({
          key: 'own-pattern',
          tone: 'note',
          title: `Seu último ciclo teve ${daysText(last.length)}`,
          text: `São ${daysText(Math.abs(diff))} a ${diff > 0 ? 'mais' : 'menos'} que o seu normal (${ownAverage} dias).${transitionNote}`,
          doctor: 'Uma mudança isolada pode acontecer. Se continuar nos próximos ciclos, vale contar ao médico.',
        });
      }
    }
  }

  // Escape fora da menstruação nos últimos 60 dias.
  const from = addDays(asOfDate, -SPOT_LOOKBACK_DAYS);
  const spotDays = Object.entries(cycleLog || {}).filter(
    ([day, log]) => day >= from && day <= asOfDate && log?.flow === 'spot' && !nearPeriod(day, stats.set),
  ).length;
  if (spotDays >= SPOT_MIN_DAYS) {
    alerts.push({
      key: 'spotting',
      tone: 'doctor',
      title: `Escape fora da menstruação em ${daysText(spotDays)}`,
      text: `Registrado nos últimos ${SPOT_LOOKBACK_DAYS} dias.${onPill ? ' No começo de uma pílula nova isso é comum.' : ''}`,
      doctor: 'Sangramento entre as menstruações ou depois da relação é motivo para procurar o médico.',
    });
  }

  const order = { doctor: 0, note: 1, calm: 2 };
  return alerts.sort((a, b) => order[a.tone] - order[b.tone]);
}

// ---- O que esperar nos próximos dias ----

const AHEAD_ARRAYS = ['pain', 'mood', 'digestion', 'skin'];
const AHEAD_SINGLES = { energy: ['exhausted', 'low'], sleep: ['restless', 'insomnia', 'short', 'woke'] };
const EARLY_DAYS = 10; // dias do começo do ciclo
const BEFORE_DAYS = 7; // dias antes da próxima menstruação
const MIN_CYCLES = 2;
const MIN_SHARE = 0.5;

function logSignals(log) {
  const out = [];
  AHEAD_ARRAYS.forEach((category) => (log[category] || []).forEach((value) => out.push([category, value])));
  Object.entries(AHEAD_SINGLES).forEach(([category, values]) => {
    if (values.includes(log[category])) out.push([category, log[category]]);
  });
  return out;
}

const listDays = (numbers) => {
  const sorted = [...numbers].sort((a, b) => a - b);
  if (sorted.length === 1) return String(sorted[0]);
  return `${sorted.slice(0, -1).join(', ')} e ${sorted[sorted.length - 1]}`;
};

// Cada sinal com o lugar do ciclo em que costuma aparecer: nos primeiros dias ("dias 1 e 2") ou nos dias
// antes da menstruação ("2 dias antes"). Conta em quantos ciclos diferentes ele apareceu ali.
export function recurringSignals({ cycleLog, stats, asOfDate, getLabel }) {
  if (!stats?.starts?.length || !isDay(asOfDate)) return [];
  const starts = stats.starts;
  const from = addDays(asOfDate, -365);
  const cyclesWithLogs = new Set();
  const seen = new Map();
  Object.entries(cycleLog || {}).forEach(([day, log]) => {
    if (day < from || day > asOfDate || !log || typeof log !== 'object') return;
    const start = starts.filter((item) => item <= day).pop();
    if (!start) return;
    const signals = logSignals(log);
    if (!signals.length) return;
    cyclesWithLogs.add(start);
    const cycleDay = dayDiff(day, start) + 1;
    const next = starts.find((item) => item > day);
    const before = next ? dayDiff(next, day) : null;
    signals.forEach(([category, value]) => {
      const key = `${category}:${value}`;
      const entry = seen.get(key) || { category, value, early: new Map(), before: new Map(), cycles: new Set() };
      entry.cycles.add(start);
      if (cycleDay <= EARLY_DAYS) {
        const set = entry.early.get(cycleDay) || new Set();
        set.add(start);
        entry.early.set(cycleDay, set);
      }
      if (before && before <= BEFORE_DAYS) {
        const set = entry.before.get(before) || new Set();
        set.add(start);
        entry.before.set(before, set);
      }
      seen.set(key, entry);
    });
  });
  const observed = cyclesWithLogs.size;
  if (observed < MIN_CYCLES) return [];
  const need = Math.max(MIN_CYCLES, Math.ceil(observed * MIN_SHARE));
  const result = [];
  seen.forEach((entry) => {
    const pick = (map) => [...map.entries()].filter(([, cycles]) => cycles.size >= need).map(([offset]) => offset);
    const early = pick(entry.early);
    const before = pick(entry.before);
    if (!early.length && !before.length) return;
    const anchor = early.length >= before.length ? 'early' : 'before';
    const offsets = anchor === 'early' ? early : before;
    const map = anchor === 'early' ? entry.early : entry.before;
    const cycles = new Set(offsets.flatMap((offset) => [...map.get(offset)])).size;
    result.push({
      key: `${entry.category}:${entry.value}`,
      category: entry.category,
      value: entry.value,
      label: getLabel(entry.category, entry.value),
      anchor,
      offsets: offsets.sort((a, b) => a - b),
      cycles,
      observed,
    });
  });
  return result.sort((a, b) => b.cycles - a.cycles || a.offsets[0] - b.offsets[0]).slice(0, 6);
}

const SUBJECTS = { energy: 'Energia', sleep: 'Sono', mood: 'Humor' };
function signalName(item) {
  if (SUBJECTS[item.category] && item.category !== 'mood')
    return `${SUBJECTS[item.category]} ${item.label.toLowerCase()}`;
  return item.label;
}

export function signalWhen(item) {
  if (item.anchor === 'early') {
    return item.offsets.length === 1
      ? `no dia ${item.offsets[0]} do ciclo`
      : `nos dias ${listDays(item.offsets)} do ciclo`;
  }
  if (item.offsets.length === 1) {
    return item.offsets[0] === 1 ? 'na véspera da menstruação' : `${item.offsets[0]} dias antes da menstruação`;
  }
  return `de ${listDays(item.offsets)} dias antes da menstruação`;
}

// Os sinais que devem aparecer nos próximos dias, pela previsão. Precisa de uma data estimada à frente.
export function expectedAhead({ cycleLog, stats, asOfDate, getLabel, days = 7 }) {
  if (!stats?.next || !stats.avg || stats.next < asOfDate) return [];
  const signals = recurringSignals({ cycleLog, stats, asOfDate, getLabel });
  if (!signals.length) return [];
  const lastStart = stats.starts[stats.starts.length - 1];
  const window = Array.from({ length: days }, (_, index) => addDays(asOfDate, index));
  const position = (day) => {
    const nextStart = day >= stats.next ? addDays(stats.next, stats.avg) : stats.next;
    const start = day >= stats.next ? stats.next : lastStart;
    return { cycleDay: dayDiff(day, start) + 1, before: dayDiff(nextStart, day) };
  };
  return signals
    .map((item) => {
      const matches = window.filter((day) => {
        const pos = position(day);
        return item.anchor === 'early' ? item.offsets.includes(pos.cycleDay) : item.offsets.includes(pos.before);
      });
      if (!matches.length) return null;
      return {
        ...item,
        name: signalName(item),
        when: signalWhen(item),
        days: matches,
        sentence: `${signalName(item)} costuma vir ${signalWhen(item)}`,
        evidence: `Em ${item.cycles} dos seus ${item.observed} ciclos com registro.`,
      };
    })
    .filter(Boolean)
    .slice(0, 4);
}

// ---- Fase de cada dia (Planejar) ----

// Fase de um dia, passado ou futuro (até 3 ciclos à frente). Menstruação prevista conta como menstruação.
export function cyclePhaseOn(day, stats, predictedPeriodDays = new Set()) {
  if (!isDay(day) || !stats?.starts?.length) return null;
  const registered = stats.set.has(day);
  if (registered || predictedPeriodDays.has(day)) {
    return { key: 'menstruation', label: registered ? 'Menstruação' : 'Menstruação prevista', short: 'Menstr.' };
  }
  if (!stats.avg || !stats.canEstimateFertility) return null;
  const lastStart = stats.starts[stats.starts.length - 1];
  let cycleDay;
  if (day <= lastStart || !stats.next || day < stats.next) {
    cycleDay = cycleDayNumber(day, stats.starts);
  } else {
    const ahead = Math.floor(dayDiff(day, stats.next) / stats.avg);
    if (ahead > 2) return null;
    cycleDay = dayDiff(day, addDays(stats.next, stats.avg * ahead)) + 1;
  }
  if (!cycleDay || cycleDay > stats.avg) return null;
  // Calcula a fase sem o conjunto de dias registrados, já que o dia não é de menstruação.
  const details = cyclePhaseDetails({
    day,
    cycleDay,
    stats: {
      ...stats,
      set: new Set(),
      starts: [...stats.starts, ...(stats.next && day >= stats.next ? [stats.next] : [])],
    },
  });
  if (!details || details.key === 'tracking' || details.key === 'menstruation') return null;
  const SHORT = { follicular: 'Folicular', fertile: 'Fértil', ovulation: 'Ovulação', luteal: 'Lútea' };
  return { key: details.key, label: details.label, short: SHORT[details.key] || details.shortLabel };
}

// Fase de qualquer dia perto de hoje, para quem mostra o ciclo fora da tela do Ciclo (o Planejar).
// Na gravidez e com pílula não há fases para mostrar: devolve null.
export function cyclePhaseCalendar({ cycleLog, cycle, asOfDate, goalKind = 'track', onPill = false }) {
  if (goalKind === 'pregnant' || onPill || !isDay(asOfDate)) return null;
  const stats = cycleStats(cycleLog || {}, cycle || [], asOfDate);
  if (!stats.starts.length) return null;
  const avgPeriod = averagePeriodLength(stats.starts, stats.set);
  const predicted =
    stats.next && stats.next < asOfDate
      ? new Set()
      : predictedPeriodDaySet(upcomingCycleForecasts(stats, avgPeriod?.avg || 5, asOfDate, 3));
  return { stats, phaseOf: (day) => cyclePhaseOn(day, stats, predicted) };
}

// ---- Hábitos que combinam com cada fase ----

// Ideias do catálogo de Hábitos (ids de features/habits/catalog.js). Sugestões gentis, não orientação médica.
export const PHASE_HABIT_IDEAS = Object.freeze({
  menstruation: Object.freeze({
    title: 'Para os dias de menstruação',
    hint: 'Dias para ir com calma: descanso, alongamento e sono.',
    ids: ['plan-rest', 'stretch', 'prepare-for-bed', 'water'],
  }),
  follicular: Object.freeze({
    title: 'Para a fase folicular',
    hint: 'A energia costuma voltar aos poucos: bom momento para começar algo.',
    ids: ['training', 'learn-language', 'try-new-recipe', 'walk'],
  }),
  fertile: Object.freeze({
    title: 'Para a janela fértil',
    hint: 'Muita gente se sente mais disposta: movimento e encontros.',
    ids: ['dance', 'connect', 'outdoor-movement', 'training'],
  }),
  ovulation: Object.freeze({
    title: 'Para os dias da ovulação',
    hint: 'Muita gente se sente mais disposta: movimento e encontros.',
    ids: ['dance', 'connect', 'outdoor-movement', 'training'],
  }),
  luteal: Object.freeze({
    title: 'Para a fase lútea',
    hint: 'Perto da menstruação, rotinas mais leves e sono em dia ajudam.',
    ids: ['walk', 'sleep', 'journal', 'mindful-meal'],
  }),
});

export function phaseHabitIdeas(phaseKey, suggestions, limit = 3) {
  const group = PHASE_HABIT_IDEAS[phaseKey];
  if (!group) return null;
  const byId = new Map((suggestions || []).map((idea) => [idea.id, idea]));
  const ideas = group.ids
    .map((id) => byId.get(id))
    .filter(Boolean)
    .slice(0, limit);
  return ideas.length ? { title: group.title, hint: group.hint, ideas } : null;
}
