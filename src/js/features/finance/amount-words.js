// Valor por extenso no "+": "gastei trinta reais na padaria" vira "gastei 30 reais na padaria".
// Só troca quando é claramente dinheiro (seguido de "reais" ou logo depois de "gastei", "paguei"...).
const UNITS = {
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
};
const TEENS = {
  dez: 10,
  onze: 11,
  doze: 12,
  treze: 13,
  quatorze: 14,
  catorze: 14,
  quinze: 15,
  dezesseis: 16,
  dezessete: 17,
  dezoito: 18,
  dezenove: 19,
};
const TENS = {
  vinte: 20,
  trinta: 30,
  quarenta: 40,
  cinquenta: 50,
  sessenta: 60,
  setenta: 70,
  oitenta: 80,
  noventa: 90,
};
const HUNDREDS = {
  cento: 100,
  duzentos: 200,
  trezentos: 300,
  quatrocentos: 400,
  quinhentos: 500,
  seiscentos: 600,
  setecentos: 700,
  oitocentos: 800,
  novecentos: 900,
};
const CURRENCY = /^(?:reais|real|contos?|pilas?)$/;
const SPEND_VERB = /^(?:gastei|paguei|recebi|ganhei)$/;
const PREPOSITION = /^(?:de|do|da|dos|das|no|na|nos|nas|em|com|ao|pro|pra|para)$/;

const fold = (word) =>
  String(word || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[.,;!?]+$/, '');
const has = (table, word) => Object.hasOwn(table, word);

// Lê um número até 999 a partir da posição i. Devolve { value, next } ou null.
function readHundreds(words, start) {
  if (words[start] === 'cem') return { value: 100, next: start + 1 };
  let value = 0;
  let next = start;
  const skipAnd = () => (value && words[next] === 'e' ? next + 1 : next);
  if (has(HUNDREDS, words[next])) value += HUNDREDS[words[next++]];
  let at = skipAnd();
  if (has(TEENS, words[at])) return { value: value + TEENS[words[at]], next: at + 1 };
  if (has(TENS, words[at])) {
    value += TENS[words[at]];
    next = at + 1;
    at = skipAnd();
  }
  if (has(UNITS, words[at])) return { value: value + UNITS[words[at]], next: at + 1 };
  return value ? { value, next } : null;
}

function readNumber(words, start) {
  const head = readHundreds(words, start);
  const milAt = head ? head.next : start;
  if (words[milAt] !== 'mil') return head;
  const value = (head?.value || 1) * 1000;
  const tail = readHundreds(words, words[milAt + 1] === 'e' ? milAt + 2 : milAt + 1);
  return tail ? { value: value + tail.value, next: tail.next } : { value, next: milAt + 1 };
}

export function amountWordsToDigits(input) {
  const text = String(input || '');
  const tokens = text.trim().split(/\s+/);
  const words = tokens.map(fold);
  const spending = SPEND_VERB.test(words[0]);
  const out = [];
  let changed = false;
  for (let index = 0; index < tokens.length;) {
    const number = readNumber(words, index);
    const after = number ? words[number.next] : '';
    const afterVerb = spending && (index === 1 || words[index - 1] === 'e' || /[,;]$/.test(tokens[index - 1] || ''));
    const isMoney =
      number &&
      (CURRENCY.test(after || '') ||
        after === 'centavos' ||
        // "paguei duas contas" não é R$ 2: sem "reais", só a partir de dez e seguido de "na", "de"... ou do fim.
        (afterVerb && number.value >= 10 && (!after || PREPOSITION.test(after))));
    if (!isMoney) {
      out.push(tokens[index++]);
      continue;
    }
    out.push(`${number.value}${tokens[number.next - 1].match(/[.,;!?]+$/)?.[0] || ''}`);
    index = number.next;
    changed = true;
  }
  const digits = changed ? out.join(' ') : text;
  return digits.replace(
    /(\d+)\s+reais\s+e\s+(\d{1,2})\s+centavos/gi,
    (_, reais, cents) => `${reais},${cents.padStart(2, '0')} reais`,
  );
}
