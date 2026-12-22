import { addDays, dayDiff } from '../../utils/dates.js';
import { cyclePeriodDays } from './period.js';

const RECENT_INTERVAL_LIMIT = 6;
const DEFAULT_PREDICTED_PERIOD_DAYS = 5;
const TYPICAL_CYCLE_MIN = 21;
const TYPICAL_CYCLE_MAX = 35;
const TYPICAL_PERIOD_MIN = 2;
const TYPICAL_PERIOD_MAX = 7;

export function periodDaySet(cycleLog, periods, asOfDate) {
  const days = new Set();
  Object.entries(cycleLog || {}).forEach(([day, log]) => {
    if (['light', 'medium', 'heavy'].includes(log?.flow)) days.add(day);
  });
  (Array.isArray(periods) ? periods : []).forEach((period) => {
    cyclePeriodDays(period.start, period.end, asOfDate).forEach((day) => days.add(day));
  });
  return days;
}

export function cycleStats(cycleLog, periods, asOfDate) {
  const set = periodDaySet(cycleLog, periods, asOfDate);
  const days = [...set].sort();
  const starts = days.filter((day) => !set.has(addDays(day, -1)));
  const intervals = [];
  for (let index = 1; index < starts.length; index += 1) {
    intervals.push(dayDiff(starts[index], starts[index - 1]));
  }

  const recentWindow = intervals.slice(-RECENT_INTERVAL_LIMIT);
  const recentIntervals = recentWindow.filter((length) => length >= 15 && length <= 60);
  const avg = recentIntervals.length
    ? Math.round(recentIntervals.reduce((sum, length) => sum + length, 0) / recentIntervals.length)
    : null;
  const min = recentIntervals.length ? Math.min(...recentIntervals) : null;
  const max = recentIntervals.length ? Math.max(...recentIntervals) : null;
  const variation = min === null ? null : max - min;
  const hasOutOfRangeRecentInterval = recentWindow.some((length) => length < 15 || length > 60);

  return {
    set,
    starts,
    avg,
    min,
    max,
    variation,
    hasOutOfRangeRecentInterval,
    canEstimateFertility: !hasOutOfRangeRecentInterval && variation !== null && variation < 8,
    observedIntervals: recentIntervals.length,
    next: avg && starts.length ? addDays(starts[starts.length - 1], avg) : null,
  };
}

export function cycleDayNumber(day, starts) {
  const previousStart = (Array.isArray(starts) ? starts : []).filter((start) => start <= day).pop();
  return previousStart ? dayDiff(day, previousStart) + 1 : null;
}

export function topSymptoms(cycleLog, asOfDate, getLabel, windowDays = 90, limit = 5) {
  const from = addDays(asOfDate, -windowDays);
  const counts = {};
  Object.entries(cycleLog || {}).forEach(([day, log]) => {
    if (day < from || day > asOfDate) return;
    const entry = log || {};
    ['pain', 'mood', 'digestion', 'skin'].forEach((category) => {
      (entry[category] || []).forEach((value) => {
        const key = `${category}:${value}`;
        counts[key] = (counts[key] || 0) + 1;
      });
    });
    ['energy', 'sleep'].forEach((category) => {
      if (!entry[category]) return;
      const key = `${category}:${entry[category]}`;
      counts[key] = (counts[key] || 0) + 1;
    });
  });
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([key, count]) => {
      const [category, value] = key.split(':');
      return { key, category, value, label: getLabel(category, value), count };
    });
}

export function daysWithSymptom(cycleLog, symptomKey, asOfDate, windowDays = 180) {
  if (typeof symptomKey !== 'string' || !symptomKey.includes(':')) return [];
  const [category, value] = symptomKey.split(':');
  if (!category || !value) return [];
  const from = addDays(asOfDate, -windowDays);
  const matched = [];
  Object.entries(cycleLog || {}).forEach(([day, log]) => {
    if (day < from || day > asOfDate || !log || typeof log !== 'object') return;
    const field = log[category];
    if (Array.isArray(field) ? field.includes(value) : field === value) {
      matched.push(day);
    }
  });
  return matched.sort((a, b) => b.localeCompare(a));
}

export function cycleHistory(starts, periodSet, limit = 12) {
  const sorted = [...(Array.isArray(starts) ? starts : [])].sort();
  const set = periodSet instanceof Set ? periodSet : new Set();
  return sorted
    .map((start, index) => {
      let periodLength = 0;
      while (set.has(addDays(start, periodLength))) periodLength += 1;
      const nextStart = sorted[index + 1] || null;
      return {
        start,
        periodLength,
        length: nextStart ? dayDiff(nextStart, start) : null,
        ongoing: !nextStart,
      };
    })
    .reverse()
    .slice(0, limit);
}

