import { addDays } from '../../utils/dates.js';

// Sintomas escritos no "+". Só vale quando a frase inteira é o sintoma: "comprar remédio para cólica" é tarefa.
const SYMPTOMS = [
  ['pain', 'cramp', /^colicas?$/],
  ['pain', 'pelvic', /^dor pelvica$/],
  ['pain', 'breast', /^(?:seios sensiveis|dor nos seios|mamas sensiveis)$/],
  ['pain', 'back', /^dor (?:nas costas|na lombar)$/],
  ['pain', 'head', /^dor(?:es)? de cabeca$/],
  ['pain', 'migraine', /^enxaqueca$/],
  ['pain', 'muscle', /^dor muscular$/],
  ['pain', 'dizziness', /^tonturas?$/],
  ['pain', 'hotflash', /^ondas? de calor$/],
  ['pain', 'chills', /^calafrios?$/],
  ['digestion', 'bloat', /^(?:inchaco|inchad[ao])$/],
  ['digestion', 'nausea', /^(?:enjoos?|enjoad[ao]|nauseas?)$/],
  ['digestion', 'heartburn', /^azia$/],
  ['digestion', 'gas', /^gases$/],
  ['digestion', 'stomachache', /^dor (?:de|no) estomago$/],
  ['digestion', 'constip', /^prisao de ventre$/],
  ['digestion', 'diarrhea', /^diarreia$/],
  ['skin', 'acne', /^(?:acne|espinhas?)$/],
];
const INTENSITY = /\b(?:muit[ao]s?|fortes?|fracas?|leves?|moderad[ao]s?|intens[ao]s?)\b/g;
const FILLER = /^(?:(?:hoje|ontem|estou|to|tive|senti|sentindo|com|uma?|de novo)\s+)+/;

/** "cólica forte hoje" → { day, selections: { pain: ['cramp'] }, note: 'cólica forte hoje' }; ou null. */
export function parseQuickSymptoms(input, today) {
  const raw = String(input || '').trim();
  const text = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[.!]+$/, '');
  if (!text || (/\bhoje\b/.test(text) && /\bontem\b/.test(text))) return null;
  const selections = {};
  for (const piece of text.split(/\s*[,;+]\s*(?:e\s+)?|\s+e\s+/)) {
    const clean = piece
      .replace(INTENSITY, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(FILLER, '')
      .replace(/\s+(?:hoje|ontem|de novo)$/, '')
      .trim();
    const found = SYMPTOMS.find(([, , pattern]) => pattern.test(clean));
    if (!found) return null;
    const [category, value] = found;
    selections[category] = [...new Set([...(selections[category] || []), value])];
  }
  // O Ciclo não guarda intensidade: "forte" vai para a anotação do dia, para não se perder.
  const hasIntensity = text.search(INTENSITY) >= 0;
  return { day: /\bontem\b/.test(text) ? addDays(today, -1) : today, selections, note: hasIntensity ? raw : '' };
}
