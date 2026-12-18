import {
  addDays,
  dayDiff,
  DIAS,
  fullDayLabel,
  longDate,
  MESES_L,
  pad,
  pk,
  shortDate,
  today,
} from '../../utils/dates.js';
import { h, raw } from '../../utils/dom.js';
import { icon } from '../../utils/icons.js';
import { viewPicker } from '../../utils/view-picker.js';
import { emptyState } from '../../utils/empty-state.js';
import {
  averagePeriodLength,
  cycleHistory,
  cycleRegularitySummary,
  daysWithSymptom,
  nextPeriodForecast,
  nextPeriodRange,
  patternSentence,
  periodDelay,
  predictedPeriodDaySet,
  symptomPhasePatterns,
  upcomingCycleForecasts,
} from './calculations.js';
import { cyclePhaseDetails, cycleWheelSegments } from './phases.js';
import { CYCLE_ALERT_SOURCE, cycleAlerts, expectedAhead } from './ahead.js';
import { cycleGoalKind, pendingPositiveTest } from './goal.js';
import {
  conceiveCard,
  cycleCareCards,
  cycleGoalCard,
  menopauseCard,
  pillCard,
  positiveTestNotice,
  pregnancyCard,
} from './goal-view.js';
import {
  DIARY_MOODS,
  DIARY_MOOD_ICONS,
  DIARY_TEXT_MAX,
  diaryEntryFor,
  diaryHistory,
  diaryPromptFor,
} from '../home/diary.js';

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

function shortMonthName(ym) {
  const month = Number(String(ym || '').split('-')[1]);
  const full = MESES_L[month - 1] || '';
  return full ? full.slice(0, 3) : '';
}

const FEEL_OPTIONS = Object.freeze({
  energy: { category: 'energy', single: true, values: ['exhausted', 'low', 'oscillating', 'normal', 'high'] },
  mood: {
    category: 'mood',
    single: false,
    values: ['happy', 'calm', 'focused', 'sensitive', 'irritated', 'anxious', 'sad', 'stressed'],
  },
  sleep: { category: 'sleep', single: true, values: ['great', 'short', 'woke', 'restless', 'insomnia'] },
});
const dayMonthLabel = (key) => `${Number(key.slice(8, 10))} de ${MESES_L[Number(key.slice(5, 7)) - 1]}`;
// Previsão dentro do cartão do ciclo (etapa 12, igual ao protótipo): arco, legenda e previsão num
// lugar só — "Próxima menstruação por volta de {data}" e, embaixo, a fase com a janela fértil.
// O protótipo não mostra a faixa ("entre 3 e 9 de janeiro") nem o dia mais provável em separado,
// e não traz o aviso dentro do cartão: a faixa continua nos cálculos e nas previsões do calendário,
// e o aviso contraceptivo fica abaixo do calendário. A duração média do período e a variação dos
// ciclos ficam no Histórico, não aqui.
function cycleSunForecast({ forecast, hasPastEstimate, next, phaseLabel, fertileStart }) {
  const headline = hasPastEstimate
    ? 'A data estimada já passou'
    : forecast
      ? `Próxima menstruação por volta de ${dayMonthLabel(forecast.likely)}`
      : '';
  const sub = [];
  if (hasPastEstimate) {
    if (next) sub.push(`Era ${dayMonthLabel(next)}. Registre quando o fluxo começar.`);
  } else {
    if (phaseLabel) sub.push(phaseLabel);
    if (fertileStart) sub.push(`janela fértil a partir de ${dayMonthLabel(fertileStart)}`);
  }
  if (!headline && !sub.length) return '';
  return h`${headline ? h`<p class="cycle-sun-forecast"><b>${headline}</b></p>` : ''}
    ${sub.length ? h`<p class="cycle-sun-forecast-sub">${sub.join(' · ')}</p>` : ''}`;
}
function forecastFertileStart(stats, todayKey) {
  if (!stats.next || !stats.avg) return '';
  const segments = cycleWheelSegments(stats.avg, 5, true);
  const fertile = segments.find((segment) => segment.key === 'fertile');
  if (!fertile) return '';
  const lastStart = stats.starts[stats.starts.length - 1];
  if (!lastStart) return '';
  let start = addDays(lastStart, fertile.startDay - 1);
  if (start < todayKey) start = addDays(stats.next, fertile.startDay - 1);
  return start;
}
// Meio sol do ciclo (etapa 12, igual ao protótipo): o arco dividido nas fases, sem ticks nem halo,
// com o ponto no dia de hoje e o horizonte em traço. Geometria do protótipo: viewBox 120×66, raio
// 52, traço 11, ponto r=7,5 com borda branca. Entre um segmento e o outro fica 1% sem cor, como no
// protótipo; o último segmento vai até o fim do arco.
function cycleHalfSun({ dn, avg, segments, isPeriod }) {
  const arc = 'M8 58 A52 52 0 0 1 112 58';
  const pct = avg ? Math.max(0, Math.min(100, ((dn - 0.5) / avg) * 100)) : 0;
  const point = (value, radius = 52) => {
    const angle = Math.PI * (1 - value / 100);
    return [60 + radius * Math.cos(angle), 58 - radius * Math.sin(angle)];
  };
  let offset = 0;
  const parts = segments.map((segment, index) => {
    const length = segment.pct;
    const gap = index < segments.length - 1 ? 1 : 0;
    const path = `<path class="cycle-arc is-${segment.key}" d="${arc}" pathLength="100" stroke-dasharray="${Math.max(0, length - gap)} 100" stroke-dashoffset="${-offset}"/>`;
    offset += length;
    return path;
  });
  const [sx, sy] = point(pct);
  const svg = `<svg class="cycle-sun-art" viewBox="0 0 120 66" aria-hidden="true" focusable="false">${
    segments.length ? parts.join('') : `<path class="cycle-arc is-tracking" d="${arc}" pathLength="100"/>`
  }<circle class="cycle-sun-dot" cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="7.5"/><path class="cycle-sun-horizon" d="M2 63h116"/></svg>`;
  return h`<figure class="cycle-sun" role="img" aria-label="Dia ${dn}${avg ? ` de um ciclo de ${avg} dias` : ' do ciclo'}${isPeriod ? ', menstruação' : ''}">${raw(svg)}<figcaption
    class="cycle-sun-center" aria-hidden="true"><b>Dia ${dn}</b><span>${avg ? `de um ciclo de ${avg} dias` : 'do ciclo'}</span></figcaption></figure>`;
}