export function nextPeriodRange(stats) {
  const last = stats?.starts?.[stats.starts.length - 1];
  if (!last || !stats.next || !stats.min || !stats.max) return null;
  return {
    from: addDays(last, stats.min),
    to: addDays(last, stats.max),
    single: stats.min === stats.max,
  };
}

// Previsão em faixa: com ciclos que variam, mostra "entre X e Y" e o dia mais provável (a média).
// Ciclos regulares (variação de até 3 dias) ficam com uma data só, porque a faixa seria pequena.
const REGULAR_RANGE_DAYS = 3;
export function nextPeriodForecast(stats) {
  const range = nextPeriodRange(stats);
  if (!range) return null;
  const span = dayDiff(range.to, range.from);
  const band = span > REGULAR_RANGE_DAYS;
  return {
    from: range.from,
    to: range.to,
    likely: stats.next,
    band,
    minLength: stats.min,
    maxLength: stats.max,
    // Posição do dia mais provável na faixa, de 0 a 100, para o marcador.
    likelyPercent: band ? Math.round((dayDiff(stats.next, range.from) / span) * 100) : 50,
  };
}

// Padrões em frases curtas, como numa conversa ("Cólica costuma vir durante a menstruação.").
const PATTERN_SUBJECTS = { mood: 'Humor', energy: 'Energia', sleep: 'Sono' };
export function patternSentence(pattern) {
  if (!pattern?.label) return '';
  const when = pattern.bucket === 'period' ? 'durante a menstruação' : 'nos 5 dias antes da menstruação';
  // Humor, energia e sono têm rótulos soltos ("Baixa", "Sensível"); a frase diz de quê.
  const subject = PATTERN_SUBJECTS[pattern.category]
    ? `${PATTERN_SUBJECTS[pattern.category]} ${pattern.label.toLowerCase()}`
    : pattern.label;
  return `${subject} costuma aparecer ${when}.`;
}

const DELAY_LOOKBACK_DAYS = 90;

export function periodDelay(stats, asOfDate) {
  const last = stats?.starts?.[stats.starts.length - 1];
  if (!last || !stats.next || asOfDate <= stats.next) return null;
  if (stats.set.has(asOfDate) || dayDiff(asOfDate, last) > DELAY_LOOKBACK_DAYS) return null;
  const range = nextPeriodRange(stats);
  return {
    days: dayDiff(asOfDate, stats.next),
    insideRange: Boolean(range && asOfDate <= range.to),
  };
}

const PATTERN_ARRAYS = ['pain', 'mood', 'digestion', 'skin'];
const PATTERN_SINGLES = { energy: ['exhausted', 'low'], sleep: ['restless', 'insomnia'] };
const BEFORE_PERIOD_DAYS = 5;
const PATTERN_MIN_COUNT = 3;
const PATTERN_MIN_SHARE = 0.6;

export function symptomPhasePatterns(cycleLog, stats, asOfDate, getLabel) {
  const from = addDays(asOfDate, -365);
  const starts = stats?.starts || [];
  const bucketOf = (day) => {
    if (stats.set.has(day)) return 'period';
    const next = starts.find((start) => start > day);
    if (!next) return null;
    return dayDiff(next, day) <= BEFORE_PERIOD_DAYS ? 'before' : 'other';
  };
  const counts = new Map();
  const add = (day, category, value, bucket) => {
    const key = `${category}:${value}`;
    const entry = counts.get(key) || { category, value, total: 0, period: 0, before: 0, other: 0 };
    entry.total += 1;
    entry[bucket] += 1;
    counts.set(key, entry);
  };
  Object.entries(cycleLog || {}).forEach(([day, log]) => {
    if (day < from || day > asOfDate || !log) return;
    const bucket = bucketOf(day);
    if (!bucket) return;
    PATTERN_ARRAYS.forEach((category) => (log[category] || []).forEach((value) => add(day, category, value, bucket)));
    Object.entries(PATTERN_SINGLES).forEach(([category, values]) => {
      if (values.includes(log[category])) add(day, category, log[category], bucket);
    });
  });
  return [...counts.values()]
    .filter((entry) => entry.total >= PATTERN_MIN_COUNT)
    .map((entry) => {
      const bucket = entry.period >= entry.before ? 'period' : 'before';
      return { ...entry, bucket, inBucket: entry[bucket], share: entry[bucket] / entry.total };
    })
    .filter((entry) => entry.share >= PATTERN_MIN_SHARE)
    .sort((a, b) => b.total - a.total || a.value.localeCompare(b.value))
    .slice(0, 4)
    .map((entry) => ({
      category: entry.category,
      value: entry.value,
      label: getLabel(entry.category, entry.value),
      bucket: entry.bucket,
      count: entry.total,
      inBucket: entry.inBucket,
      percent: Math.round(entry.share * 100),
    }));
}

