import { cycleDayNumber, cycleStats, topSymptoms } from '../features/cycle/calculations.js';
import { applyWeightToWaterHabits } from '../features/habits/model.js';
import { estimateWaterGoal } from '../features/habits/water-goal.js';
import { CYCLE_SOCIAL_OPTIONS, CYCLE_TEST_RESULTS } from '../features/cycle/log.js';
import { clamp, plural } from './core.js';
import { ymLabel } from './finance-view.js';
import { areaPageTitle, cap, gate } from './shell.js';
import { estimatedCyclePhase, renderCycleView, S, ui, weekStartDay } from './state.js';

// Ciclo: catálogo de opções do dia (inspirado em Clue/Flo, 100% compatível com o esquema do banco)
export const CYC = [
  {
    id: 'flow',
    title: 'Fluxo',
    single: true,
    opts: [
      ['spot', 'Escape'],
      ['light', 'Leve'],
      ['medium', 'Médio'],
      ['heavy', 'Intenso'],
    ],
  },
  {
    id: 'pain',
    title: 'Dor e corpo',
    subgroups: [
      { label: 'Pelve e ciclo', values: ['cramp', 'pelvic', 'ovary', 'breast', 'back'] },
      { label: 'Cabeça e corpo', values: ['head', 'migraine', 'muscle', 'joint', 'leg-heavy', 'dizziness'] },
      { label: 'Temperatura e conforto', values: ['hotflash', 'chills', 'vulva', 'pain-sex', 'dryness'] },
    ],
    opts: [
      ['cramp', 'Cólica'],
      ['pelvic', 'Dor pélvica'],
      ['ovary', 'Dor no ovário'],
      ['breast', 'Seios sensíveis'],
      ['back', 'Dor nas costas'],
      ['head', 'Dor de cabeça'],
      ['migraine', 'Enxaqueca'],
      ['muscle', 'Dor muscular'],
      ['joint', 'Dor nas articulações'],
      ['leg-heavy', 'Pernas pesadas'],
      ['dizziness', 'Tontura'],
      ['hotflash', 'Ondas de calor'],
      ['chills', 'Calafrios'],
      ['vulva', 'Desconforto íntimo'],
      ['pain-sex', 'Dor na relação'],
      ['dryness', 'Ressecamento íntimo'],
    ],
  },
  {
    id: 'mood',
    title: 'Mente e sentimentos',
    subgroups: [
      { label: 'Bem-estar e clareza', values: ['happy', 'calm', 'energized', 'focused', 'confident'] },
      {
        label: 'Emoções e oscilações',
        values: [
          'sensitive',
          'moodswings',
          'irritated',
          'anxious',
          'sad',
          'tearful',
          'stressed',
          'apathetic',
          'selfcritical',
        ],
      },
      { label: 'Foco e memória', values: ['concentration', 'memory', 'brainfog'] },
    ],
    opts: [
      ['happy', 'Feliz'],
      ['calm', 'Tranquila'],
      ['energized', 'Com energia'],
      ['focused', 'Focada'],
      ['confident', 'Confiante'],
      ['sensitive', 'Sensível'],
      ['moodswings', 'Oscilação de humor'],
      ['irritated', 'Irritada'],
      ['anxious', 'Ansiosa'],
      ['sad', 'Triste'],
      ['tearful', 'Vontade de chorar'],
      ['stressed', 'Sobrecarregada'],
      ['apathetic', 'Sem ânimo'],
      ['selfcritical', 'Autocrítica'],
      ['concentration', 'Dificuldade de concentração'],
      ['memory', 'Esquecimentos ou lapsos de memória'],
      ['brainfog', 'Mente nebulosa'],
    ],
  },
  { id: 'social', title: 'Vida social', opts: CYCLE_SOCIAL_OPTIONS },
  {
    id: 'energy',
    title: 'Energia',
    single: true,
    opts: [
      ['exhausted', 'Exausta'],
      ['low', 'Baixa'],
      ['oscillating', 'Oscilante'],
      ['normal', 'Normal'],
      ['high', 'Alta'],
    ],
  },
  {
    id: 'digestion',
    title: 'Digestão e apetite',
    subgroups: [
      {
        label: 'Digestão',
        values: ['bloat', 'retaining', 'gas', 'nausea', 'heartburn', 'stomachache', 'constip', 'diarrhea'],
      },
      { label: 'Apetite e vontades', values: ['sweet', 'salt', 'hungry', 'lowappetite'] },
    ],
    opts: [
      ['bloat', 'Inchaço'],
      ['retaining', 'Retenção de líquido'],
      ['gas', 'Gases'],
      ['nausea', 'Enjoo'],
      ['heartburn', 'Azia'],
      ['stomachache', 'Dor de estômago'],
      ['constip', 'Prisão de ventre'],
      ['diarrhea', 'Diarreia'],
      ['sweet', 'Vontade de doce'],
      ['salt', 'Vontade de salgado'],
      ['hungry', 'Muito apetite'],
      ['lowappetite', 'Pouco apetite'],
    ],
  },
  {
    id: 'sleep',
    title: 'Sono',
    single: true,
    opts: [
      ['great', 'Dormiu bem'],
      ['short', 'Dormiu pouco'],
      ['woke', 'Acordou à noite'],
      ['restless', 'Sono agitado'],
      ['insomnia', 'Insônia'],
      ['dreams', 'Sonhos vívidos'],
      ['sleepy', 'Muito sono'],
    ],
  },
  {
    id: 'skin',
    title: 'Pele e cabelo',
    subgroups: [
      { label: 'Pele', values: ['goodskin', 'acne', 'oilyskin', 'dryskin', 'sensitive-skin'] },
      { label: 'Cabelo', values: ['goodhair', 'oilyhair', 'dryhair', 'hairfall'] },
    ],
    opts: [
      ['goodskin', 'Pele boa'],
      ['acne', 'Acne'],
      ['oilyskin', 'Pele oleosa'],
      ['dryskin', 'Pele seca'],
      ['sensitive-skin', 'Pele sensível'],
      ['goodhair', 'Cabelo bom'],
      ['oilyhair', 'Cabelo oleoso'],
      ['dryhair', 'Cabelo ressecado'],
      ['hairfall', 'Queda de cabelo'],
    ],
  },
  {
    id: 'discharge',
    title: 'Corrimento',
    single: true,
    opts: [
      ['none', 'Nenhum'],
      ['sticky', 'Pegajoso'],
      ['creamy', 'Cremoso'],
      ['watery', 'Aquoso'],
      ['eggwhite', 'Clara de ovo'],
      ['spotting-tint', 'Rosado ou marrom'],
      ['abundant', 'Abundante'],
      ['atypical', 'Alterado'],
    ],
  },
];

