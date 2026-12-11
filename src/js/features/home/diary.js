// Diário de hoje (rodada 33): página em branco no fim do Início, humor opcional em 5 sóis
// e uma pergunta só quando a pessoa pede. Funções puras.

// Humor de 1 (Difícil) a 5 (Ótimo), em símbolos de sol.
export const DIARY_MOODS = Object.freeze([
  [1, '☁', 'Difícil'],
  [2, '◔', 'Pesado'],
  [3, '◑', 'Normal'],
  [4, '◕', 'Bom'],
  [5, '☀', 'Ótimo'],
]);

export const DIARY_PROMPTS = Object.freeze([
  'O que foi bom hoje, mesmo que pequeno?',
  'O que você quer lembrar deste dia?',
  'O que pesou hoje?',
  'Com quem você conversou hoje?',
  'O que você faria diferente?',
  'Pelo que você é grata hoje?',
  'O que te deu energia hoje?',
  'O que pode ficar para amanhã?',
]);

export const DIARY_TEXT_MAX = 20000;

export function diaryEntryFor(diary, day) {
  return (Array.isArray(diary) ? diary : []).find((entry) => entry?.date === day) || null;
}

export function diaryMood(value) {
  return DIARY_MOODS.find(([mood]) => mood === value) || null;
}

// Começo do texto para a lista de dias: uma linha, sem quebrar palavra no meio.
export function diaryPreview(text, max = 90) {
  const clean = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

// Atualiza (ou cria) a entrada do dia sem mexer nas outras; entrada sem texto nem humor sai da lista.
export function upsertDiaryEntry(diary, day, patch) {
  const list = Array.isArray(diary) ? diary.filter((entry) => entry?.date !== day) : [];
  const current = diaryEntryFor(diary, day) || { date: day, text: '', mood: null };
  const next = { ...current, ...patch, date: day };
  next.text = String(next.text || '').slice(0, DIARY_TEXT_MAX);
  if (!Number.isInteger(next.mood) || next.mood < 1 || next.mood > 5) next.mood = null;
  const keep = next.text.trim() || next.mood || next.photo;
  return (keep ? [...list, next] : list).sort((a, b) => a.date.localeCompare(b.date));
}

// Dias anteriores, do mais novo para o mais velho, com o começo do texto.
export function diaryHistory(diary, today) {
  return (Array.isArray(diary) ? diary : [])
    .filter((entry) => entry?.date && entry.date < today && (String(entry.text || '').trim() || entry.mood))
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((entry) => ({
      date: entry.date,
      preview: diaryPreview(entry.text),
      mood: diaryMood(entry.mood),
      photo: Boolean(entry.photo),
    }));
}

// "Quinta, 10 de dezembro" (com o ano quando não é o ano de hoje).
export { fullDayLabel as diaryDayLabel } from '../../utils/dates.js';