export function averagePeriodLength(starts, periodSet, limit = RECENT_INTERVAL_LIMIT) {
  const history = cycleHistory(starts, periodSet, 12);
  const lengths = history
    .filter((row) => row.periodLength > 0)
    .slice(0, limit)
    .map((row) => row.periodLength);
  if (!lengths.length) return null;
  const avg = Math.round(lengths.reduce((sum, length) => sum + length, 0) / lengths.length);
  return { avg, count: lengths.length };
}

export function upcomingCycleForecasts(stats, avgPeriod, asOfDate, count = 3) {
  if (!stats?.avg || !stats?.next || !asOfDate || stats.next < asOfDate) return [];
  const periodSpan = Math.max(1, Math.min(avgPeriod || DEFAULT_PREDICTED_PERIOD_DAYS, Math.max(1, stats.avg - 1)));
  const ovulationOffset = stats.avg - 14 - 1;
  const forecasts = [];
  for (let index = 0; index < count; index += 1) {
    const start = addDays(stats.next, stats.avg * index);
    const end = addDays(start, periodSpan - 1);
    const fertile =
      stats.canEstimateFertility && ovulationOffset >= 0
        ? {
            ovulationDay: addDays(start, ovulationOffset),
            fertileStart: addDays(start, Math.max(0, ovulationOffset - 5)),
            fertileEnd: addDays(start, ovulationOffset),
          }
        : null;
    forecasts.push({
      index,
      start,
      end,
      monthKey: start.slice(0, 7),
      periodLength: periodSpan,
      ...fertile,
    });
  }
  return forecasts;
}

// Janela fértil que ainda não terminou: a do ciclo em andamento ou, se já passou, a do próximo.
export function nextFertileWindow(stats, asOfDate) {
  if (!stats?.canEstimateFertility || !stats.avg || !stats.next || stats.next < asOfDate) return null;
  const lastStart = stats.starts?.at(-1);
  const ovulationOffset = stats.avg - 14 - 1;
  if (!lastStart || ovulationOffset < 0) return null;
  for (const start of [lastStart, stats.next]) {
    const end = addDays(start, ovulationOffset);
    if (end >= asOfDate) return { start: addDays(start, Math.max(0, ovulationOffset - 5)), end };
  }
  return null;
}

export function predictedPeriodDaySet(forecasts) {
  const days = new Set();
  (Array.isArray(forecasts) ? forecasts : []).forEach((forecast) => {
    if (!forecast?.start || !forecast?.end) return;
    const span = Math.max(0, dayDiff(forecast.end, forecast.start));
    for (let offset = 0; offset <= span; offset += 1) {
      days.add(addDays(forecast.start, offset));
    }
  });
  return days;
}

export function cycleRegularitySummary(stats, avgPeriodInfo) {
  const avgCycle = stats?.avg ?? null;
  const variation = stats?.variation ?? null;
  const avgPeriod = avgPeriodInfo?.avg ?? null;
  const regular = variation !== null && !stats?.hasOutOfRangeRecentInterval && variation < 8;
  return {
    cycleLength: avgCycle
      ? {
          value: avgCycle,
          inTypicalRange: avgCycle >= TYPICAL_CYCLE_MIN && avgCycle <= TYPICAL_CYCLE_MAX,
          rangeLabel: `${TYPICAL_CYCLE_MIN} a ${TYPICAL_CYCLE_MAX} dias`,
        }
      : null,
    variation:
      variation !== null
        ? {
            value: variation,
            regular,
            hasOutOfRange: Boolean(stats?.hasOutOfRangeRecentInterval),
          }
        : null,
    periodLength: avgPeriod
      ? {
          value: avgPeriod,
          count: avgPeriodInfo.count,
          inTypicalRange: avgPeriod >= TYPICAL_PERIOD_MIN && avgPeriod <= TYPICAL_PERIOD_MAX,
          rangeLabel: `${TYPICAL_PERIOD_MIN} a ${TYPICAL_PERIOD_MAX} dias`,
        }
      : null,
  };
}
