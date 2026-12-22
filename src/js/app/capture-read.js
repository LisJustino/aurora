// Lê o que foi escrito no "+". A prévia e o salvamento usam esta mesma leitura, para nunca dizerem coisas diferentes.
import { addDays, longDate, today } from '../utils/dates.js';
import { splitCapture } from '../features/capture/split.js';
import { isAreaOn } from '../features/cycle/access.js';
import { cycLabel } from '../features/cycle/options.js';
import { parseQuickSymptoms } from '../features/cycle/quick-symptoms.js';
import { isLikelyQuickFinanceCapture, parseQuickFinanceEntry } from '../features/finance/quick-entry.js';
import { parseQuickWaterCapture } from '../features/habits/water-goal.js';
import { parseQuickDate } from '../features/planning/quick-date.js';
import { parseQuickRepeat, repeatLabel, repeatRuleLabel } from '../features/planning/recurrence.js';
import { hasCurrentCycleDataConsent } from '../services/cycle-consent.js';
import { captureKnownWords } from './capture-words.js';
import { parseQuickPriority } from './forms-parse.js';
import { accountSession, S, ui } from './state.js';

// Contas, categorias e padrões de Finanças chegam por registro (finance-forms.js), para este arquivo não
// importar as telas e fechar um ciclo.
let financeTools = null;
export function registerCaptureFinance(tools) {
  financeTools = tools;
}

const areaOn = (area) => isAreaOn(S.settings.areas, area, S.settings.profile);
const FORCE_TASK = /^tarefa:\s*/i;

const dayLabel = (day) =>
  day === today()
    ? 'hoje'
    : day === addDays(today(), 1)
      ? 'amanhã'
      : day === addDays(today(), -1)
        ? 'ontem'
        : longDate(day);

// Sem o consentimento atual, nada vai para o Ciclo: o texto continua virando tarefa.
const cycleReady = () => areaOn('cycle') && (ui.preview || hasCurrentCycleDataConsent(accountSession?.user));

const financeReady = () => Boolean(financeTools) && areaOn('finances') && S.finance.accounts.length > 0;

function readFinance(text, knownWords) {
  if (!financeReady() || !isLikelyQuickFinanceCapture(text, { knownWords })) return null;
  const { accountDisplayName, guessCategory, guessCategoryInfo, isCredit, recentTransactionDefaults } = financeTools;
  const parsed = parseQuickFinanceEntry(text, {
    todayIso: today(),
    accounts: S.finance.accounts,
    accountDisplayName,
    isCredit,
    guessCategory,
    defaultOutAccountId: recentTransactionDefaults('out').accountId,
    defaultInAccountId: recentTransactionDefaults('in').accountId,
  });
  if (!parsed.valid) return { kind: 'finance', text, invalid: true };
  const guess = guessCategoryInfo(parsed.cleanDesc, parsed.kind);
  return {
    kind: 'finance',
    text,
    entryKind: parsed.kind,
    cents: parsed.cents,
    category: parsed.category,
    installments: parsed.installments,
    dateLabel: parsed.date === today() ? '' : dayLabel(parsed.date),
    fromLast: guess.source === 'last' && guess.category === parsed.category,
  };
}

function readTask(text) {
  const quick = parseQuickPriority(text);
  const taskKind = /(^|\s)#compromisso\b/i.test(quick.title) ? 'appointment' : 'task';
  const repeat = taskKind === 'task' ? parseQuickRepeat(quick.title, today()) : null;
  const parsedDate = parseQuickDate(repeat ? repeat.title : quick.title, today());
  const date =
    repeat && !parsedDate.recognized && !parsedDate.error
      ? { ...parsedDate, date: repeat.date, time: repeat.time, recognized: true }
      : parsedDate;
  return {
    kind: 'task',
    text,
    taskKind,
    priority: quick.priority,
    title: date.title,
    error: date.error,
    recognized: date.recognized,
    date: date.date,
    dateLabel: dayLabel(date.date),
    time: date.time,
    repeatInfo: repeat,
    repeat: repeat ? repeatRuleLabel(repeat.repeatRule) || repeatLabel(repeat.repeat, date.date) : '',
  };
}

function readOne(text, knownWords) {
  const waterMl = areaOn('habits') ? parseQuickWaterCapture(text) : null;
  if (waterMl) return { kind: 'water', text, ml: waterMl };
  const symptoms = cycleReady() ? parseQuickSymptoms(text, today()) : null;
  if (symptoms) {
    const labels = Object.entries(symptoms.selections).flatMap(([category, values]) =>
      values.map((value) => cycLabel(category, value)),
    );
    return { kind: 'cycle', text, ...symptoms, labels, dateLabel: dayLabel(symptoms.day) };
  }
  return readFinance(text, knownWords) || readTask(text);
}

/** Devolve a lista do que a frase vai criar: quase sempre um item; vários quando cada parte se sustenta sozinha. */
export function readCapture(input) {
  const raw = String(input || '').trim();
  if (!raw) return [];
  if (FORCE_TASK.test(raw)) return [readTask(raw.replace(FORCE_TASK, ''))];
  const knownWords = captureKnownWords();
  const whole = readOne(raw, knownWords);
  if (whole.kind === 'water' || whole.kind === 'cycle') return [whole];
  const kindOf = (part) => {
    const item = readOne(part, knownWords);
    if (item.kind === 'finance') return item.invalid ? '' : item.kind;
    if (item.kind !== 'task') return item.kind;
    const ready = item.recognized && !item.error && item.title && (item.taskKind === 'task' || item.time);
    return ready ? item.kind : '';
  };
  const parts = splitCapture(raw, kindOf);
  return parts.length > 1 ? parts.map((part) => readOne(part, knownWords)) : [whole];
}
