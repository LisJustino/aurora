import { addDays, dayDiff, DIAS, longDate, MESES_L, pad, pk, shortDate, today } from '../../utils/dates.js';
import { h, raw } from '../../utils/dom.js';
import { icon } from '../../utils/icons.js';
import { emptyState } from '../../utils/empty-state.js';
import {
  averagePeriodLength,
  cycleHistory,
  cycleRegularitySummary,
  daysWithSymptom,
  nextPeriodRange,
  periodDelay,
  predictedPeriodDaySet,
  symptomPhasePatterns,
  upcomingCycleForecasts,
} from './calculations.js';
import { cyclePhaseDetails, cycleWheelSegments } from './phases.js';

const QUICK_FLOW_OPTIONS = [
  ['spot', 'Escape', 'spot'],
  ['light', 'Leve', 'droplet'],
  ['medium', 'Médio', 'water'],
  ['heavy', 'Intenso', 'blood'],
];

const QUICK_ENERGY_OPTIONS = [
  ['exhausted', 'Exausta'],
  ['low', 'Baixa'],
  ['oscillating', 'Oscilante'],
  ['normal', 'Normal'],
  ['high', 'Alta'],
];

const PHASE_QUICK_SYMPTOMS = Object.freeze({
  menstruation: [
    ['pain', 'cramp', 'Cólica'],
    ['pain', 'back', 'Dor nas costas'],
    ['digestion', 'bloat', 'Inchaço'],
    ['mood', 'sensitive', 'Sensível'],
    ['pain', 'head', 'Dor de cabeça'],
    ['digestion', 'sweet', 'Vontade de doce'],
  ],
  follicular: [
    ['mood', 'focused', 'Focada'],
    ['mood', 'energized', 'Com energia'],
    ['mood', 'calm', 'Tranquila'],
    ['skin', 'goodskin', 'Pele boa'],
    ['pain', 'head', 'Dor de cabeça'],
    ['digestion', 'bloat', 'Inchaço'],
  ],
  fertile: [
    ['pain', 'ovary', 'Dor no ovário'],
    ['mood', 'confident', 'Confiante'],
    ['mood', 'happy', 'Feliz'],
    ['skin', 'goodskin', 'Pele boa'],
    ['digestion', 'bloat', 'Inchaço'],
    ['mood', 'sensitive', 'Sensível'],
  ],
  ovulation: [
    ['pain', 'ovary', 'Dor no ovário'],
    ['mood', 'confident', 'Confiante'],
    ['mood', 'energized', 'Com energia'],
    ['skin', 'goodskin', 'Pele boa'],
    ['pain', 'pelvic', 'Dor pélvica'],
    ['mood', 'happy', 'Feliz'],
  ],
  luteal: [
    ['pain', 'breast', 'Seios sensíveis'],
    ['digestion', 'bloat', 'Inchaço'],
    ['mood', 'moodswings', 'Oscilação de humor'],
    ['digestion', 'sweet', 'Vontade de doce'],
    ['skin', 'acne', 'Acne'],
    ['mood', 'sensitive', 'Sensível'],
  ],
  default: [
    ['pain', 'cramp', 'Cólica'],
    ['pain', 'head', 'Dor de cabeça'],
    ['digestion', 'bloat', 'Inchaço'],
    ['mood', 'sensitive', 'Sensível'],
    ['mood', 'calm', 'Tranquila'],
    ['skin', 'acne', 'Acne'],
  ],
});

const WHEEL_RADIUS = 47;
const WHEEL_CIRCUMFERENCE = 2 * Math.PI * WHEEL_RADIUS;

function wheelPoint(dayPosition, totalDays, radius = WHEEL_RADIUS) {
  const ratio = (dayPosition - 0.5) / totalDays;
  const angle = ratio * Math.PI * 2 - Math.PI / 2;
  return {
    x: (60 + radius * Math.cos(angle)).toFixed(2),
    y: (60 + radius * Math.sin(angle)).toFixed(2),
  };
}

function renderCycleWheelSvg({ avg, dn, segments, canEstimateFertility, clamp }) {
  if (!avg) {
    return raw(`
      <svg class="cycle-ring-svg" viewBox="0 0 120 120" aria-hidden="true">
        <circle class="cycle-ring-bg" cx="60" cy="60" r="59" />
        <circle class="cycle-ring-track" cx="60" cy="60" r="${WHEEL_RADIUS}" />
      </svg>
    `);
  }

  const gap = segments.length > 1 ? 3.5 : 0;
  const arcMarkup = segments
    .map((segment) => {
      const length = Math.max(4, (segment.days / avg) * WHEEL_CIRCUMFERENCE - gap);
      const startOffset = ((segment.startDay - 1) / avg) * WHEEL_CIRCUMFERENCE;
      return `<circle class="cycle-wheel-seg is-${segment.key}" cx="60" cy="60" r="${WHEEL_RADIUS}"
        stroke-dasharray="${length.toFixed(2)} ${WHEEL_CIRCUMFERENCE.toFixed(2)}"
        stroke-dashoffset="${(-startOffset).toFixed(2)}"
        transform="rotate(-90 60 60)" />`;
    })
    .join('');

  const ovulationDay = avg - 14;
  const ovulationMarker =
    canEstimateFertility && ovulationDay >= 1 && ovulationDay < avg
      ? (() => {
          const pt = wheelPoint(ovulationDay, avg);
          return `<circle class="cycle-wheel-ovulation" cx="${pt.x}" cy="${pt.y}" r="3.4" />`;
        })()
      : '';

  const clampedDay = clamp(dn, 1, avg);
  const currentPt = wheelPoint(clampedDay, avg);
  const currentMarker = `<circle class="cycle-wheel-pin" cx="${currentPt.x}" cy="${currentPt.y}" r="5" />`;

  return raw(`
    <svg class="cycle-ring-svg" viewBox="0 0 120 120" aria-hidden="true">
      <circle class="cycle-ring-bg" cx="60" cy="60" r="59" />
      <circle class="cycle-ring-track" cx="60" cy="60" r="${WHEEL_RADIUS}" />
      ${arcMarkup}
      ${ovulationMarker}
      ${currentMarker}
    </svg>
  `);
}

function shortMonthName(ym) {
  const month = Number(String(ym || '').split('-')[1]);
  const full = MESES_L[month - 1] || '';
  return full ? full.slice(0, 3) : '';
}

