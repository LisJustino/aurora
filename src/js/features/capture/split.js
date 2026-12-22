// "mercado 84,50 e dentista quinta 14h": separa a frase do "+" quando cada parte se sustenta sozinha.
const SEPARATOR = /\s*;\s*|,\s+(?:e\s+)?|\s+e\s+/giu;
const MAX_PARTS = 4;
// "aniversário da Ana sexta e do Pedro sábado": a segunda parte depende da primeira.
const DEPENDENT_START = /^(?:d[aeo]s?|n[ao]s?|com|para|pra|em|at[ée]|[àa]s?|aos?)\s/iu;
// "toda terça, quinta e sábado": ainda é a lista de dias da mesma repetição.
const REPEAT_DAYS_END =
  /(?:tod[ao]s?|[àa]s|aos)\s(?:.*\s)?(?:segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado|domingo)s?(?:-feiras?)?$/iu;
const DAY_START = /^(?:segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado|domingo)s?(?:-feiras?)?(?=[\s,;]|$)/iu;
const LOOSE_AMOUNT = /^(?:r\$\s*)?\d[\d.]*(?:,\d{1,2})?\s+(?:reais\s+)?(?:d[aeo]s?|n[ao]s?|em|com)\s+(\p{L}+)/iu;
const MONTH = /^(?:janeiro|fevereiro|mar[çc]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)$/iu;

/**
 * @param {string} input frase inteira
 * @param {(part: string) => string} kindOf tipo da parte ('finance', 'water', 'cycle', 'task') ou '' se ela não se sustenta
 * @returns {string[]} uma ou mais partes; a frase inteira quando não dá para separar com segurança
 */
export function splitCapture(input, kindOf) {
  const parts = [];
  let rest = String(input || '').trim();
  while (rest && parts.length < MAX_PARTS - 1) {
    const cut = firstCut(rest, kindOf);
    if (!cut) break;
    parts.push(cut.left);
    rest = cut.right;
  }
  return [...parts, rest];
}

function firstCut(text, kindOf) {
  for (const match of text.matchAll(SEPARATOR)) {
    const left = text.slice(0, match.index).trim();
    let right = text.slice(match.index + match[0].length).trim();
    if (!left || !right || DEPENDENT_START.test(right)) continue;
    if (REPEAT_DAYS_END.test(left) && DAY_START.test(right)) continue;
    const kind = kindOf(left);
    if (!kind) continue;
    // "gastei 30 no mercado e 20 na padaria": o segundo valor segue o verbo do primeiro.
    const loose = kind === 'finance' ? right.match(LOOSE_AMOUNT) : null;
    if (loose && !MONTH.test(loose[1])) {
      right = `${left.match(/^(?:gastei|paguei|recebi|ganhei)(?=\s)/i)?.[0] || 'gastei'} ${right}`;
    }
    if (kindOf(right) || firstCut(right, kindOf)) return { left, right };
  }
  return null;
}