export const CYC_ICON = {
  flow: 'droplet',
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

export const cycLabel = (cat, v) => (CYC.find((c) => c.id === cat)?.opts.find((o) => o[0] === v) || [undefined, v])[1];
const cycleTestResultLabel = (value) => CYCLE_TEST_RESULTS.find(([id]) => id === value)?.[1] || '';
export const dayLog = (k) => S.cycleLog[k] || {};
export const isBleeding = (l) => ['light', 'medium', 'heavy'].includes(l.flow);
export const hasAnyLog = (l) =>
  !!l &&
  (l.flow ||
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

export function syncLatestCycleWeight() {
  const latest = Object.entries(S.cycleLog)
    .filter(([, log]) => Number.isFinite(log?.weightKg))
    .sort(([dayA], [dayB]) => dayB.localeCompare(dayA))[0];
  if (!latest) return false;
  const [, log] = latest;
  if (!estimateWaterGoal({ weightKg: log.weightKg, age: S.settings.profile.age })) return false;
  S.settings.profile.weightKg = log.weightKg;
  applyWeightToWaterHabits(S.habits, log.weightKg, S.settings.profile.age);
  return true;
}

export const cyclePeriodKey = (period) => `${period.start}|${period.end || ''}`;
export const cyclePeriodEnd = (period) => period.end || period.start;

function cycleCalendarPhase(day, stats) {
  return estimatedCyclePhase(day, stats.starts, stats.avg, stats.set, stats.canEstimateFertility);
}

export function viewCiclo() {
  return renderCycleView({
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
