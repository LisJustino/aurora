import { voceHead } from './voce.js';
import { longDate, shortDate, today, ymLabel } from '../utils/dates.js';
import { esc } from '../utils/dom.js';
import { cycleDayNumber, cycleStats, topSymptoms } from '../features/cycle/calculations.js';
import { cyclePeriodKey } from '../features/cycle/period.js';
import { buildCycleReport, cycleReportHtml } from '../features/cycle/report.js';
import { CYCLE_TEST_RESULTS } from '../features/cycle/log.js';
import { CYC, cycLabel } from '../features/cycle/options.js';
import { clamp, plural } from './core.js';
import { syncLatestCycleWeight } from './persistence-trash.js';
import { areaOn, areaPageTitle, cap, gate } from './shell.js';
import { estimatedCyclePhase, renderCycleView, S, ui, weekStartDay } from './state.js';

// O catálogo de sinais do dia mora em features/cycle/options.js; continua saindo daqui para quem já importa.
export { CYC, cycLabel };

export const CYC_ICON = {
  flow: 'droplet',
  color: 'blood',
  clots: 'grid',
  pain: 'alert',
  mood: 'heart',
  social: 'user',
  energy: 'bolt',
  digestion: 'stomach',
  sleep: 'moon',
  skin: 'sparkles',
  discharge: 'flower',
};

export const CYC_OPTION_ICON = {
  flow: { spot: 'spot', light: 'droplet', medium: 'water', heavy: 'blood' },
  color: { vivid: 'blood', pink: 'spot', brown: 'droplet', dark: 'moon' },
  clots: { none: 'close', small: 'spot', large: 'grid' },
  pain: {
    cramp: 'activity',
    pelvic: 'ovaries',
    ovary: 'ovaries',
    breast: 'heart',
    back: 'spine',
    head: 'sun',
    migraine: 'bolt',
    muscle: 'dumbbell',
    joint: 'bone',
    'leg-heavy': 'arrowDown',
    dizziness: 'refresh',
    hotflash: 'flame',
    chills: 'snowflake',
    vulva: 'alert',
    'pain-sex': 'alert',
    dryness: 'droplet',
  },
  mood: {
    happy: 'smile',
    calm: 'meditate',
    energized: 'sparkles',
    focused: 'target',
    confident: 'sun',
    sensitive: 'heart',
    moodswings: 'refresh',
    irritated: 'alert',
    anxious: 'activity',
    sad: 'moon',
    tearful: 'droplet',
    stressed: 'bolt',
    apathetic: 'cloud',
    selfcritical: 'info',
    concentration: 'brain',
    memory: 'clock',
    brainfog: 'cloud',
  },
  social: {
    interaction: 'user',
    'preferred-quiet': 'moon',
    'wanted-socialize': 'smile',
    'alone-time': 'meditate',
    'interaction-helped': 'heart',
    'interaction-tired': 'coffee',
  },
  energy: { exhausted: 'moon', low: 'coffee', oscillating: 'activity', normal: 'sun', high: 'bolt' },
  digestion: {
    bloat: 'wind',
    retaining: 'water',
    gas: 'wind',
    nausea: 'activity',
    heartburn: 'flame',
    stomachache: 'stomach',
    constip: 'inbox',
    diarrhea: 'droplet',
    sweet: 'candy',
    salt: 'utensils',
    hungry: 'apple',
    lowappetite: 'leaf',
  },
  sleep: {
    great: 'bed',
    short: 'clock',
    woke: 'moon',
    restless: 'activity',
    insomnia: 'eye',
    dreams: 'sparkles',
    sleepy: 'coffee',
  },
  skin: {
    goodskin: 'sparkles',
    acne: 'acne',
    oilyskin: 'sun',
    dryskin: 'leaf',
    'sensitive-skin': 'alert',
    goodhair: 'sparkles',
    oilyhair: 'hair',
    dryhair: 'hair',
    hairfall: 'arrowDown',
  },
  discharge: {
    none: 'close',
    sticky: 'droplet',
    creamy: 'cloud',
    watery: 'water',
    eggwhite: 'egg',
    'spotting-tint': 'spot',
    abundant: 'water',
    atypical: 'alert',
  },
};

