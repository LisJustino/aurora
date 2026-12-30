// Diário de hoje (rodada 33): página em branco no fim do Início, humor opcional em 5 sóis
// e uma pergunta só quando a pessoa pede. Funções puras.

import { addDays, addMonths, shiftMonth } from '../../utils/dates.js';

// Humor de 1 (Difícil) a 5 (Ótimo). O símbolo de texto serve onde não há desenho (lista de dias, exportação);
// na tela, cada humor usa o ícone do mesmo traço (DIARY_MOOD_ICONS), sem emoji.
export const DIARY_MOODS = Object.freeze([
  [1, '☁', 'Difícil'],
  [2, '◔', 'Puxado'],
  [3, '◑', 'Normal'],
  [4, '◕', 'Bom'],
  [5, '☀', 'Ótimo'],
]);
export const DIARY_MOOD_ICONS = Object.freeze({
  1: 'moodHard',
  2: 'moodHeavy',
  3: 'moodOkay',
  4: 'moodGood',
  5: 'moodGreat',
});

const DIARY_PROMPTS = Object.freeze([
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

// Pergunta do dia: muda a cada dia sozinha; "Outra pergunta" avança a partir dela.
export function diaryPromptFor(day, offset = 0) {
  const [y, m, d] = String(day).split('-').map(Number);
  const dayNumber = Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86400000);
  const step = Number.isInteger(offset) ? offset : 0;
  const size = DIARY_PROMPTS.length;
  return DIARY_PROMPTS[(((dayNumber + step) % size) + size) % size];
}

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

// Só volta como lembrança um dia normal, bom ou ótimo. Sem humor anotado, não dá para saber: fica de fora.
const KIND_MOOD = 3;
const LOOK_BACK = Object.freeze([
  [12, 'Há um ano'],
  [1, 'Há um mês'],
]);
const HIDDEN_MAX = 200;

const isMemory = (entry) => Boolean(String(entry?.text || '').trim()) && entry.mood >= KIND_MOOD;

// A página deste mesmo dia, um ano ou um mês atrás. `hidden` são os dias que a pessoa escondeu.
export function diaryMemory(diary, today, hidden = []) {
  for (const [months, title] of LOOK_BACK) {
    const day = addMonths(today, -months);
    const entry = diaryEntryFor(diary, day);
    if (isMemory(entry) && !hidden.includes(day)) return { title, entry };
  }
  return null;
}

export const hideMemory = (hidden, day) =>
  [...(Array.isArray(hidden) ? hidden : []).filter((other) => other !== day), day].slice(-HIDDEN_MAX);

// Os dias de um mês, com a página de cada um, se houver.
export const diaryMonth = (diary, month) => diaryDays(diary, `${month}-01`, addDays(`${shiftMonth(month, 1)}-01`, -1));

// Os dias de um período, o primeiro e o último incluídos.
export function diaryDays(diary, from, to) {
  const pages = new Map((Array.isArray(diary) ? diary : []).map((entry) => [entry?.date, entry]));
  const days = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const entry = pages.get(day);
    days.push({
      day,
      hasPage: Boolean(entry && (String(entry.text || '').trim() || entry.mood)),
      mood: entry?.mood || null,
    });
  }
  return days;
}

// "Quinta, 10 de dezembro" (com o ano quando não é o ano de hoje).
export { fullDayLabel as diaryDayLabel } from '../../utils/dates.js';
