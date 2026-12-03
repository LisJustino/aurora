import { addDays, dayDiff, isDay } from '../../utils/dates.js';

const MAX_FORECAST_CYCLES = 3;

export function estimatedCyclePhase(day, starts, averageLength, periodDays = new Set(), canEstimateFertility = true) {
  if (!isDay(day)) return '';
  if (periodDays.has(day)) return 'menstruation';
  if (!canEstimateFertility) return '';
  if (!Number.isInteger(averageLength) || averageLength < 15 || averageLength > 60) return '';

  const validStarts = (Array.isArray(starts) ? starts : []).filter(isDay).sort();
  const lastStart = validStarts[validStarts.length - 1];
  if (!lastStart || day < validStarts[0]) return '';

  let cycleStart;
  if (day <= lastStart) {
    cycleStart = validStarts.filter((start) => start <= day).pop();
  } else {
    const offset = Math.floor(dayDiff(day, lastStart) / averageLength);
    if (offset > MAX_FORECAST_CYCLES) return '';
    cycleStart = offset > 0 ? addDays(lastStart, averageLength * offset) : lastStart;
  }
  if (!cycleStart) return '';
  const cycleDay = dayDiff(day, cycleStart) + 1;
  const ovulationDay = averageLength - 14;
  if (cycleDay < 1 || cycleDay >= averageLength || ovulationDay < 1) return '';
  if (cycleDay === ovulationDay) return 'ovulation';
  if (cycleDay >= Math.max(1, ovulationDay - 5) && cycleDay < ovulationDay) return 'fertile';
  return '';
}

export function periodDayNumber(day, periodDays) {
  if (!isDay(day) || !(periodDays instanceof Set) || !periodDays.has(day)) return null;
  let count = 1;
  let cursor = addDays(day, -1);
  while (periodDays.has(cursor) && count < 31) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export function cycleWheelSegments(averageLength, averagePeriodLength = 5, canEstimateFertility = false) {
  if (!Number.isInteger(averageLength) || averageLength < 15 || averageLength > 60) return [];
  const periodDays = Math.max(1, Math.min(averagePeriodLength || 5, Math.min(10, averageLength - 4)));
  const toSegment = (key, label, startDay, endDay) => ({
    key,
    label,
    startDay,
    endDay,
    days: endDay - startDay + 1,
    pct: ((endDay - startDay + 1) / averageLength) * 100,
  });

  if (!canEstimateFertility) {
    return [
      toSegment('period', 'Menstruação', 1, periodDays),
      toSegment('tracking', 'Demais dias', periodDays + 1, averageLength),
    ];
  }

  const ovulationDay = Math.max(periodDays + 2, Math.min(averageLength - 1, averageLength - 14));
  const fertileStart = Math.max(periodDays + 1, ovulationDay - 5);
  const segments = [toSegment('period', 'Menstruação', 1, periodDays)];
  if (fertileStart > periodDays + 1) {
    segments.push(toSegment('follicular', 'Folicular', periodDays + 1, fertileStart - 1));
  }
  segments.push(toSegment('fertile', 'Janela fértil', fertileStart, ovulationDay));
  if (ovulationDay < averageLength) {
    segments.push(toSegment('luteal', 'Lútea', ovulationDay + 1, averageLength));
  }
  return segments;
}

const PHASE_GUIDANCE = Object.freeze({
  menstruation: {
    label: 'Fase menstrual',
    shortLabel: 'Menstruação',
    tone: 'period',
    tip: 'Os níveis de estrogênio e progesterona ficam mais baixos no início do ciclo. Registrar fluxo, dor e energia ajuda a reconhecer o seu ritmo.',
  },
  follicular: {
    label: 'Fase folicular',
    shortLabel: 'Folicular',
    tone: 'follicular',
    tip: 'Após a menstruação, o estrogênio costuma subir gradualmente. Muitas pessoas percebem recuperação gradual de energia e foco nesta fase.',
  },
  fertile: {
    label: 'Janela fértil estimada',
    shortLabel: 'Janela fértil',
    tone: 'fertile',
    tip: 'Período em torno da ovulação estimada, quando secreção cervical mais clara ou aumento de libido podem aparecer. A previsão pode variar e não serve como método contraceptivo.',
  },
  ovulation: {
    label: 'Ovulação estimada',
    shortLabel: 'Ovulação estimada',
    tone: 'ovulation',
    tip: 'Dia estimado de pico hormonal no meio do ciclo. A data real pode variar bastante entre ciclos e não serve como método contraceptivo.',
  },
  luteal: {
    label: 'Fase lútea',
    shortLabel: 'Fase lútea',
    tone: 'luteal',
    tip: 'A progesterona predomina após a ovulação e cai perto do fim do ciclo. Sensibilidade nas mamas, inchaço ou mudanças no sono e humor podem aparecer nos dias antes da menstruação.',
  },
  tracking: {
    label: 'Em acompanhamento',
    shortLabel: 'Acompanhamento',
    tone: 'estimate',
    tip: 'Como os intervalos recentes variaram mais ou ainda estão sendo observados, as fases intermediárias não são estimadas. Continue registrando para acompanhar seu próprio padrão.',
  },
});

export function cyclePhaseDetails({ day, cycleDay, stats }) {
  if (!isDay(day) || !stats) return null;
  if (stats.set?.has(day)) {
    const pDay = periodDayNumber(day, stats.set);
    return {
      key: 'menstruation',
      ...PHASE_GUIDANCE.menstruation,
      periodDay: pDay,
      cycleDay,
    };
  }
  if (!cycleDay) return null;
  if (!stats.avg || !stats.canEstimateFertility) {
    return {
      key: 'tracking',
      ...PHASE_GUIDANCE.tracking,
      periodDay: null,
      cycleDay,
    };
  }
  const calendarPhase = estimatedCyclePhase(day, stats.starts, stats.avg, stats.set, stats.canEstimateFertility);
  if (calendarPhase === 'ovulation') {
    return { key: 'ovulation', ...PHASE_GUIDANCE.ovulation, periodDay: null, cycleDay };
  }
  if (calendarPhase === 'fertile') {
    return { key: 'fertile', ...PHASE_GUIDANCE.fertile, periodDay: null, cycleDay };
  }
  const ovulationDay = stats.avg - 14;
  if (cycleDay < ovulationDay) {
    return { key: 'follicular', ...PHASE_GUIDANCE.follicular, periodDay: null, cycleDay };
  }
  return { key: 'luteal', ...PHASE_GUIDANCE.luteal, periodDay: null, cycleDay };
}