export const CYC_SHORT_LABEL = {
  pain: {
    head: 'Cabeça',
    back: 'Costas',
    breast: 'Seios',
    joint: 'Articulações',
    ovary: 'Ovário',
    pelvic: 'Pélvica',
    muscle: 'Muscular',
    'leg-heavy': 'Pernas pesadas',
    vulva: 'Desconforto íntimo',
    'pain-sex': 'Dor na relação',
    dryness: 'Ressecamento',
  },
  mood: {
    moodswings: 'Oscilação',
    tearful: 'Choro fácil',
    concentration: 'Foco difícil',
    memory: 'Lapsos de memória',
    brainfog: 'Mente nebulosa',
  },
  digestion: {
    retaining: 'Retenção',
    stomachache: 'Estômago',
    constip: 'Intestino preso',
    sweet: 'Doce',
    salt: 'Salgado',
    hungry: 'Muito apetite',
    lowappetite: 'Pouco apetite',
  },
  sleep: {
    great: 'Dormiu bem',
    short: 'Dormiu pouco',
    woke: 'Acordou à noite',
    restless: 'Agitado',
    dreams: 'Sonhos vívidos',
    sleepy: 'Sonolência',
  },
  skin: {
    goodskin: 'Pele boa',
    oilyskin: 'Pele oleosa',
    dryskin: 'Pele seca',
    'sensitive-skin': 'Pele sensível',
    goodhair: 'Cabelo bom',
    oilyhair: 'Cabelo oleoso',
    dryhair: 'Cabelo ressecado',
    hairfall: 'Queda de cabelo',
  },
  discharge: {
    'spotting-tint': 'Rosado/marrom',
  },
};

const cycleTestResultLabel = (value) => CYCLE_TEST_RESULTS.find(([id]) => id === value)?.[1] || '';
export const dayLog = (k) => S.cycleLog[k] || {};
export const isBleeding = (l) => ['light', 'medium', 'heavy'].includes(l.flow);
export const hasAnyLog = (l) =>
  !!l &&
  (l.flow ||
    l.color ||
    l.clots ||
    l.energy ||
    l.sleep ||
    l.discharge ||
    l.note ||
    Number.isFinite(l.weightKg) ||
    Object.hasOwn(l, 'sexualActivity') ||
    l.masturbationActivity ||
    l.sexToysUsed ||
    l.libido ||
    Object.hasOwn(l, 'orgasmOccurred') ||
    Object.hasOwn(l, 'ovulationTestResult') ||
    Object.hasOwn(l, 'pregnancyTestResult') ||
    Object.hasOwn(l, 'medicationTaken') ||
    Number.isInteger(l.orgasmCount) ||
    ['pain', 'mood', 'digestion', 'skin', 'social'].some((c) => (l[c] || []).length));

export function cycleLogDraft(log = {}) {
  return Object.fromEntries(
    Object.entries(log).map(([key, value]) => [key, Array.isArray(value) ? [...value] : value]),
  );
}

