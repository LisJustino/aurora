// Campos de Finanças sem coluna própria no banco. Como os extras dos hábitos, vão nas preferências
// da conta (preferences.financeExtras), por id, e voltam para o lançamento, o fixo ou a conta ao carregar.
const isPlainObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAX_PAY_CODE = 600;
const MAX_BALANCE_MONTHS = 120;

// Código do boleto ou Pix copia e cola: texto livre, sem quebras de linha.
export function normalizePayCode(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, MAX_PAY_CODE);
}

// "Vai voltar": parte de uma despesa que alguém vai devolver. people > 1 quando veio de "Dividir".
export function normalizeBack(back, totalCents = Infinity) {
  if (!isPlainObject(back)) return null;
  const cents = Number(back.cents);
  if (!Number.isInteger(cents) || cents <= 0 || cents > totalCents) return null;
  const from = typeof back.from === 'string' ? back.from.trim().slice(0, 60) : '';
  const people = Number.isInteger(back.people) && back.people >= 2 && back.people <= 20 ? back.people : null;
  return {
    cents,
    ...(from ? { from } : {}),
    ...(people ? { people } : {}),
    ...(back.done === true ? { done: true } : {}),
  };
}

// Saldo de uma conta de investimento no fim de cada mês, em centavos.
export function normalizeBalances(map) {
  if (!isPlainObject(map)) return null;
  const entries = Object.entries(map)
    .filter(([month, cents]) => MONTH.test(month) && Number.isInteger(cents) && Math.abs(cents) <= 1e13)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-MAX_BALANCE_MONTHS);
  return entries.length ? Object.fromEntries(entries) : null;
}

// Guarda o saldo de um mês. Devolve um mapa novo, já limpo.
export function withMonthBalance(balances, month, cents) {
  if (!MONTH.test(month) || !Number.isInteger(cents)) return normalizeBalances(balances);
  return normalizeBalances({ ...(isPlainObject(balances) ? balances : {}), [month]: cents });
}

// Os últimos meses guardados, do mais novo para o mais antigo, com a diferença para o mês guardado antes.
export function balanceHistory(balances, limit = 6) {
  const entries = Object.entries(normalizeBalances(balances) || {});
  return entries
    .map(([month, cents], index) => ({
      month,
      cents,
      delta: index > 0 ? cents - entries[index - 1][1] : null,
    }))
    .reverse()
    .slice(0, limit);
}

// Quanto cada pessoa paga quando a despesa é dividida em partes iguais; o resto dos centavos fica com quem pagou.
export function splitBack(totalCents, people) {
  if (!Number.isInteger(totalCents) || totalCents <= 0 || !Number.isInteger(people) || people < 2) return 0;
  return Math.floor(totalCents / people) * (people - 1);
}

// Lê o "Vai voltar" do formulário do lançamento. Devolve { back } (null quando não há devolução) ou { error }.
export function backFromDialog(d, totalCents, parseMoney) {
  if (!d.backMode) return { back: null };
  const from = typeof d.backFrom === 'string' ? d.backFrom : '';
  const done = d.backDone === true;
  if (d.backMode === 'split') {
    const people = Number(d.backPeople);
    if (!Number.isInteger(people) || people < 2 || people > 20)
      return { error: 'Informe de 2 a 20 pessoas, contando você.' };
    const cents = splitBack(totalCents, people);
    if (!(cents > 0)) return { error: 'O valor é pequeno demais para dividir.' };
    return { back: normalizeBack({ cents, from, people, done }, totalCents) };
  }
  const cents = parseMoney(d.backAmount);
  if (!(cents > 0) || cents > totalCents) return { error: 'Informe quanto volta, de R$ 0,01 até o valor da despesa.' };
  return { back: normalizeBack({ cents, from, done }, totalCents) };
}

const EXTRA_FIELDS = {
  tx: (record) => {
    const back = normalizeBack(record.back, record.cents);
    const extra = { ...(back ? { back } : {}), ...(record.important === true ? { important: true } : {}) };
    return Object.keys(extra).length ? extra : null;
  },
  recurring: (record) => {
    const payCode = normalizePayCode(record.payCode);
    const extra = { ...(payCode ? { payCode } : {}), ...(record.important === true ? { important: true } : {}) };
    return Object.keys(extra).length ? extra : null;
  },
  accounts: (record) => {
    const balances = record.type === 'investment' ? normalizeBalances(record.balances) : null;
    const extra = {
      ...(balances ? { balances } : {}),
      ...(record.pj === true ? { pj: true } : {}),
      ...(Array.isArray(record.mei) ? { mei: record.mei.filter((key) => typeof key === 'string') } : {}),
    };
    return Object.keys(extra).length ? extra : null;
  },
};

export function collectFinanceExtras({ tx = [], recurring = [], accounts = [] } = {}) {
  const out = {};
  for (const [kind, list] of Object.entries({ tx, recurring, accounts })) {
    const bucket = {};
    for (const record of list) {
      if (!record?.id) continue;
      const extra = EXTRA_FIELDS[kind](record);
      if (extra) bucket[record.id] = extra;
    }
    if (Object.keys(bucket).length) out[kind] = bucket;
  }
  return out;
}

// Junta os extras guardados a um registro carregado do banco, validando cada campo.
export function withFinanceExtras(record, kind, extras) {
  const stored = isPlainObject(extras?.[kind]) ? extras[kind][record.id] : null;
  if (!isPlainObject(stored) || !EXTRA_FIELDS[kind]) return record;
  const extra = EXTRA_FIELDS[kind]({ ...record, ...stored });
  return extra ? { ...record, ...extra } : record;
}