// Avisos quando algo sai do padrão: o que aconteceu, em palavras simples, e quando vale procurar o médico.
function cycleAlertsCard(alerts) {
  if (!alerts.length) return '';
  const doctor = alerts.some((item) => item.tone === 'doctor');
  return h`<section class="card cycle-alerts${doctor ? ' is-doctor' : ''}" aria-labelledby="cycle-alerts-title">
    <h2 id="cycle-alerts-title">${icon(doctor ? 'alert' : 'info', 18)}${alerts.length === 1 ? 'Um aviso do seu ciclo' : 'Avisos do seu ciclo'}</h2>
    <ul class="cycle-alert-list">${alerts.map(
      (item) =>
        h`<li class="is-${item.tone}"><b>${item.title}</b><span>${item.text}</span>${
          item.doctor ? h`<span class="cycle-alert-doctor">${item.doctor}</span>` : ''
        }</li>`,
    )}</ul>
    <div class="cycle-alerts-foot">
      <button type="button" class="btn sm" data-action="cyc-report-open">${icon('download', 15)}Resumo para a consulta</button>
      <p class="fine">Não é diagnóstico: compara seus registros com referências gerais. Fonte:
        <a href="${CYCLE_ALERT_SOURCE.url}" target="_blank" rel="noopener noreferrer">${CYCLE_ALERT_SOURCE.label}<span
          class="sr"> (abre em nova aba)</span></a>. Em emergência, ligue 192.</p>
    </div>
  </section>`;
}

const aheadDays = (days) => {
  const groups = [];
  for (const day of days) {
    const month = MESES_L[Number(day.slice(5, 7)) - 1];
    const last = groups[groups.length - 1];
    if (last?.month === month) last.nums.push(Number(day.slice(8, 10)));
    else groups.push({ month, nums: [Number(day.slice(8, 10))] });
  }
  const parts = groups.map(({ month, nums }) =>
    nums.length === 1
      ? `${nums[0]} de ${month}`
      : `${nums.slice(0, -1).join(', ')} e ${nums[nums.length - 1]} de ${month}`,
  );
  return `por volta de ${parts.join(' e ')}`;
};

