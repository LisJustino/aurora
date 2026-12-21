import { addDays, pad } from '../../utils/dates.js';
import { amountWordsToDigits } from './amount-words.js';

const TAG_TOKEN_RE = /(?:^|\s)#([a-zA-ZÀ-ÿ0-9_-]{1,24})(?=\s|$|[.,;!?])/g;
const STRIP_TAG_RE = /(?:^|\s)#[a-zA-ZÀ-ÿ0-9_-]{1,24}(?=\s|$|[.,;!?])/g;

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function normalizeFinanceTag(tag) {
  const clean = String(tag || '')
    .trim()
    .replace(/^#+/, '')
    .replace(/[^a-zA-ZÀ-ÿ0-9_-]+/g, '')
    .toLocaleLowerCase('pt-BR')
    .slice(0, 24);
  return clean;
}

export function extractFinanceTags(text) {
  const raw = String(text || '');
  const seen = new Set();
  const tags = [];
  for (const match of raw.matchAll(TAG_TOKEN_RE)) {
    const normalized = normalizeFinanceTag(match[1]);
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      tags.push(normalized);
    }
  }
  return tags;
}

export function stripFinanceTags(text) {
  return String(text || '')
    .replace(STRIP_TAG_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseTagsInput(input) {
  const seen = new Set();
  const tags = [];
  String(input || '')
    .split(/[\s,;]+/)
    .forEach((part) => {
      const normalized = normalizeFinanceTag(part);
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        tags.push(normalized);
      }
    });
  return tags.slice(0, 6);
}

export function composeDescWithTags(desc, tagsInput) {
  const inlineTags = extractFinanceTags(desc);
  const extraTags = Array.isArray(tagsInput)
    ? tagsInput.map(normalizeFinanceTag).filter(Boolean)
    : parseTagsInput(tagsInput);
  const allTags = [...new Set([...inlineTags, ...extraTags])].slice(0, 6);
  const cleanDesc = stripFinanceTags(desc).slice(0, 80);
  if (!allTags.length) return cleanDesc;
  const suffix = allTags.map((tag) => `#${tag}`).join(' ');
  return cleanDesc ? `${cleanDesc} ${suffix}`.slice(0, 140) : suffix.slice(0, 140);
}

function parseAmountToken(token) {
  const cleaned = token.replace(/^r\$\s*/i, '').replace(/^[+-]/, '');
  if (!/^\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?$|^\d+(?:[.,]\d{1,2})?$/.test(cleaned)) return null;
  let normalized = cleaned;
  if (/^\d{1,3}(?:\.\d{3})+$/.test(cleaned)) {
    normalized = cleaned.replace(/\./g, ''); // ponto de milhar: 1.500 são mil e quinhentos
  } else if (cleaned.includes(',') && cleaned.includes('.')) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (cleaned.includes(',')) {
    normalized = cleaned.replace(',', '.');
  }
  const value = Number(normalized);
  if (!Number.isFinite(value) || value <= 0 || value > 999999999) return null;
  return Math.round(value * 100);
}

function resolveDateFromParts(day, month, todayIso) {
  const [ty, tm] = todayIso.split('-').map(Number);
  const m = month || tm;
  if (m < 1 || m > 12) return null;
  const lastDay = new Date(ty, m, 0).getDate();
  if (day < 1 || day > lastDay) return null;
  return `${ty}-${pad(m)}-${pad(day)}`;
}

const foldWord = (word) =>
  String(word || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
// Palavras que já viraram gasto antes (primeira palavra das descrições e nomes de categoria).
// Com elas, "uber 25" vira gasto mesmo sem vírgula nem R$.
export function quickFinanceKnownWords({ transactions = [], categories = [] } = {}) {
  const words = new Set();
  for (const tx of transactions) {
    if (tx?.type && tx.type !== 'expense' && tx.type !== 'out') continue;
    const first = foldWord(String(tx?.desc || tx?.description || '').split(/\s+/)[0]);
    if (first.length >= 3) words.add(first);
  }
  for (const category of categories) {
    const name = typeof category === 'string' ? category : category?.name;
    const first = foldWord(String(name || '').split(/\s+/)[0]);
    if (first.length >= 3) words.add(first);
  }
  return words;
}
// "uber 25": palavras e um número inteiro no fim, sem data nem hora, e a primeira palavra já foi gasto antes.
function isKnownWholeNumberExpense(raw, knownWords) {
  if (!knownWords?.size) return false;
  const match = raw.match(/^([\p{L}][\p{L}\s'-]{1,60}?)\s+(\d{1,6})$/u);
  if (!match) return false;
  const words = match[1].trim().split(/\s+/);
  if (words.length > 4) return false;
  if (
    words.some((word) =>
      /^(?:dia|hoje|amanha|amanhã|depois|segunda|terca|terça|quarta|quinta|sexta|sabado|sábado|domingo|as|às)$/i.test(
        word,
      ),
    )
  )
    return false;
  return knownWords.has(foldWord(words[0]));
}

const AMOUNT = '\\d[\\d.]*(?:,\\d{1,2})?';
const REAIS_RE = new RegExp(`(?:^|\\s)${AMOUNT}\\s+(?:reais|real|contos?|pilas?)(?=[\\s.,;!?]|$)`, 'i');
const TOTAL_IN_PARCELS_RE = new RegExp(`(?:^|\\s)${AMOUNT}\\s+(?:reais\\s+)?em\\s+\\d{1,2}x(?=\\s|$)`, 'i');
const PARCELS_RE = new RegExp(
  `(?:^|\\s)(?:em\\s+)?(\\d{1,2})x(?:\\s+de\\s+(?:r\\$\\s*)?(${AMOUNT})(?=\\s|$))?(?:\\s+sem\\s+juros)?(?=\\s|$)`,
  'i',
);
// "juntar 500 reais", "cobrar 50 reais da Ana": ainda vai acontecer, continua tarefa.
const MONEY_TODO_RE = /^(?:juntar|guardar|pedir|cobrar|sacar|levar|devolver|economizar|pagar|depositar|transferir)\s/i;

export function isLikelyQuickFinanceCapture(input, { knownWords } = {}) {
  const raw = amountWordsToDigits(input).trim();
  if (!raw || /(?:^|\s)#compromisso\b/i.test(raw)) return false;
  // 1) Marcador explícito de moeda ("R$ 42", "R$42,50")
  if (/(?:^|\s)r\$\s*\d/i.test(raw)) return true;
  // 2) Prefixo explícito de receita/despesa com número ("+freela 300", "gastei 45 almoço", "recebi 1200")
  if (/^(?:\+|(?:receita|recebi|entrada|ganhei|despesa|gastei|paguei)\b)/i.test(raw) && /\d/.test(raw)) return true;
  // 3) Valor decimal brasileiro com centavos ("mercado 85,50", "café 12,00"), evitando horários ou datas soltas
  if (/(?:^|\s)\d{1,3}(?:\.\d{3})*,\d{2}(?=\s|$)/.test(raw)) return true;
  // 4) Valor com "reais" ou total parcelado ("almoço 30 reais", "tênis 300 em 3x")
  if (!MONEY_TODO_RE.test(raw) && (REAIS_RE.test(raw) || TOTAL_IN_PARCELS_RE.test(raw))) return true;
  // 5) Número inteiro depois de uma palavra que já foi gasto antes ("uber 25", "mercado 120")
  return isKnownWholeNumberExpense(raw, knownWords);
}

export function parseQuickFinanceEntry(
  input,
  {
    todayIso,
    accounts = [],
    accountDisplayName = (account) => account?.name || '',
    isCredit = (account) => account?.type === 'credit',
    guessCategory = () => 'Outros',
    defaultOutAccountId = '',
    defaultInAccountId = '',
  } = {},
) {
  const raw = amountWordsToDigits(input).trim();
  if (!raw) return { valid: false, empty: true };

  const tags = extractFinanceTags(raw);
  let text = stripFinanceTags(raw);
  let kind = 'out';
  let paid = null;
  let date = todayIso;
  let installments = 1;
  let parcelCents = 0;
  let hadVerb = false;

  if (/^\+/.test(text)) {
    kind = 'in';
    text = text.slice(1).trim();
  } else if (/^(?:receita|recebi|entrada|ganhei)\b/i.test(text)) {
    kind = 'in';
    text = text.replace(/^(?:receita|recebi|entrada|ganhei)\b\s*/i, '').trim();
    hadVerb = true;
  } else if (/^(?:despesa|gastei|paguei|comprei)\b/i.test(text)) {
    kind = 'out';
    text = text.replace(/^(?:despesa|gastei|paguei|comprei)\b\s*/i, '').trim();
    hadVerb = true;
  }

  const parcelMatch = text.match(PARCELS_RE);
  if (parcelMatch) {
    const n = Number(parcelMatch[1]);
    if (n >= 2 && n <= 60) {
      installments = n;
      // "3x de 100": o valor é de cada parcela.
      parcelCents = parcelMatch[2] ? parseAmountToken(parcelMatch[2]) || 0 : 0;
      text = text.replace(parcelMatch[0], ' ').replace(/\s+/g, ' ').trim();
    }
  }

  if (/(?:^|\s)(?:pendente|a pagar|a receber)(?=\s|$)/i.test(text)) {
    paid = false;
    text = text
      .replace(/(?:^|\s)(?:pendente|a pagar|a receber)(?=\s|$)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Datas naturais: hoje, ontem, amanha, DD/MM
  if (/(?:^|\s)ontem(?=\s|$)/i.test(text)) {
    date = addDays(todayIso, -1);
    text = text
      .replace(/(?:^|\s)ontem(?=\s|$)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  } else if (/(?:^|\s)amanh[aã](?=\s|$)/i.test(text)) {
    date = addDays(todayIso, 1);
    text = text
      .replace(/(?:^|\s)amanh[aã](?=\s|$)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  } else if (/(?:^|\s)hoje(?=\s|$)/i.test(text)) {
    date = todayIso;
    text = text
      .replace(/(?:^|\s)hoje(?=\s|$)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  } else {
    const dateMatch = text.match(/(?:^|\s)(?:dia\s+)?(\d{1,2})\/(\d{1,2})(?=\s|$)/i);
    if (dateMatch) {
      const resolved = resolveDateFromParts(Number(dateMatch[1]), Number(dateMatch[2]), todayIso);
      if (resolved) {
        date = resolved;
        text = text.replace(dateMatch[0], ' ').replace(/\s+/g, ' ').trim();
      }
    }
  }

  let matchedAccount = null;
  const normalizedWords = text.split(/\s+/).filter(Boolean);
  if (kind === 'out') {
    const creditAccounts = accounts.filter(isCredit);
    if (creditAccounts.length && /(?:^|\s)cart[aã]o(?=\s|$)/i.test(text)) {
      matchedAccount = creditAccounts[0];
      text = text
        .replace(/(?:^|\s)cart[aã]o(?=\s|$)/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }
  }
  if (!matchedAccount && accounts.length) {
    const eligible = kind === 'in' ? accounts.filter((account) => !isCredit(account)) : accounts;
    for (const account of eligible) {
      const nameNorm = normalizeText(accountDisplayName(account));
      if (!nameNorm || nameNorm.length < 3) continue;
      const idx = normalizedWords.findIndex((word) => normalizeText(word) === nameNorm);
      if (idx >= 0) {
        matchedAccount = account;
        const token = normalizedWords[idx].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        text = text
          .replace(new RegExp(`(?:^|\\s)${token}(?=\\s|$)`, 'i'), ' ')
          .replace(/\s+/g, ' ')
          .trim();
        break;
      }
    }
  }

  // Extract amount token (prefer last numeric token in text)
  const tokens = text.split(/\s+/).filter(Boolean);
  let amountIndex = -1;
  let cents = 0;
  for (let index = tokens.length - 1; index >= 0; index--) {
    const parsed = parseAmountToken(tokens[index]);
    if (parsed !== null) {
      amountIndex = index;
      cents = parsed;
      break;
    }
  }
  if (amountIndex < 0 && parcelCents) cents = parcelCents * installments;
  if (!cents) {
    return {
      valid: false,
      empty: false,
      error: 'Informe um valor. Ex.: mercado 85,50 ou +salario 3200',
    };
  }
  const descTokens = tokens.filter((_, index) => {
    if (index === amountIndex) return false;
    if (amountIndex >= 0 && index === amountIndex + 1 && /^(?:reais|real|contos?|pilas?)$/i.test(tokens[index]))
      return false;
    if (index === amountIndex - 1 && /^r\$$/i.test(tokens[index])) return false;
    return true;
  });
  // "gastei 30 na padaria" fica "padaria".
  const cleanDesc = descTokens
    .join(' ')
    .replace(hadVerb ? /^(?:de|do|da|dos|das|no|na|nos|nas|em|com|ao|pro|pra|para)\s+/i : /^$/, '')
    .trim();

  // Infer income automatically for salary-like words if user didn't force despesa
  if (
    kind === 'out' &&
    !/^(?:despesa|gastei|paguei|comprei)\b/i.test(raw) &&
    /\b(?:salario|salário|freela|freelance|rendimento|dividendo|reembolso)\b/i.test(cleanDesc)
  ) {
    kind = 'in';
    if (matchedAccount && isCredit(matchedAccount)) matchedAccount = null;
  }

  const eligibleAccounts = kind === 'in' ? accounts.filter((account) => !isCredit(account)) : accounts;
  const fallbackId = kind === 'in' ? defaultInAccountId : defaultOutAccountId;
  const account =
    matchedAccount ||
    eligibleAccounts.find((item) => item.id === fallbackId) ||
    eligibleAccounts.find((item) => !isCredit(item)) ||
    eligibleAccounts[0] ||
    null;

  if (!account) {
    return { valid: false, empty: false, error: 'Cadastre uma conta antes de lançar.' };
  }
  if (kind === 'in' && installments > 1) installments = 1;

  const effectivePaid = isCredit(account) ? true : paid !== null ? paid : date <= todayIso;
  const category = guessCategory(cleanDesc || (kind === 'in' ? 'Receita' : 'Despesa'), kind);
  const desc = composeDescWithTags(cleanDesc || category, tags);

  return {
    valid: true,
    empty: false,
    kind,
    cents,
    date,
    cleanDesc: cleanDesc || category,
    desc,
    tags,
    category,
    accountId: account.id,
    accountName: accountDisplayName(account),
    isCreditAccount: isCredit(account),
    paid: effectivePaid,
    installments,
  };
}
