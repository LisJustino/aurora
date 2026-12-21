// O "+" lê a frase inteira: valor por extenso, parcelas, vários dias, sintomas e duas coisas de uma vez.
import assert from 'node:assert/strict';
import test from 'node:test';

const any = new Proxy(function () {}, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => '' : key === 'then' ? undefined : any),
  apply: () => any,
  construct: () => any,
});
for (const name of ['window', 'document', 'localStorage', 'location', 'history', 'matchMedia']) {
  Object.defineProperty(globalThis, name, { value: any, configurable: true, writable: true });
}
const { S, ui } = await import('../src/js/app/state.js');
const { readCapture, registerCaptureFinance } = await import('../src/js/app/capture-read.js');
const { CAPTURE_FINANCE_TOOLS } = await import('../src/js/app/finance-forms-transactions.js');
registerCaptureFinance(CAPTURE_FINANCE_TOOLS);
const { capturePreviewSentence } = await import('../src/js/features/capture/examples.js');
const { amountWordsToDigits } = await import('../src/js/features/finance/amount-words.js');
const { parseQuickRepeat, nextDueByRule } = await import('../src/js/features/planning/recurrence.js');
const { parseQuickSymptoms } = await import('../src/js/features/cycle/quick-symptoms.js');

S.finance.accounts = [{ id: 'a', name: 'Conta', type: 'checking', initialCents: 0 }];
for (const area of ['finances', 'habits', 'water', 'cycle']) S.settings.areas[area] = true;
S.settings.profile = { ...S.settings.profile, gender: 'female', menstruates: true };
ui.preview = true;
const kinds = (text) => readCapture(text).map((item) => item.kind).join('+');

test('valor por extenso só quando é dinheiro', () => {
  assert.equal(amountWordsToDigits('gastei trinta e cinco reais na padaria'), 'gastei 35 reais na padaria');
  assert.equal(amountWordsToDigits('mil e duzentos reais de aluguel'), '1200 reais de aluguel');
  assert.equal(amountWordsToDigits('almoço vinte reais e cinquenta centavos'), 'almoço 20,50 reais');
  assert.equal(amountWordsToDigits('gastei trinta no café e vinte na feira'), 'gastei 30 no café e 20 na feira');
  for (const same of ['paguei duas contas', 'comprar três livros', 'ler um capítulo'])
    assert.equal(amountWordsToDigits(same), same);
  const [item] = readCapture('gastei trinta reais na padaria');
  assert.deepEqual([item.kind, item.cents], ['finance', 3000]);
});

test('parcelas: total "em 3x" e valor de cada uma "3x de"', () => {
  for (const text of ['tênis 300 em 3x', 'gastei 3x de 100 no tênis', 'gastei 300 no tênis em 3x sem juros']) {
    const [item] = readCapture(text);
    assert.deepEqual([item.kind, item.cents, item.installments], ['finance', 30000, 3], text);
  }
  assert.match(capturePreviewSentence(readCapture('tênis 300 em 3x')[0]), /300,00 em 3x de R\$\s100,00/);
  assert.equal(kinds('juntar 500 reais'), 'task');
});

test('repetir em mais de um dia', () => {
  const rule = parseQuickRepeat('correr 5km toda terça e quinta', '2026-12-21');
  assert.deepEqual(rule.repeatRule, { kind: 'weeks', every: 1, days: [2, 4] });
  assert.deepEqual([rule.title, rule.date], ['correr 5km', '2026-12-22']);
  assert.equal(nextDueByRule('2026-12-22', rule.repeatRule), '2026-12-24');
  assert.deepEqual(parseQuickRepeat('yoga toda segunda, quarta e sexta 7h', '2026-12-21').repeatRule.days, [1, 3, 5]);
  assert.deepEqual(parseQuickRepeat('às terças e quintas pilates', '2026-12-21').repeatRule.days, [2, 4]);
  assert.equal(parseQuickRepeat('academia toda segunda', '2026-12-21').repeatRule, undefined);
  assert.equal(readCapture('correr toda terça e quinta').length, 1);
});

test('duas coisas na mesma frase', () => {
  assert.equal(kinds('mercado 84,50 e dentista quinta 14h'), 'finance+task');
  assert.equal(kinds('gastei 30 no mercado e 20 na padaria'), 'finance+finance');
  assert.equal(kinds('água 500 e café 12,50'), 'water+finance');
  assert.equal(kinds('consulta segunda e exame quarta'), 'task+task');
  assert.equal(kinds('correr toda terça, quinta e sábado e mercado 30,00'), 'task+finance');
  assert.equal(kinds('cólica hoje e mercado 30,00'), 'cycle+finance');
  assert.match(capturePreviewSentence({ kind: 'many', items: readCapture('água 500 e café 12,50') }), /^Vão entrar 2 coisas: 1\) 500 mL/);
});

test('não separa o que é uma coisa só', () => {
  for (const text of [
    'pão e leite 12,50',
    'reunião com João e Maria sexta',
    'comprar pão e leite',
    'aniversário da Ana sexta e do Pedro sábado',
    'tarefa: mercado 84,50 e dentista quinta 14h',
  ])
    assert.equal(readCapture(text).length, 1, text);
});

test('sintoma vai para o Ciclo só quando a frase é o sintoma e o Ciclo está pronto', () => {
  const found = parseQuickSymptoms('cólica forte e dor de cabeça ontem', '2026-12-21');
  assert.deepEqual(found.selections, { pain: ['cramp', 'head'] });
  assert.equal(found.day, '2026-12-20');
  assert.equal(found.note, 'cólica forte e dor de cabeça ontem');
  for (const text of ['comprar remédio para cólica', 'cólica amanhã', 'médico da dor nas costas'])
    assert.equal(parseQuickSymptoms(text, '2026-12-21'), null, text);
  assert.equal(kinds('cólica forte hoje'), 'cycle');
  ui.preview = false; // sem o consentimento do Ciclo, nada vai para lá
  assert.equal(kinds('cólica forte hoje'), 'task');
  ui.preview = true;
  S.settings.areas.cycle = false;
  assert.equal(kinds('cólica forte hoje'), 'task');
  S.settings.areas.cycle = true;
});