// O que costuma vir nos próximos 7 dias, pelos seus registros.
function cycleAheadCard(items) {
  if (!items.length) return '';
  return h`<section class="card cycle-ahead" aria-labelledby="cycle-ahead-title">
    <h2 id="cycle-ahead-title">O que esperar nos próximos dias</h2>
    <ul class="cycle-ahead-list">${items.map(
      (item) =>
        h`<li><span><b>${item.sentence}</b>, ${aheadDays(item.days)}.</span><small>${item.evidence}</small></li>`,
    )}</ul>
    <p class="fine">Pelos seus registros e pela data estimada. Pode mudar de um ciclo para outro.</p>
  </section>`;
}

export function renderCycleView({
  pageHead = null,
  S,
  ui,
  gate,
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
}) {
  const g = gate('cycle', 'Ciclo');
  const diaryToday = today();
  const diaryEntry = diaryEntryFor(S.diary, diaryToday);
  const diaryPromptText = diaryPromptFor(diaryToday, ui.diaryPrompt);
  const diarySaved = Boolean(diaryEntry?.text?.trim() || diaryEntry?.mood);
  const diaryHidden = Boolean(diaryEntry?.text?.trim()) && ui.diaryRevealed !== diaryToday;
  const diaryPastEntries = diaryHistory(S.diary, diaryToday);
  const diaryRow = (item) =>
    h`<li class="row bem-diary-row"><span class="dot sm" style="--bg:var(--rosa)" aria-hidden="true">${icon(
      item.mood ? DIARY_MOOD_ICONS[item.mood[0]] : 'flower',
      14,
    )}</span><div class="row-body"><button type="button" class="bem-diary-row-btn" data-action="diary-list-open"
      aria-label="Abrir o Diário em ${shortDate(item.date)}"><span class="row-title">${item.preview || 'Sem texto'}</span><span
      class="rec-chips">${item.mood ? h`<span class="rec-chip">${icon(DIARY_MOOD_ICONS[item.mood[0]], 12)} Humor: ${item.mood[2]}</span>` : ''}${item.photo ? h`<span class="rec-chip">${icon('camera', 12)} 1 foto</span>` : ''}</span><span
      class="row-sub">${item.date === addDays(diaryToday, -1) ? 'Ontem' : shortDate(item.date)}</span></button></div></li>`;
  const diaryComposer = h`<section class="card bem-diary-composer" aria-labelledby="bem-diary-title">
    <h2 id="bem-diary-title" class="sr">Diário de hoje</h2>
    <span class="detail-label" style="margin-top:0">Como está o seu humor hoje?</span>
    <div class="chips bem-mood-chips" role="group" aria-label="Humor de hoje">${DIARY_MOODS.map(
      ([value, , label]) =>
        h`<button type="button" class="chip${diaryEntry?.mood === value ? ' is-active' : ''}" data-action="diary-mood" data-v="${value}" aria-pressed="${String(diaryEntry?.mood === value)}">${icon(DIARY_MOOD_ICONS[value], 15)} ${label}</button>`,
    )}</div>
    <span class="detail-label">Pergunta do dia · ${diaryPromptText}</span>
    ${
      diaryHidden
        ? h`<div class="bem-diary-locked"><p>Seu texto de hoje está guardado.</p><button type="button" class="pill-btn"
            data-action="diary-reveal">${icon('eye', 15)}Mostrar</button></div>`
        : h`<label class="sr" for="diary-text">Diário de hoje</label><textarea id="diary-text" class="sheet-input bem-diary-input"
            data-change="diary-text" data-input="diary-type" maxlength="${DIARY_TEXT_MAX}" rows="4"
            placeholder="Escreva livremente sobre o seu dia" data-keep>${diaryEntry?.text || ''}</textarea>`
    }
    <div class="bem-diary-foot">
      <span class="home-diary-status${diarySaved ? ' is-saved' : ''}" aria-live="polite">${icon('check', 14)}<span
        class="home-diary-status-text">${diarySaved ? 'Salvo' : 'Salva sozinho enquanto você escreve'}</span></span>
      <button type="button" class="pill-btn primary" data-action="diary-save-now">Guardar nota</button>
    </div>
  </section>`;
  // Escrever e Histórico: seletor ao lado do título, não uma segunda fileira de abas.
  const diaryPicker = viewPicker({
    label: 'Ver no Diário',
    action: 'bem-diario-sub',
    value: ui.bemDiarioSub === 'historico' ? 'historico' : 'escrever',
    options: [
      ['escrever', 'Escrever'],
      ['historico', 'Histórico'],
    ],
  });
  const diaryPanel = h`
    ${
      ui.bemDiarioSub === 'historico'
        ? h`<section class="card bem-diary-history" aria-labelledby="bem-diary-history-title">
      <div class="bem-diary-history-head"><h2 id="bem-diary-history-title">Seus registros</h2><button type="button" class="pill-btn"
        data-action="bem-diario-sub" data-v="escrever">${icon('arrowLeft', 14)} Escrever</button></div>
      ${
        diaryPastEntries.length
          ? h`<ul class="bem-diary-rows">${diaryPastEntries.map(diaryRow)}</ul>`
          : h`<p class="bem-diary-empty">Nenhum registro ainda. Escreva o primeiro na aba Escrever.</p>`
      }
    </section>`
        : h`<div class="bem-diary-grid">
      <div>${diaryComposer}</div>
      <div>
        <section class="card bem-diary-list" aria-label="Páginas anteriores">
          <div class="screen-sec"><h2>Páginas anteriores</h2><button type="button" class="screen-sec-link"
            data-action="bem-diario-sub" data-v="historico">Ver todas</button></div>
          ${
            diaryPastEntries.length
              ? h`<ul class="bem-diary-rows">${diaryPastEntries.slice(0, 3).map(diaryRow)}</ul>`
              : h`<p class="bem-diary-empty">Nenhum registro ainda. Escreva o primeiro ao lado.</p>`
          }
        </section>
      </div>
    </div>`
    }`;
  const bemTabEarly = ui.bemTab === 'diario' ? 'diario' : 'ciclo';
  const bemSeg = h`<div class="seg bem-seg" role="group" aria-label="Bem-estar">
      <button type="button" class="${g || bemTabEarly !== 'ciclo' ? 'is-active' : ''}" data-action="bem-tab" data-v="diario"
        aria-pressed="${String(g || bemTabEarly !== 'ciclo')}">Diário</button>
      ${
        g
          ? ''
          : h`<button type="button" class="${bemTabEarly === 'ciclo' ? 'is-active' : ''}" data-action="bem-tab" data-v="ciclo"
        aria-pressed="${String(bemTabEarly === 'ciclo')}">Ciclo</button>`
      }
    </div>`;
  if (g)
    return pageHead
      ? h`${pageHead('diario')}${diaryPanel}`
      : h`<header class="screen-head bem-head"><p class="bem-kicker">${fullDayLabel(diaryToday)}</p><h1>Bem-estar</h1></header>${bemSeg}${diaryPanel}`;
  const tdy = today(),
    st = cycleStats(S.cycleLog, S.cycle, tdy),
    sel = ui.cycDay && ui.cycDay <= tdy ? ui.cycDay : tdy,
    log = dayLog(sel);
  const goal = S.settings?.prefs?.cycleGoal || { kind: 'track' };
  const goalKind = cycleGoalKind(goal);
  const pregnant = goalKind === 'pregnant';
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
  // Na gravidez não há próximo período a prever.
  const forecasts = pregnant ? [] : upcomingCycleForecasts(st, avgPeriod?.avg || 5, tdy, 3);
  const predictedPeriodDays = hasPastEstimate ? new Set() : predictedPeriodDaySet(forecasts);
  const predictedStartDays = new Set(forecasts.map((item) => item.start));
  const selectedPhase = cycleCalendarPhase(sel, st);
  const phaseDetails = cyclePhaseDetails({ day: sel, cycleDay: dn, stats: st });
  const range = nextPeriodRange(st);
  const delay = hasCycleHistory && !pregnant ? periodDelay(st, tdy) : null;
  const daysUntilNext = st.next && !hasPastEstimate ? dayDiff(st.next, tdy) : null;
  const onPill = Boolean(goal.pill) && ['track', 'perimenopause'].includes(goalKind);
  const alerts = hasCycleHistory
    ? cycleAlerts({ cycleLog: S.cycleLog, stats: st, asOfDate: tdy, goalKind, onPill })
    : [];
  const ahead =
    pregnant || onPill ? [] : expectedAhead({ cycleLog: S.cycleLog, stats: st, asOfDate: tdy, getLabel: cycLabel });
  const startSoon = Boolean(
    !pregnant && range && !delay && !st.set.has(tdy) && tdy >= addDays(range.from, -3) && tdy <= range.to,
  );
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

  const wheelSegments = st.avg ? cycleWheelSegments(st.avg, avgPeriod?.avg || 5, st.canEstimateFertility) : [];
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

  const cycleHeaderActions = h`<span class="cycle-page-actions">${privacyToggle}</span>`;

  // Topo como na tela de exemplo: meio sol com as fases, a semana e "Como você está?".
  // Previsão e fase dentro do cartão do ciclo (etapa 12): a janela fértil não aparece quando a fase
  // do dia já é a janela fértil ou a ovulação — o nome da fase já diz isso.
  const sunFertileStart =
    st.canEstimateFertility && !['fertile', 'ovulation'].includes(phaseDetails?.key)
      ? forecastFertileStart(st, tdy)
      : '';
  const sunForecast = cycleSunForecast({
    forecast: nextPeriodForecast(st),
    hasPastEstimate,
    next: st.next,
    phaseLabel: phaseDetails?.label || '',
    fertileStart: sunFertileStart && (!st.next || sunFertileStart < st.next) ? sunFertileStart : '',
  });
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(tdy, i - 2));
  const feelLog = dayLog(tdy);
  const feelOpen = ui.cycFeel || '';
  const feelButtons = [
    {
      key: 'cramp',
      label: 'Cólica',
      color: 'var(--cyc-period)',
      iconName: 'wind',
      on: (feelLog.pain || []).includes('cramp'),
    },
    { key: 'energy', label: 'Energia', color: '#c88a3a', iconName: 'bolt', on: Boolean(feelLog.energy) },
    { key: 'mood', label: 'Humor', color: '#8a6bb0', iconName: 'smile', on: Boolean(feelLog.mood?.length) },
    { key: 'sleep', label: 'Sono', color: '#4f6f8f', iconName: 'moon', on: Boolean(feelLog.sleep) },
  ];
  const feelPanel = (() => {
    if (!FEEL_OPTIONS[feelOpen]) return '';
    const { category, single, values } = FEEL_OPTIONS[feelOpen];
    const current = feelLog[category];
    return h`<div class="cycle-feel-panel" role="group" aria-label="${feelButtons.find((item) => item.key === feelOpen)?.label}">${values.map(
      (value) => h`<button type="button" class="chip" data-action="${single ? 'cyc-single-quick' : 'cyc-quick'}"
        data-c="${category}" data-v="${value}"
        aria-pressed="${String(single ? current === value : (current || []).includes(value))}">${cycLabel(category, value)}</button>`,
    )}</div>`;
  })();
  // "Como você está?" aparece em qualquer dia, com ou sem período registrado: sintomas, energia, humor e sono não
  // dependem de estar menstruada.
  const feelSection = h`<div class="screen-sec"><h2 id="cycle-feel-title">Como você está?</h2></div>
        <div class="cycle-feel" role="group" aria-labelledby="cycle-feel-title">${feelButtons.map((item) =>
          item.key === 'cramp'
            ? h`<button type="button" data-action="cyc-quick" data-c="pain" data-v="cramp" aria-pressed="${String(item.on)}"><span
                class="screen-dot" style="--dot:${item.color}">${icon(item.iconName, 16)}</span>${item.label}</button>`
            : h`<button type="button" data-action="cyc-feel" data-k="${item.key}" aria-pressed="${String(item.on)}"
                aria-expanded="${String(feelOpen === item.key)}"><span class="screen-dot" style="--dot:${item.color}">${icon(item.iconName, 16)}</span>${item.label}</button>`,
        )}</div>
        ${feelPanel}`;
  const cycleCard =
    hasCycleHistory && dn
      ? h`<section class="card cycle-sun-card" aria-label="Seu ciclo hoje">
          ${cycleHalfSun({ dn, avg: st.avg, segments: wheelSegments, isPeriod: st.set.has(tdy) })}
          ${
            wheelSegments.length
              ? h`<div class="cycle-sun-legend">${wheelSegments.map(
                  (segment) => h`<span class="is-${segment.key}">${segment.label}</span>`,
                )}</div>`
              : ''
          }
          ${sunForecast}
          <button type="button" class="cycle-solid" data-action="cyc-open">${icon('plus', 18)}Registrar como estou</button>
          <div class="cycle-sun-more">${
            ongoingPeriod
              ? h`<button type="button" data-action="cyc-end-today" data-index="${ongoingPeriodIndex}">Menstruação terminou</button>`
              : h`<button type="button" data-action="cyc-start-today">Começou hoje</button>`
          }<span aria-hidden="true"> · </span><button type="button" data-action="cyc-period-past">Período anterior</button></div>
        </section>`
      : h`<section class="surface-open cycle-overview" aria-labelledby="cycle-overview-title"><div class="cycle-overview-body">
          <header class="cycle-overview-head"><div class="cycle-overview-copy"><h2 id="cycle-overview-title">${cycleMoment[0]}</h2><p>${cycleMoment[1]}</p></div>
          <div class="cycle-overview-actions"><button type="button" class="btn primary" data-action="cyc-start-today">${icon('plus', 16)}Começou hoje</button>
          <button type="button" class="btn" data-action="cyc-period-past">Período anterior</button></div></header></div></section>`;
  // "Esta semana" fica abaixo do calendário (etapa 12): o calendário vem logo abaixo do cartão.
  // Só existe quando o cartão existe — no caso de gravidez o cartão não é renderizado.
  const weekSection =
    !pregnant && hasCycleHistory && dn
      ? h`<div class="screen-sec"><h2 id="cycle-week-title">Esta semana</h2></div>
        <section class="card cycle-week-card" aria-labelledby="cycle-week-title"><div class="cycle-week">${weekDays.map(
          (k) => {
            const isPer = st.set.has(k);
            const isPred = !isPer && predictedPeriodDays.has(k);
            const fut = k > tdy;
            return h`<button type="button" class="${isPer ? 'per' : isPred ? 'pred' : ''}${k === tdy ? ' today' : ''}"
            data-action="cyc-day" data-d="${k}" ${fut ? raw('disabled') : ''}
            aria-label="${longDate(k)}${isPer ? ', menstruação' : isPred ? ', prevista' : ''}">${DIAS[pk(k).getDay()].toLowerCase()}<b>${pk(k).getDate()}</b></button>`;
          },
        )}</div></section>`
      : '';

  // Objetivo do Ciclo: cartão próprio de cada objetivo, cartela da pílula e aviso de teste positivo.
  const positiveDay = pendingPositiveTest(goal, S.cycleLog, tdy);
  const todayPhase = cycleCalendarPhase(tdy, st);
  const nextFertile = st.canEstimateFertility ? forecastFertileStart(st, tdy) : '';
  const fertileText = !st.canEstimateFertility
    ? 'Com mais ciclos registrados, o Ciclo estima a janela fértil. Enquanto isso, anote os testes do dia.'
    : todayPhase === 'ovulation'
      ? 'Hoje é o dia estimado da ovulação.'
      : todayPhase === 'fertile'
        ? 'Hoje está na janela fértil estimada.'
        : nextFertile
          ? `A próxima janela fértil deve começar por volta de ${dayMonthLabel(nextFertile)}.`
          : 'A janela fértil estimada aparece no calendário.';
  const goalMain =
    goalKind === 'conceive'
      ? conceiveCard({ log, sel, fertileText })
      : goalKind === 'perimenopause'
        ? menopauseCard({ goal, log })
        : '';
  const pillSection = ['track', 'perimenopause'].includes(goalKind) ? pillCard({ goal, todayLog: dayLog(tdy) }) : '';

  const calendarSection = h`      <section class="surface-open cycle-calendar-card">
        <div class="head">
          <div class="cycle-cal-heading">
            <div class="cycle-cal-month-row">
              <h2>${cap(MESES_L[Number(ym.slice(5, 7)) - 1])}</h2>
              <button type="button" class="cycle-cal-nav" data-action="cal-month" data-n="-1" aria-label="Mês anterior">‹</button>
              <button type="button" class="cycle-cal-nav" data-action="cal-month" data-n="1" aria-label="Próximo mês">›</button>
              ${
                showBackToToday
                  ? h`<button type="button" class="cycle-today-jump" data-action="cyc-day" data-d="${tdy}">Hoje</button>`
                  : ''
              }
            </div>
          </div>
        </div>
        <div class="cal">${raw(
          Array.from({ length: 7 }, (_, i) => `<b>${DIAS[(weekStartDay() + i) % 7]}</b>`).join('') + cells.join(''),
        )}</div>
        <p class="cycle-calendar-help">Toque em um dia para consultar ou anotar.</p>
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
      </section>`;
  const dayEntrySection = h`      <section class="surface-open cycle-day-entry" aria-labelledby="cd">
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
      </section>`;
  const insightsGrid =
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
              ? h`<section class="card cycle-patterns" aria-labelledby="cycle-patterns-title">
            <h2 id="cycle-patterns-title" class="cycle-patterns-title">${icon('sparkles', 17)}Seus padrões</h2>
            <ul class="cycle-pattern-list">${patterns.map(
              (item) => h`<li><span>${patternSentence(item)}</span><small>Em ${item.inBucket} de ${item.count}
                ${plural(item.count, 'registro', 'registros')} no último ano</small></li>`,
            )}</ul>
            <p class="fine">Observações dos seus registros, não diagnóstico.</p>
          </section>`
              : ''
          }
        </div>`
      : '';
  const healthSection = h`    <details class="card cycle-health-card cycle-accordion">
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
    </details>`;
  const consentSection = h`    <details class="card cycle-consent-management cycle-accordion">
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
    </details>`;
  const startEmptySection = h`<section class="surface-open cycle-start-empty">${emptyState({
    title: 'Seu ciclo começa no seu tempo.',
    description: 'Registre um período, ou só os sintomas de hoje, para começar.',
    action: h`<div class="cycle-empty-actions" role="group" aria-label="Ações para registrar o ciclo">
              <button type="button" class="btn" data-action="cyc-start-today">${icon('plus', 16)}Começou hoje</button>
              <button type="button" class="btn" data-action="cyc-period-past">Período anterior</button>
              <button type="button" class="btn" data-action="cyc-open">${icon('pencil', 16)}Sintomas de hoje</button>
            </div>`,
    iconName: 'calendar',
    headingLevel: 'h2',
  })}</section>`;

  const bemTab = ui.bemTab === 'diario' ? 'diario' : 'ciclo';
  const cicloSub = ['resumo', 'calendario', 'registros'].includes(ui.bemCicloSub) ? ui.bemCicloSub : 'resumo';
  const bemHead = h`<header class="screen-head bem-head"><p class="bem-kicker">${fullDayLabel(tdy)}</p><div class="bem-head-row"><h1>Bem-estar</h1>${cycleHeaderActions}</div></header>`;
  const cicloPicker = viewPicker({
    label: 'Ver no Ciclo',
    action: 'bem-ciclo-sub',
    value: cicloSub,
    options: [
      ['resumo', 'Resumo'],
      ['calendario', 'Calendário'],
      ['registros', 'Registros'],
    ],
  });
  const fertileInsight =
    !st.canEstimateFertility || !forecasts[0]?.fertileStart
      ? avgPeriod?.avg
        ? h`<aside class="insight bem-ciclo-insight" style="--tint:var(--ciclo-soft);--tint-ink:var(--ciclo-ink)"><span aria-hidden="true">${icon('flower', 16)}</span><span>Suas últimas menstruações duraram em média <b>${avgPeriod.avg} dias</b>.</span></aside>`
        : ''
      : h`<aside class="insight bem-ciclo-insight" style="--tint:var(--ciclo-soft);--tint-ink:var(--ciclo-ink)"><span aria-hidden="true">${icon('flower', 16)}</span><span>Janela fértil prevista entre <b>${dayMonthLabel(forecasts[0].fertileStart)} e ${dayMonthLabel(forecasts[0].fertileEnd)}</b>. Suas últimas menstruações duraram em média <b>${avgPeriod?.avg || 5} dias</b>.</span></aside>`;
  const padraoCard =
    st.avg || avgPeriod?.avg
      ? h`<section class="card bem-padrao-card" aria-labelledby="bem-padrao-title">
    <h3 id="bem-padrao-title" class="aj-subhead">${icon('graphUp', 16)} Seu padrão</h3>
    <div class="aj-row"><div class="row-body"><span class="aj-row-title">Ciclo médio</span><span class="row-sub">Últimos ${completedCycles.length} ciclos</span></div><span class="row-right num">${st.avg || '—'} dias</span></div>
    <div class="aj-row"><div class="row-body"><span class="aj-row-title">Menstruação</span><span class="row-sub">Duração média</span></div><span class="row-right num">${avgPeriod?.avg || '—'} dias</span></div>
    <div class="aj-row"><div class="row-body"><span class="aj-row-title">Próximo início</span><span class="row-sub">Faixa provável</span></div><span class="row-right num">${rangeText || '—'}</span></div>
    <button type="button" class="pill-btn bem-padrao-export" data-action="cyc-report-open">${icon('filePdf', 15)} Resumo para consulta</button>
  </section>`
      : '';
  const recordRow = (date) => {
    const log = dayLog(date);
    const items = cycleLogSummaryItems ? cycleLogSummaryItems(log) : [];
    const dn2 = cycleDayNumber(date, st.starts);
    return h`<li class="row bem-record-row"><span class="dot sm" style="--bg:var(--ciclo)" aria-hidden="true">${icon(
      items[0]?.icon || 'heart',
      14,
    )}</span><div class="row-body"><button type="button" class="bem-record-btn" data-action="bem-record-open" data-d="${date}"
      aria-label="Abrir ${longDate(date)} no calendário"><span class="row-title">${items[0]?.text || 'Registro do dia'}</span>${
        items.length > 1
          ? h`<span class="bem-record-detail">${items
              .slice(1, 4)
              .map((item) => item.text)
              .join(' · ')}</span>`
          : ''
      }<span
      class="row-sub">${shortDate(date)}${dn2 ? ` · dia ${dn2} do ciclo` : ''}</span></button></div></li>`;
  };
  const recordDates = Object.keys(S.cycleLog)
    .filter((key) => hasAnyLog(S.cycleLog[key]) && key <= tdy)
    .sort((a, b) => b.localeCompare(a));
  const recordsList = (limit) =>
    h`<section class="card bem-records-card" aria-label="Registros recentes">${
      recordDates.length
        ? h`<ul class="bem-records-rows">${recordDates.slice(0, limit).map(recordRow)}</ul>`
        : h`<p class="bem-records-empty">Nenhum registro ainda. Toque em Registrar como estou para começar.</p>`
    }</section>`;
  const workspace = h`<div class="cycle-workspace">${calendarSection}${dayEntrySection}</div>`;
  const cycleMain = pregnant
    ? pregnancyCard({ goal })
    : !hasCycleHistory && !hasCycleRecords
      ? startEmptySection
      : cycleCard;
  const cicloPanel =
    cicloSub === 'calendario'
      ? h`${workspace}${weekSection}${cycleAlertsCard(alerts)}`
      : cicloSub === 'registros'
        ? h`${insightsGrid}<div class="screen-sec"><h2>Registros recentes</h2></div>${recordsList(10)}`
        : h`<div class="bem-resumo-grid">
            <div class="bem-resumo-main">${cycleMain}${pregnant ? '' : h`<section class="card bem-box">${feelSection}</section>`}</div>
            <div class="bem-resumo-side">${fertileInsight}${padraoCard}<section class="card bem-box bem-records"><div class="screen-sec"><h2>Registros recentes</h2></div>${recordsList(3)}</section></div>
          </div>
          ${calendarSection}
          ${cycleAlertsCard(alerts)}
          ${
            startSoon && !alerts.length
              ? h`<p class="cycle-soon-note" role="status">Seu início deve acontecer ${rangeText}. As previsões podem variar.</p>`
              : ''
          }
          ${cycleAheadCard(ahead)}${goalMain}${pillSection}${cycleCareCards({ goal })}${cycleGoalCard({ goal, ui })}`;

  return h`<div class="bem-wrap" data-bem="${bemTab}" data-bem-ciclo="${cicloSub}">
    ${
      pageHead
        ? pageHead(bemTab, cycleHeaderActions, bemTab === 'diario' ? diaryPicker : cicloPicker)
        : h`${bemHead}${bemSeg}${bemTab === 'diario' ? diaryPicker : cicloPicker}`
    }
    ${
      discreet
        ? h`<p class="notice cycle-discreet-note"
      role="status">${icon('eyeOff', 16)}<span>Modo discreto ativado: as informações do Ciclo ficam ocultas. Toque no olho para mostrar.</span></p>`
        : ''
    }
    ${
      bemTab === 'diario'
        ? diaryPanel
        : h`<div class="cycle-content${discreet ? ' is-discreet' : ''}" ${discreet ? raw('aria-hidden="true" inert') : ''}>
      ${positiveDay ? positiveTestNotice(positiveDay) : ''}
      ${cicloPanel}
      ${healthSection}
      ${consentSection}
    </div>`
    }
  </div>`;
}