export function renderCycleView({
  S,
  ui,
  gate,
  areaPageTitle,
  cycleStats,
  dayLog,
  cycleDayNumber,
  hasAnyLog,
  cyclePeriodEnd,
  cycleCalendarPhase,
  topSymptoms,
  cycLabel,
  weekStartDay,
  clamp,
  plural,
  cycleLogSummary,
  cycleLogSummaryItems,
  CYC_ICON,
  cap,
  ymLabel,
}) {
  const g = gate('cycle', 'Ciclo');
  if (g) return h`${areaPageTitle('ciclo', 'Ciclo')}${g}`;
  const tdy = today(),
    st = cycleStats(S.cycleLog, S.cycle, tdy),
    sel = ui.cycDay && ui.cycDay <= tdy ? ui.cycDay : tdy,
    log = dayLog(sel);
  const recentSymptoms = topSymptoms(S.cycleLog, tdy, cycLabel);
  const filterSymptoms = topSymptoms(S.cycleLog, tdy, cycLabel, 180, 12);
  const activeSymptomFilter = filterSymptoms.some((item) => item.key === ui.cycSymptomFilter)
    ? ui.cycSymptomFilter
    : '';
  const symptomDays = activeSymptomFilter ? daysWithSymptom(S.cycleLog, activeSymptomFilter, tdy, 180) : [];
  const symptomDaySet = new Set(symptomDays);
  const activeSymptomLabel = filterSymptoms.find((item) => item.key === activeSymptomFilter)?.label || '';
  const ym = ui.calMonth,
    [y, m] = ym.split('-').map(Number),
    first = new Date(y, m - 1, 1),
    nDays = new Date(y, m, 0).getDate();
  const strip = Array.from({ length: 7 }, (_, i) => addDays(tdy, i - 6));
  const dn = cycleDayNumber(sel, st.starts);
  const hasCycleHistory = st.starts.length > 0;
  const hasCycleRecords = Object.values(S.cycleLog).some(hasAnyLog);
  const selectedPeriodIndex = S.cycle.findIndex((period) => period.start <= sel && cyclePeriodEnd(period) >= sel);
  const selectedPeriod = selectedPeriodIndex >= 0 ? S.cycle[selectedPeriodIndex] : null;
  const ongoingPeriodIndex = S.cycle.findIndex((period) => !period.end && period.start <= tdy);
  const ongoingPeriod = ongoingPeriodIndex >= 0 ? S.cycle[ongoingPeriodIndex] : null;
  const avgPeriod = averagePeriodLength(st.starts, st.set);
  const regularity = cycleRegularitySummary(st, avgPeriod);
  const hasPastEstimate = Boolean(st.next && st.next < tdy);
  const forecasts = upcomingCycleForecasts(st, avgPeriod?.avg || 5, tdy, 3);
  const predictedPeriodDays = hasPastEstimate ? new Set() : predictedPeriodDaySet(forecasts);
  const predictedStartDays = new Set(forecasts.map((item) => item.start));
  const selectedPhase = cycleCalendarPhase(sel, st);
  const phaseDetails = cyclePhaseDetails({ day: sel, cycleDay: dn, stats: st });
  const range = nextPeriodRange(st);
  const delay = hasCycleHistory ? periodDelay(st, tdy) : null;
  const daysUntilNext = st.next && !hasPastEstimate ? dayDiff(st.next, tdy) : null;
  const startSoon = Boolean(range && !delay && !st.set.has(tdy) && tdy >= addDays(range.from, -3) && tdy <= range.to);
  const rangeText =
    range && !range.single
      ? `entre ${shortDate(range.from)} e ${shortDate(range.to)}`
      : range
        ? `em ${shortDate(range.from)}`
        : '';

  const phaseBadge = st.set.has(sel)
    ? {
        label: phaseDetails?.periodDay ? `Menstruação · Dia ${phaseDetails.periodDay}` : 'Menstruação',
        tone: 'period',
      }
    : selectedPhase === 'ovulation'
      ? { label: 'Ovulação estimada', tone: 'ovulation' }
      : selectedPhase === 'fertile'
        ? { label: 'Janela fértil', tone: 'fertile' }
        : st.next === sel
          ? { label: 'Início estimado', tone: 'estimate' }
          : phaseDetails
            ? { label: phaseDetails.label, tone: phaseDetails.tone }
            : null;

  const cycleMoment = (() => {
    if (st.set.has(sel)) {
      return [
        phaseDetails?.periodDay ? `Menstruação · Dia ${phaseDetails.periodDay}` : 'Período registrado',
        dn
          ? `Dia ${dn} do ciclo. Este dia faz parte de um período que você registrou.`
          : 'Este dia faz parte de um período que você registrou.',
      ];
    }
    if (sel === tdy && delay) {
      return [
        `Atraso de ${delay.days} ${plural(delay.days, 'dia', 'dias')}`,
        delay.insideRange && range
          ? `Dia ${dn} do ciclo. Ainda está dentro da sua variação habitual (até ${shortDate(range.to)}).`
          : `Dia ${dn} do ciclo. A data estimada já passou; registre quando o fluxo começar.`,
      ];
    }
    if (st.next === sel) {
      return ['Início estimado', 'Veja como as estimativas funcionam no calendário.'];
    }
    if (selectedPhase === 'ovulation') {
      return ['Ovulação estimada', `Dia ${dn} do ciclo. A previsão pode variar e não serve como método contraceptivo.`];
    }
    if (selectedPhase === 'fertile') {
      return [
        'Janela fértil estimada',
        `Dia ${dn} do ciclo. A previsão pode variar e não serve como método contraceptivo.`,
      ];
    }
    if (sel === tdy && daysUntilNext !== null && daysUntilNext > 0 && dn) {
      return [
        daysUntilNext === 1 ? 'Próxima menstruação amanhã' : `Próxima menstruação em ${daysUntilNext} dias`,
        `${phaseDetails ? `${phaseDetails.label} · ` : ''}Dia ${dn} de ${st.avg} dias. Previsto ${rangeText}.`,
      ];
    }
    if (dn) {
      return [
        `Dia ${dn} do ciclo`,
        st.avg
          ? `${phaseDetails ? `${phaseDetails.label} · ` : ''}Ciclo médio de ${st.avg} dias.`
          : 'Acompanhe seu ritmo registrando sintomas ou fluxo quando quiser.',
      ];
    }
    if (hasCycleHistory) {
      return [
        'Sem ciclo iniciado nesta data',
        'Selecione uma data a partir do início registrado para ver o dia do ciclo.',
      ];
    }
    return [
      'Comece pelo primeiro registro',
      'Marque o primeiro dia do fluxo menstrual. Com dois inícios registrados, você poderá ver médias e estimativas.',
    ];
  })();

  const cells = [];
  for (let i = 0; i < (first.getDay() + 7 - weekStartDay()) % 7; i++) cells.push('<span></span>');
  for (let d = 1; d <= nDays; d++) {
    const k = `${ym}-${pad(d)}`,
      fut = k > tdy,
      phase = cycleCalendarPhase(k, st);
    const isPredictedPeriod = !st.set.has(k) && predictedPeriodDays.has(k);
    const isPredictedStart = isPredictedPeriod && predictedStartDays.has(k);
    const phaseLabel =
      phase === 'menstruation'
        ? 'menstruação registrada'
        : isPredictedStart
          ? 'início previsto'
          : isPredictedPeriod
            ? 'menstruação prevista'
            : phase === 'fertile'
              ? 'janela fértil estimada'
              : phase === 'ovulation'
                ? 'ovulação estimada'
                : '';
    const phaseClass = phase ? `phase-${phase}` : '';
    const isSymptomMatch = symptomDaySet.has(k);
    cells.push(
      `<button type="button"
        class="${phaseClass} ${st.set.has(k) ? 'm' : isPredictedPeriod ? `p${isPredictedStart ? ' p-start' : ''}` : ''} ${k === tdy ? 't' : ''} ${k === sel ? 's' : ''} ${hasAnyLog(S.cycleLog[k]) ? 'l' : ''}${isSymptomMatch ? ' is-symptom-match' : ''}" ${fut ? 'disabled' : ''}
        data-action="cyc-day" data-d="${k}"
        aria-label="${d} de ${MESES_L[m - 1]}${phaseLabel ? ', ' + phaseLabel : ''}${hasAnyLog(S.cycleLog[k]) ? ', com registro' : ''}${isSymptomMatch ? `, com ${activeSymptomLabel}` : ''}"><span>${d}</span></button>`,
    );
  }

  const cycleProgress = st.avg && dn ? clamp(Math.round((dn / st.avg) * 100), 0, 100) : 0;
  const wheelSegments = st.avg ? cycleWheelSegments(st.avg, avgPeriod?.avg || 5, st.canEstimateFertility) : [];
  const cycleVariationLabel = st.min === st.max ? 'sem variação' : `variação de ${st.min} a ${st.max} dias`;
  const cycleEstimateNotice = !st.avg
    ? 'Ainda não há registros suficientes para estimar fases do ciclo. As previsões não substituem avaliação profissional nem servem como método contraceptivo.'
    : st.canEstimateFertility
      ? 'Ovulação e janela fértil são estimativas que podem variar. As previsões não substituem avaliação profissional nem servem como método contraceptivo.'
      : st.hasOutOfRangeRecentInterval
        ? 'Há um intervalo recente fora da faixa de 15 a 60 dias usada nos cálculos; por isso, ovulação e janela fértil não são estimadas. As demais previsões não substituem avaliação profissional nem servem como método contraceptivo.'
        : `A variação dos últimos ${st.observedIntervals} intervalos foi de ${st.min} a ${st.max} dias; por isso, ovulação e janela fértil não são estimadas. As demais previsões não substituem avaliação profissional nem servem como método contraceptivo.`;
  const pastEstimateNotice = hasPastEstimate
    ? 'A data estimada já passou. Registre o próximo início quando acontecer para atualizar as previsões.'
    : '';
  const discreet = Boolean(S.settings?.prefs?.cycleDiscreet);
  const history = cycleHistory(st.starts, st.set, 12);
  const completedCycles = history.filter((row) => row.length);
  const ongoingCycleDays = history[0]?.ongoing ? cycleDayNumber(tdy, st.starts) || history[0].periodLength : 0;
  const longestCycle = Math.max(1, ongoingCycleDays, ...completedCycles.map((row) => row.length));
  const patterns = symptomPhasePatterns(S.cycleLog, st, tdy, cycLabel);

  const phasePersonalPattern = (() => {
    if (!phaseDetails || !patterns.length) return null;
    if (phaseDetails.key === 'menstruation') {
      return patterns.find((item) => item.bucket === 'period') || null;
    }
    if (phaseDetails.key === 'luteal' && daysUntilNext !== null && daysUntilNext <= 5) {
      return patterns.find((item) => item.bucket === 'before') || null;
    }
    return null;
  })();

  const recentQuick = recentSymptoms
    .filter((item) => ['pain', 'mood', 'digestion', 'skin'].includes(item.category))
    .slice(0, 4);
  const quickSymptomKeys = new Set(recentQuick.map((item) => `${item.category}:${item.value}`));
  const phaseSuggestions = PHASE_QUICK_SYMPTOMS[phaseDetails?.key] || PHASE_QUICK_SYMPTOMS.default;
  const quickSymptoms = [
    ...recentQuick,
    ...phaseSuggestions
      .filter(([category, value]) => !quickSymptomKeys.has(`${category}:${value}`))
      .map(([category, value, fallbackLabel]) => ({
        key: `${category}:${value}`,
        category,
        value,
        label: cycLabel(category, value) || fallbackLabel,
      })),
  ].slice(0, 6);

  const medicationInUse = Object.entries(S.cycleLog).some(
    ([day, entry]) => day >= addDays(tdy, -14) && typeof entry?.medicationTaken === 'boolean',
  );
  const hasDayLog = hasAnyLog(log);
  const summaryItems = hasDayLog
    ? cycleLogSummaryItems
      ? cycleLogSummaryItems(log)
      : [{ tone: 'meta', icon: CYC_ICON?.flow || 'activity', text: cycleLogSummary(log) }]
    : [];
  const showBackToToday = sel !== tdy || ym !== tdy.slice(0, 7);
  const privacyToggle = h`<button type="button" class="ibtn cycle-discreet-toggle" data-action="cycle-discreet-toggle"
    aria-pressed="${String(discreet)}"
    aria-label="${discreet ? 'Mostrar informações do Ciclo' : 'Ocultar informações do Ciclo'}"
    title="${discreet ? 'Mostrar informações' : 'Modo discreto'}">${icon(discreet ? 'eyeOff' : 'eye', 18)}</button>`;

  const cycleHeaderActions = h`<span class="cycle-page-actions">${privacyToggle}${
    discreet
      ? ''
      : h`<button type="button" class="btn sm primary" data-action="cyc-period-open">${icon(
          'plus',
          16,
        )}Registrar período</button>`
  }</span>`;

  return h`${areaPageTitle('ciclo', 'Ciclo', cycleHeaderActions)}
    ${
      discreet
        ? h`<p class="notice cycle-discreet-note"
      role="status">${icon('eyeOff', 16)}<span>Modo discreto ativado: as informações do Ciclo ficam ocultas. Toque no olho para mostrar.</span></p>`
        : ''
    }
    <div class="cycle-content${discreet ? ' is-discreet' : ''}" ${discreet ? raw('aria-hidden="true" inert') : ''}>
    ${
      !hasCycleHistory && !hasCycleRecords
        ? h`<section class="surface-open cycle-start-empty">${emptyState({
            title: 'Seu ciclo começa no seu tempo.',
            description: 'Registre um período ou uma anotação para começar.',
            action: h`<button type="button" class="btn primary"
              data-action="cyc-period-open">${icon('calendar', 16)}Registrar primeiro período</button>`,
            iconName: 'calendar',
            headingLevel: 'h2',
          })}<div class="cycle-empty-actions"><button type="button" class="btn"
            data-action="cyc-start-today">${icon('plus', 16)}Começou hoje</button><button type="button"
            class="btn ghost" data-action="cyc-period-past">Período anterior</button></div></section>`
        : h`<section class="cycle-overview${hasCycleHistory && dn ? ' has-ring' : ''}" aria-labelledby="cycle-overview-title">${
            hasCycleHistory && dn
              ? h`<div class="cycle-day-ring${st.avg ? '' : ' is-unestimated'}" ${st.avg ? raw(`style="--cycle-progress:${cycleProgress}%"`) : ''}>
                  ${renderCycleWheelSvg({
                    avg: st.avg,
                    dn,
                    segments: wheelSegments,
                    canEstimateFertility: st.canEstimateFertility,
                    clamp,
                  })}
                  <span class="cycle-ring-center">
                    <span class="cycle-ring-kicker">${st.set.has(sel) ? 'Período' : 'Dia'}</span>
                    <b>${dn}</b>
                    <small>${st.avg ? `de ${st.avg} dias` : 'do ciclo'}</small>
                  </span>
                </div>`
              : ''
          }<div class="cycle-overview-body">
            <header class="cycle-overview-head">
              <div class="cycle-overview-copy">
                <div class="cycle-overview-kicker-row">
                  <span class="cycle-overview-kicker">${hasCycleHistory ? (sel === tdy ? 'Seu ciclo hoje' : shortDate(sel)) : 'Primeiros passos'}</span>
                  ${phaseBadge ? h`<span class="cycle-phase-pill is-${phaseBadge.tone}">${phaseBadge.label}</span>` : ''}
                </div>
                <h2 id="cycle-overview-title">${cycleMoment[0]}</h2>
                <p>${cycleMoment[1]}</p>
              </div>
              <div class="cycle-overview-actions">
                ${
                  ongoingPeriod
                    ? h`<button type="button" class="btn primary" data-action="cyc-end-today" data-index="${ongoingPeriodIndex}">${icon('check', 16)}Menstruação terminou</button>`
                    : h`<button type="button" class="btn primary" data-action="cyc-start-today">${icon('plus', 16)}Começou hoje</button>`
                }
                <button type="button" class="btn" data-action="cyc-period-past">Período anterior</button>
              </div>
            </header>
            ${
              hasCycleHistory
                ? st.avg
                  ? h`<div class="cycle-phase-timeline" style="--cycle-pin:${clamp(cycleProgress, 3, 97)}%" aria-hidden="true">
                      <div class="cycle-phase-bar">
                        ${wheelSegments.map(
                          (segment) =>
                            h`<span class="cycle-seg is-${segment.key}" ${raw(`style="flex:${segment.days}"`)}></span>`,
                        )}
                        <span class="cycle-phase-pin"></span>
                      </div>
                      <div class="cycle-phase-legend">
                        ${wheelSegments.map(
                          (segment) =>
                            h`<span class="cycle-phase-legend-item is-${segment.key}" ${raw(`style="flex:${segment.days}"`)}><i aria-hidden="true"></i>${segment.label}</span>`,
                        )}
                      </div>
                    </div>
                    <div class="cycle-overview-metrics">
                      <div class="cycle-metric">
                        <span class="cycle-metric-label">Duração média</span>
                        <div class="cycle-metric-line">
                          <strong class="cycle-metric-value">${st.avg} dias</strong>
                          <small class="cycle-metric-sub">${regularity.variation?.regular ? 'Regular' : 'Variável'} · ${cycleVariationLabel}</small>
                        </div>
                      </div>
                      <div class="cycle-metric">
                        <span class="cycle-metric-label">Período médio</span>
                        <div class="cycle-metric-line">
                          <strong class="cycle-metric-value">${avgPeriod ? `${avgPeriod.avg} ${plural(avgPeriod.avg, 'dia', 'dias')}` : '—'}</strong>
                          <small class="cycle-metric-sub">${avgPeriod ? `${avgPeriod.count} ${plural(avgPeriod.count, 'período', 'períodos')} recentes` : 'Registre os dias'}</small>
                        </div>
                      </div>
                      <div class="cycle-metric">
                        <span class="cycle-metric-label">${hasPastEstimate ? 'Data estimada já passou' : 'Próximo início estimado'}</span>
                        <div class="cycle-metric-line">
                          <strong class="cycle-metric-value">${range && !range.single ? `${shortDate(range.from)} a ${shortDate(range.to)}` : shortDate(st.next)}</strong>
                          <small class="cycle-metric-sub">${hasPastEstimate ? 'Registre quando começar' : daysUntilNext === 0 ? 'Previsto para hoje' : daysUntilNext === 1 ? 'Previsto para amanhã' : daysUntilNext && daysUntilNext > 1 ? `Em ${daysUntilNext} dias` : 'Baseado no histórico'}</small>
                        </div>
                      </div>
                    </div>`
                  : h`<p class="cycle-next-step">Registre o próximo início da menstruação para calcular a duração média e mostrar estimativas.</p>`
                : ''
            }
            ${
              phaseDetails
                ? h`<div class="cycle-phase-insight is-${phaseDetails.tone}">
                    <span class="cycle-phase-insight-icon" aria-hidden="true">${icon(phaseDetails.key === 'menstruation' ? 'droplet' : phaseDetails.key === 'fertile' || phaseDetails.key === 'ovulation' ? 'sparkles' : 'activity', 15)}</span>
                    <div class="cycle-phase-insight-copy">
                      <strong>Sobre esta fase · ${phaseDetails.label}</strong>
                      <p>${phaseDetails.tip}${phasePersonalPattern ? ` Nos seus registros, ${phasePersonalPattern.label.toLowerCase()} costuma aparecer nesta fase (${phasePersonalPattern.inBucket} de ${phasePersonalPattern.count}).` : ''}</p>
                    </div>
                  </div>`
                : ''
            }
          </div></section>`
    }
    ${
      delay
        ? h`<aside class="notice cycle-delay-note"
      role="status">${icon('alert', 18)}<span><b>Passaram ${delay.days} ${plural(delay.days, 'dia', 'dias')} da data estimada.</b> ${delay.insideRange ? `Ainda está dentro da variação dos seus ciclos (até ${shortDate(range.to)}). Registre quando começar.` : 'Atrasos podem ter várias causas. Se continuar, ou se houver chance de gravidez, converse com um profissional de saúde.'}</span></aside>`
        : startSoon
          ? h`<aside
      class="notice cycle-soon-note"
      role="status">${icon('calendar', 18)}<span>Seu início deve acontecer ${rangeText}. As previsões podem variar.</span></aside>`
          : ''
    }
    <div class="cycle-workspace">
      <section class="surface-open cycle-calendar-card">
        <div class="head">
          <button type="button" class="ibtn" data-action="cal-month" data-n="-1" aria-label="Mês anterior">${icon('chevLeft', 20)}</button>
          <div class="cycle-cal-heading">
            <p class="section-kicker">Calendário do ciclo</p>
            <div class="cycle-cal-month-row">
              <h2>${cap(ymLabel(ym))}</h2>
              ${
                showBackToToday
                  ? h`<button type="button" class="cycle-today-jump" data-action="cyc-day" data-d="${tdy}">Hoje</button>`
                  : ''
              }
            </div>
            <p class="cycle-calendar-help">Toque em um dia para consultar ou anotar.</p>
          </div>
          <button type="button" class="ibtn" data-action="cal-month" data-n="1" aria-label="Próximo mês">${icon('chevRight', 20)}</button>
        </div>
        <div class="cal">${raw(
          Array.from({ length: 7 }, (_, i) => `<b>${DIAS[(weekStartDay() + i) % 7]}</b>`).join('') + cells.join(''),
        )}</div>
        ${
          forecasts.length
            ? h`<div class="cycle-forecast-strip" role="group" aria-label="Próximos períodos estimados">
                <span class="cycle-quick-label">Próximas previsões</span>
                <div class="cycle-forecast-chips">${forecasts.map(
                  (item) => h`<button type="button" class="chip cycle-forecast-chip" data-action="cal-jump"
                    data-ym="${item.monthKey}" aria-pressed="${String(ym === item.monthKey)}">
                    <span>${cap(shortMonthName(item.monthKey))}</span>
                    <b>${shortDate(item.start)}${item.end !== item.start ? `–${shortDate(item.end)}` : ''}</b>
                  </button>`,
                )}</div>
              </div>`
            : ''
        }
        <div class="cycle-calendar-legend" role="group" aria-label="Legenda das fases do calendário">
          <span><i class="lg m"></i>Menstruação</span>
          ${
            st.canEstimateFertility
              ? h`<span><i class="lg fertile"></i>Janela fértil</span><span><i
            class="lg ovulation"></i>Ovulação</span>`
              : ''
          }
          ${forecasts.length ? h`<span><i class="lg p"></i>Prevista</span>` : ''}
          <span><i class="lg l"></i>Com registro</span>
        </div>
        ${
          st.canEstimateFertility
            ? h`<p
          class="fine cycle-calendar-disclaimer">Ovulação e janela fértil são estimativas e não servem como método contraceptivo.</p>`
            : ''
        }
        <details id="d-cycle-estimates"
          class="cycle-estimate-notice" ${ui.openDetails['cycle-estimates'] ? raw('open') : ''}>
          <summary><span>${icon('info', 15)}Como as estimativas funcionam</span>${icon('chevDown', 16)}</summary>
          <p>${cycleEstimateNotice}${pastEstimateNotice ? ` ${pastEstimateNotice}` : ''}</p>
        </details>
      </section>
      <section class="surface-open cycle-day-entry" aria-labelledby="cd">
        <div class="cycle-day-header">
          <div class="cycle-day-title-wrap">
            <div class="cycle-day-meta-row">
              <span class="cycle-day-kicker">${sel === tdy ? cap(longDate(sel)) : dn ? `Dia ${dn} do ciclo` : 'Dia selecionado'}</span>
              ${phaseBadge ? h`<span class="cycle-phase-pill is-${phaseBadge.tone}">${phaseBadge.label}</span>` : ''}
            </div>
            <h2 id="cd">${sel === tdy ? 'Hoje' : cap(longDate(sel))}</h2>
          </div>
          ${
            hasDayLog
              ? h`<button type="button" class="btn ghost sm cycle-day-clear" data-action="cyc-clear" title="Limpar registros deste dia">Limpar</button>`
              : ''
          }
        </div>
        <div class="cycle-day-summary-box${hasDayLog ? ' has-log' : ''}">
          ${
            hasDayLog
              ? h`<div class="cycle-day-summary has-tags">${summaryItems.map(
                  (item) =>
                    h`<span class="cycle-log-tag is-${item.tone}">${icon(item.icon, 13)}<span>${item.text}</span></span>`,
                )}</div>`
              : h`<p class="cycle-day-summary">${st.set.has(sel) ? 'Este dia faz parte de um período registrado. Se quiser, use o Registro rápido ou abra o registro completo.' : hasCycleHistory ? 'Nenhum registro ainda neste dia. Use o Registro rápido para marcar fluxo, energia ou sinais.' : 'Ainda não há registro neste dia. Use o Registro rápido para começar.'}</p>`
          }
        </div>
        <details class="cycle-quick-details" id="d-cycle-quick" ${(ui.openDetails['cycle-quick'] ?? sel === tdy) ? raw('open') : ''}>
        <summary><span>Registro rápido</span>${icon('chevDown', 16)}</summary>
        <div class="cycle-quick-flow" role="group" aria-label="Fluxo do dia">
          <span class="cycle-quick-label">Fluxo do dia</span>
          <div class="cycle-quick-flow-grid">
            ${QUICK_FLOW_OPTIONS.map(
              ([value, label, iconName]) => h`<button type="button" class="cycle-quick-flow-btn"
              data-action="cyc-flow-quick" data-v="${value}" aria-pressed="${String(log.flow === value)}">
              <span class="cycle-quick-flow-icon" aria-hidden="true">${icon(iconName, 14)}</span>
              <span>${label}</span>
            </button>`,
            )}
          </div>
        </div>
        <div class="cycle-quick-energy" role="group" aria-label="Energia do dia">
          <span class="cycle-quick-label">Energia</span>
          <div class="cycle-quick-energy-row">
            ${QUICK_ENERGY_OPTIONS.map(
              ([value, label]) => h`<button type="button" class="chip"
              data-action="cyc-single-quick" data-c="energy" data-v="${value}"
              aria-pressed="${String(log.energy === value)}">${label}</button>`,
            )}
          </div>
        </div>
        ${
          quickSymptoms.length
            ? h`<div class="cycle-quick" role="group" aria-label="Registro rápido para este dia"><span
          class="cycle-quick-label">${recentQuick.length ? 'Sinais frequentes' : 'Sinais rápidos'}</span>${quickSymptoms.map(
            (item) => h`<button type="button" class="chip"
          data-action="cyc-quick" data-c="${item.category}" data-v="${item.value}"
          aria-pressed="${String((log[item.category] || []).includes(item.value))}">${item.label}</button>`,
          )}</div>`
            : ''
        }
        </details>
        ${
          sel === tdy && medicationInUse && typeof log.medicationTaken !== 'boolean'
            ? h`<div class="cycle-med-reminder"
          role="group" aria-label="Medicação de hoje"><span
          class="small">Medicação de hoje ainda sem registro.</span><button type="button" class="btn sm"
          data-action="cyc-med-quick" data-v="yes">Tomei</button><button type="button" class="btn sm"
          data-action="cyc-med-quick" data-v="no">Não tomei</button></div>`
            : ''
        }
        ${
          selectedPeriod
            ? h`<div class="cycle-period-tools"
          aria-label="Período menstrual selecionado"><p><b>Período registrado:</b> ${longDate(selectedPeriod.start)}${!selectedPeriod.end ? ' (em andamento)' : cyclePeriodEnd(selectedPeriod) === selectedPeriod.start ? '' : ` a ${longDate(cyclePeriodEnd(selectedPeriod))}`}</p><div>${
            !selectedPeriod.end
              ? h`<button type="button" class="btn sm" data-action="cyc-end-day" data-index="${selectedPeriodIndex}"
                  data-d="${sel}">Encerrar neste dia</button>`
              : ''
          }<button
          type="button" class="btn sm" data-action="cyc-period-edit"
          data-index="${selectedPeriodIndex}">Editar período</button><button type="button" class="btn danger sm"
          data-action="cyc-period-delete" data-index="${selectedPeriodIndex}">Excluir período</button></div></div>`
            : ''
        }
        <div class="cycle-day-tools">
          <button type="button" class="btn" data-action="cyc-open">${icon('pencil', 16)}Registrar este dia</button>
          ${
            !selectedPeriod && !st.set.has(sel) && sel < tdy
              ? h`<button type="button" class="btn ghost sm" data-action="cyc-start-day" data-d="${sel}">${icon('plus', 15)}Marcar início neste dia</button>`
              : ''
          }
        </div>
        <div class="cycle-strip-section">
          <span class="cycle-strip-label">Últimos 7 dias</span>
          <div class="cycle-week-strip" role="group" aria-label="Escolher o dia">${strip.map((k) => {
            const stripPhase = cycleCalendarPhase(k, st);
            return h`<button type="button"
            class="dchip ${k === sel ? 'on' : ''} ${st.set.has(k) ? 'per' : stripPhase === 'fertile' || stripPhase === 'ovulation' ? 'fert' : ''}" data-action="cyc-day" data-d="${k}"
            aria-pressed="${k === sel}"
            aria-label="${longDate(k)}${st.set.has(k) ? ', período' : stripPhase === 'ovulation' ? ', ovulação estimada' : stripPhase === 'fertile' ? ', janela fértil' : ''}${hasAnyLog(S.cycleLog[k]) ? ', com registro' : ''}"><span>${DIAS[pk(k).getDay()]}</span><b>${pk(k).getDate()}</b><i
            class="${hasAnyLog(S.cycleLog[k]) ? 'on' : ''}"></i></button>`;
          })}</div>
        </div>
      </section>
    </div>
    ${
      hasCycleHistory || patterns.length || filterSymptoms.length
        ? h`<div class="cycle-insights-grid${(hasCycleHistory ? 1 : 0) + (patterns.length ? 1 : 0) + (filterSymptoms.length ? 1 : 0) >= 2 ? ' is-pair' : ''}">
          ${
            hasCycleHistory
              ? h`<details class="card cycle-history cycle-accordion"
                id="d-cycle-history" ${ui.openDetails['cycle-history'] ? raw('open') : ''}>
            <summary class="cycle-accordion-summary">
              <span class="cycle-accordion-icon" aria-hidden="true">${icon('clock', 17)}</span>
              <span class="cycle-accordion-copy">
                <strong>Histórico e análise dos ciclos</strong>
                <small>${completedCycles.length ? `${completedCycles.length} ${plural(completedCycles.length, 'ciclo completo', 'ciclos completos')}${regularity.variation ? ` · ${regularity.variation.regular ? 'ritmo regular' : 'ritmo variável'}` : ''}` : 'Veja durações, regularidade e resumo para consulta'}</small>
              </span>
              ${icon('chevDown', 18)}
            </summary>
            <div class="cycle-accordion-body">
              ${
                regularity.cycleLength || regularity.periodLength
                  ? h`<div class="cycle-analysis-grid" aria-label="Análise geral dos seus ciclos">
                      ${
                        regularity.cycleLength
                          ? h`<div class="cycle-analysis-item">
                              <span class="cycle-analysis-label">Ciclo médio</span>
                              <strong>${regularity.cycleLength.value} dias</strong>
                              <small class="cycle-analysis-status ${regularity.cycleLength.inTypicalRange ? 'is-ok' : 'is-note'}">${regularity.cycleLength.inTypicalRange ? `Faixa usual (${regularity.cycleLength.rangeLabel})` : `Fora de ${regularity.cycleLength.rangeLabel}`}</small>
                            </div>`
                          : ''
                      }
                      ${
                        regularity.variation
                          ? h`<div class="cycle-analysis-item">
                              <span class="cycle-analysis-label">Variação</span>
                              <strong>${regularity.variation.value === 0 ? '0 dias' : `±${Math.ceil(regularity.variation.value / 2)} ${plural(Math.ceil(regularity.variation.value / 2), 'dia', 'dias')}`}</strong>
                              <small class="cycle-analysis-status ${regularity.variation.regular ? 'is-ok' : 'is-note'}">${regularity.variation.regular ? 'Ritmo regular' : 'Ritmo variável'}</small>
                            </div>`
                          : ''
                      }
                      ${
                        regularity.periodLength
                          ? h`<div class="cycle-analysis-item">
                              <span class="cycle-analysis-label">Período médio</span>
                              <strong>${regularity.periodLength.value} ${plural(regularity.periodLength.value, 'dia', 'dias')}</strong>
                              <small class="cycle-analysis-status ${regularity.periodLength.inTypicalRange ? 'is-ok' : 'is-note'}">${regularity.periodLength.inTypicalRange ? `Faixa usual (${regularity.periodLength.rangeLabel})` : `Fora de ${regularity.periodLength.rangeLabel}`}</small>
                            </div>`
                          : ''
                      }
                    </div>
                    <p class="small muted cycle-analysis-note">Referências gerais para ciclos adultos. Mudanças persistentes valem uma conversa em consulta.</p>`
                  : ''
              }
              <ul class="list cycle-history-list">${history.map((row) => {
                const spanDays = row.length || Math.max(row.periodLength, ongoingCycleDays, 1);
                const totalPct = Math.max(8, Math.round((spanDays / longestCycle) * 100));
                const periodPct =
                  row.periodLength && spanDays ? clamp(Math.round((row.periodLength / spanDays) * 100), 10, 100) : 0;
                return h`<li>
                  <span class="cycle-history-date">${shortDate(row.start)}</span>
                  <span class="cycle-history-bar" aria-hidden="true">
                    <span class="cycle-history-span${row.ongoing ? ' is-ongoing' : ''}" ${raw(`style="width:${totalPct}%"`)}>
                      ${periodPct ? h`<i class="cycle-history-period" ${raw(`style="width:${periodPct}%"`)}></i>` : ''}
                    </span>
                  </span>
                  <b>${row.length ? `${row.length} dias` : `Dia ${ongoingCycleDays || 1}`}</b>
                  <small>${row.ongoing ? 'ciclo em andamento' : ''}${row.ongoing && row.periodLength ? ' · ' : ''}${row.periodLength ? `menstruação de ${row.periodLength} ${plural(row.periodLength, 'dia', 'dias')}` : ''}</small>
                </li>`;
              })}</ul>
              ${
                completedCycles.length
                  ? ''
                  : h`<p
                class="small muted">Com dois inícios registrados, a duração de cada ciclo aparece aqui.</p>`
              }
              <button type="button" class="btn sm"
                data-action="cyc-report-open">${icon('list', 16)}Resumo para consulta</button>
            </div>
          </details>`
              : ''
          }
          ${
            filterSymptoms.length
              ? h`<details class="card cycle-symptom-filter cycle-accordion"
                id="d-cycle-symptoms" ${ui.openDetails['cycle-symptoms'] || activeSymptomFilter ? raw('open') : ''}>
            <summary class="cycle-accordion-summary">
              <span class="cycle-accordion-icon" aria-hidden="true">${icon('search', 17)}</span>
              <span class="cycle-accordion-copy">
                <strong>Filtrar por sintoma</strong>
                <small>${activeSymptomFilter ? `${activeSymptomLabel} · ${symptomDays.length} ${plural(symptomDays.length, 'dia', 'dias')}` : 'Veja em quais dias um sinal apareceu'}</small>
              </span>
              ${icon('chevDown', 18)}
            </summary>
            <div class="cycle-accordion-body">
              <p class="small muted">Escolha um sinal registrado nos últimos 180 dias para destacar no calendário e listar as datas.</p>
              <div class="chips" role="group" aria-label="Filtrar dias por sintoma">${filterSymptoms.map(
                (item) => h`<button type="button" class="chip" data-action="cyc-symptom-filter"
                  data-k="${item.key}" aria-pressed="${String(activeSymptomFilter === item.key)}">${item.label} (${item.count})</button>`,
              )}</div>
              ${
                activeSymptomFilter
                  ? h`<div class="cycle-symptom-dates">
                      <div class="cycle-symptom-dates-head">
                        <span class="small muted"><b>${activeSymptomLabel}</b> · ${symptomDays.length} ${plural(symptomDays.length, 'ocorrência', 'ocorrências')}</span>
                        <button type="button" class="btn ghost sm" data-action="cyc-symptom-filter" data-k="">Limpar</button>
                      </div>
                      <div class="chips" role="group" aria-label="Datas com ${activeSymptomLabel}">${symptomDays
                        .slice(0, 24)
                        .map(
                          (day) => h`<button type="button" class="chip" data-action="cyc-day"
                            data-d="${day}">${shortDate(day)}</button>`,
                        )}</div>
                    </div>`
                  : ''
              }
            </div>
          </details>`
              : ''
          }
          ${
            patterns.length
              ? h`<details class="card cycle-patterns cycle-accordion"
                id="d-cycle-patterns" ${ui.openDetails['cycle-patterns'] ? raw('open') : ''}>
            <summary class="cycle-accordion-summary">
              <span class="cycle-accordion-icon" aria-hidden="true">${icon('sparkles', 17)}</span>
              <span class="cycle-accordion-copy">
                <strong>Padrões nos seus registros</strong>
                <small>${patterns.length} ${plural(patterns.length, 'tendência observada', 'tendências observadas')} no último ano</small>
              </span>
              ${icon('chevDown', 18)}
            </summary>
            <div class="cycle-accordion-body">
              <p class="small muted">Sintomas que, nos seus registros do último ano, aparecem mais em uma fase. Isso pode refletir quando você costuma registrar e não indica causa nem diagnóstico.</p>
              <ul class="list">${patterns.map((item) => h`<li><span>${item.label}</span><b>${item.inBucket} de ${item.count} ${item.bucket === 'period' ? 'durante o período' : 'nos 5 dias antes'}</b></li>`)}</ul>
            </div>
          </details>`
              : ''
          }
        </div>`
        : ''
    }
    <details class="card cycle-health-card cycle-accordion">
      <summary class="cycle-health-summary cycle-accordion-summary">
        <span class="cycle-accordion-icon" aria-hidden="true">${icon('heart', 17)}</span>
        <span class="cycle-accordion-copy">
          <span class="cycle-health-eyebrow">Informação e cuidado</span>
          <strong>Ciclo, sexualidade e prevenção</strong>
          <small>Orientações gerais sobre mudanças do ciclo, contracepção, ISTs e quando buscar ajuda.</small>
        </span>
        ${icon('chevDown', 18)}
      </summary>
      <div class="cycle-health-content">
        <article class="cycle-health-topic">
          <h3>${icon('activity', 17)}O que pode explicar as mudanças?</h3>
          <p>Os níveis hormonais mudam ao longo do ciclo e podem acompanhar cólicas, sensibilidade nas mamas e variações de humor. A cólica costuma ocorrer porque o útero se contrai para eliminar seu revestimento. Estresse, mudanças de peso ou de exercício, gravidez e alguns métodos contraceptivos também podem alterar o padrão. Uma mudança isolada não confirma uma causa: registre quando acontece e converse com uma profissional de saúde se persistir ou preocupar.</p>
        </article>
        <article class="cycle-health-topic">
          <h3>${icon('heart', 17)}Relações, contracepção e ISTs</h3>
          <p>Ter relações durante a menstruação é uma escolha; conforto e consentimento importam. Menstruar não impede uma gravidez: a ovulação pode variar e espermatozoides podem permanecer viáveis por alguns dias. As previsões deste calendário não servem como método contraceptivo.</p>
          <p>Contracepção e prevenção de ISTs são cuidados distintos. Preservativos ajudam a reduzir o risco de ISTs, que podem ser transmitidas em qualquer fase do ciclo e nem sempre causam sinais. Para orientação, testagem ou atendimento após uma possível exposição, procure uma UBS.</p>
          <p>Sangramento entre menstruações ou depois da relação pode ter diferentes causas, inclusive contraceptivos, ressecamento ou infecções. Se for novo, recorrente ou vier com dor, procure avaliação — não dá para descobrir a causa apenas pelo aplicativo.</p>
        </article>
        <article class="cycle-health-topic">
          <h3>${icon('alert', 17)}Dor e sinais para buscar atendimento</h3>
          <p>Procure uma UBS ou ginecologista se a dor piorar, atrapalhar suas atividades, houver dor durante a relação, ao urinar ou evacuar, ou mudança persistente no fluxo ou intervalo. Dor pélvica muito forte, nova ou pior que o habitual merece avaliação urgente. Se houver possibilidade de gravidez ou atraso menstrual junto com sangramento fora do usual e dor abdominal, procure atendimento com urgência. Em emergência, ligue 192 (SAMU).</p>
        </article>
        <div class="cycle-health-sources" aria-label="Fontes de saúde">
          <span>Fontes:</span>
          <a href="https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/i/ist" target="_blank"
            rel="noopener noreferrer">Ministério da Saúde · ISTs<span class="sr"> (abre em nova aba)</span></a>
          <a href="https://bvsms.saude.gov.br/bvs/publicacoes/saude_sexual_saude_reprodutiva.pdf" target="_blank"
            rel="noopener noreferrer">Ministério da Saúde · contracepção e fertilidade<span class="sr"> (abre em nova aba)</span></a>
          <a href="https://www.febrasgo.org.br/noticia/menstruacao-e-ovulacao-tem-tudo-a-ver-sim/" target="_blank"
            rel="noopener noreferrer">FEBRASGO · variações menstruais<span class="sr"> (abre em nova aba)</span></a>
          <a href="https://www.febrasgo.org.br/noticia/sentir-dor-abdominal-intensa-durante-o-periodo-menstrual-nao-e-normal/"
            target="_blank" rel="noopener noreferrer">FEBRASGO · dor menstrual<span class="sr"> (abre em nova aba)</span></a>
          <a href="https://www.febrasgo.org.br/noticia/cancer-do-colo-do-utero-nao-espere-os-sintomas-eles-nem-sempre-aparecem/"
            target="_blank" rel="noopener noreferrer">FEBRASGO · sangramento fora do período ou após sexo<span class="sr"> (abre em nova aba)</span></a>
          <a href="https://www.gov.br/saude/pt-br/composicao/saes/samu-192" target="_blank"
            rel="noopener noreferrer">Ministério da Saúde · SAMU 192<span class="sr"> (abre em nova aba)</span></a>
        </div>
      </div>
    </details>
    <details class="card cycle-consent-management cycle-accordion">
      <summary class="cycle-accordion-summary">
        <span class="cycle-accordion-icon is-muted" aria-hidden="true">${icon('shield', 17)}</span>
        <span class="cycle-accordion-copy">
          <strong>Privacidade do Ciclo</strong>
          <small>Consentimento, exclusão e dados compartilhados</small>
        </span>
        ${icon('chevDown', 18)}
      </summary>
      <div class="cycle-consent-management-content">
        <span>Você pode retirar o consentimento quando quiser. Retirar apenas o consentimento bloqueia Ciclo sem apagar registros; se preferir, pode mover registros para a lixeira por 30 dias ou retirar o consentimento e apagar todos os registros de Ciclo permanentemente. O peso do Perfil e a meta de água dos Hábitos são compartilhados e serão mantidos.</span>
        <div class="cycle-consent-management-actions">
          <button type="button" class="btn back sm"
            data-action="cycle-clear-all" ${S.cycle.length || Object.keys(S.cycleLog).length ? '' : raw('disabled')}>Mover registros para a lixeira</button>
          <button type="button" class="btn back sm"
            data-action="cycle-consent-revoke" ${ui.cycleConsentBusy ? raw('disabled aria-busy="true"') : ''}>Retirar consentimento</button>
          <button type="button" class="btn danger sm"
            data-action="cycle-consent-revoke-delete" ${ui.cycleConsentBusy ? raw('disabled aria-busy="true"') : ''}>Retirar consentimento e apagar dados</button>
        </div>
      </div>
    </details>
    </div>
    `;
}