export function cycleLogSummaryItems(log) {
  if (!hasAnyLog(log)) return [];
  const orgasmOccurred = Object.hasOwn(log, 'orgasmOccurred')
    ? log.orgasmOccurred
    : Number.isInteger(log.orgasmCount)
      ? log.orgasmCount > 0
      : null;
  const items = [];
  if (log.flow) items.push({ tone: 'flow', icon: CYC_ICON.flow, text: `Fluxo: ${cycLabel('flow', log.flow)}` });
  if (log.color) items.push({ tone: 'flow', icon: CYC_ICON.color, text: `Cor: ${cycLabel('color', log.color)}` });
  if (log.clots && log.clots !== 'none')
    items.push({ tone: 'flow', icon: CYC_ICON.clots, text: `Coágulos: ${cycLabel('clots', log.clots).toLowerCase()}` });
  if (log.energy)
    items.push({ tone: 'meta', icon: CYC_ICON.energy, text: `Energia: ${cycLabel('energy', log.energy)}` });
  if (log.sleep) items.push({ tone: 'meta', icon: CYC_ICON.sleep, text: `Sono: ${cycLabel('sleep', log.sleep)}` });
  if (log.pain?.length) {
    items.push({
      tone: 'symptom',
      icon: CYC_ICON.pain,
      text: `Dor e corpo: ${log.pain.map((value) => cycLabel('pain', value)).join(', ')}`,
    });
  }
  if (log.mood?.length) {
    items.push({
      tone: 'mood',
      icon: CYC_ICON.mood,
      text: `Mente e sentimentos: ${log.mood.map((value) => cycLabel('mood', value)).join(', ')}`,
    });
  }
  if (log.digestion?.length) {
    items.push({
      tone: 'symptom',
      icon: CYC_ICON.digestion,
      text: `Digestão: ${log.digestion.map((value) => cycLabel('digestion', value)).join(', ')}`,
    });
  }
  if (log.skin?.length) {
    items.push({
      tone: 'meta',
      icon: CYC_ICON.skin,
      text: `Pele e cabelo: ${log.skin.map((value) => cycLabel('skin', value)).join(', ')}`,
    });
  }
  if (log.discharge) {
    items.push({
      tone: 'meta',
      icon: CYC_ICON.discharge,
      text: `Corrimento: ${cycLabel('discharge', log.discharge)}`,
    });
  }
  if (log.social?.length) {
    items.push({
      tone: 'meta',
      icon: CYC_ICON.social,
      text: `Vida social: ${log.social.map((value) => cycLabel('social', value)).join(', ')}`,
    });
  }
  if (Number.isFinite(log.weightKg)) {
    items.push({
      tone: 'meta',
      icon: 'scale',
      text: `Peso: ${log.weightKg.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kg`,
    });
  }
  if (log.ovulationTestResult) {
    items.push({
      tone: 'meta',
      icon: 'activity',
      text: `Teste de ovulação: ${cycleTestResultLabel(log.ovulationTestResult)}`,
    });
  }
  if (log.pregnancyTestResult) {
    items.push({
      tone: 'meta',
      icon: 'activity',
      text: `Teste de gravidez: ${cycleTestResultLabel(log.pregnancyTestResult)}`,
    });
  }
  if (log.medicationTaken === true) items.push({ tone: 'meta', icon: 'pill', text: 'Tomou medicação' });
  else if (log.medicationTaken === false) items.push({ tone: 'meta', icon: 'pill', text: 'Não tomou medicação' });
  if (log.sexualActivity === true) items.push({ tone: 'intimacy', icon: 'heart', text: 'Relação com outra pessoa' });
  else if (log.sexualActivity === false)
    items.push({ tone: 'meta', icon: 'heart', text: 'Sem relação com outra pessoa' });
  if (log.masturbationActivity) items.push({ tone: 'intimacy', icon: 'heart', text: 'Masturbação registrada' });
  if (log.sexToysUsed) items.push({ tone: 'intimacy', icon: 'heart', text: 'Brinquedos registrados' });
  if (log.contraceptionMethods?.includes('none')) {
    items.push({ tone: 'meta', icon: 'shield', text: 'Sem método contraceptivo' });
  } else if (log.contraceptionMethods?.some((method) => !['undisclosed'].includes(method))) {
    items.push({ tone: 'meta', icon: 'shield', text: 'Método contraceptivo registrado' });
  } else if (log.contraceptionMethods?.includes('undisclosed')) {
    items.push({ tone: 'meta', icon: 'shield', text: 'Método contraceptivo não informado' });
  }
  if (log.libido === 'high') items.push({ tone: 'intimacy', icon: 'sparkles', text: 'Libido alta' });
  else if (log.libido === 'low') items.push({ tone: 'meta', icon: 'sparkles', text: 'Libido baixa' });
  if (orgasmOccurred === true) items.push({ tone: 'intimacy', icon: 'sparkles', text: 'Orgasmo' });
  else if (orgasmOccurred === false) items.push({ tone: 'meta', icon: 'sparkles', text: 'Sem orgasmo' });
  if (log.note) {
    const preview = log.note.trim();
    items.push({
      tone: 'note',
      icon: 'note',
      text: preview.length > 48 ? `${preview.slice(0, 48)}…` : preview,
    });
  }
  return items;
}

function cycleLogSummary(log) {
  if (!hasAnyLog(log)) return 'Nenhum registro para este dia.';
  return cycleLogSummaryItems(log)
    .map((item) => item.text)
    .join(' · ');
}

export { cyclePeriodKey, syncLatestCycleWeight };
export const cyclePeriodEnd = (period) => period.end || period.start;

function cycleCalendarPhase(day, stats) {
  return estimatedCyclePhase(day, stats.starts, stats.avg, stats.set, stats.canEstimateFertility);
}

export function viewCiclo() {
  return renderCycleView({
    pageHead: (tab, actions, picker) =>
      voceHead(tab, { habits: areaOn('habits'), cycle: areaOn('cycle'), actions, picker }),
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
    CYC_OPTION_ICON,
    cap,
    ymLabel,
  });
}

// O resumo do diálogo "Resumo para consulta", refeito quando muda uma opção ou uma pergunta.
export function cycleReportDialogHtml(d) {
  const todayKey = today();
  return cycleReportHtml(
    buildCycleReport({
      cycleLog: S.cycleLog,
      stats: cycleStats(S.cycleLog, S.cycle, todayKey),
      asOfDate: todayKey,
      getLabel: cycLabel,
      goal: S.settings?.prefs?.cycleGoal,
      includeMedication: Boolean(d.includeMedication),
      includeNotes: Boolean(d.includeNotes),
    }),
    { esc, longDate, shortDate, plural },
  );
}
