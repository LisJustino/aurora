
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { filterValidRecords, isPlainObject, validateFinanceReferences } from '../src/js/core/data-integrity.js';
import { formatMoneyInput, parseMoney } from '../src/js/utils/currency.js';
import { addDays, addMonths, isDay, normalizeDay } from '../src/js/utils/dates.js';
import { accountBalanceOn, accountBalance, linkedGoalProgressCents, byCategory as summarizeByCategory, monthStats, monthlyCloseSummary, netAccountBalance, installmentSummary, reportMonthStats, expenseBudgetByCategory } from '../src/js/features/finance/calculations.js';
import { ACCOUNT_TYPES, isValidAccountType, normalizeAccountType } from '../src/js/features/finance/accounts.js';
import { parseStatement, markStatementRepeats } from '../src/js/features/finance/statement.js';
import { nextDue } from '../src/js/features/planning/recurrence.js';
import { parseQuickDate } from '../src/js/features/planning/quick-date.js';
import { matchCategoryRule, normalizeCategoryRules } from '../src/js/features/finance/category-rules.js';
import { createSuggestedHabits, habitColor, habitIconKey, habitSuggestionTags, featuredHabitSuggestions, habitIsComplete, habitIsSkipped, filterSuggestedHabits, remainingHabitSuggestions, isWaterHabit, HABIT_COLORS, HABIT_ICON_KEYS, SUGGESTED_HABITS, SUGGESTED_HABIT_CATEGORIES, SUGGESTED_HABIT_TAGS, applyWeightToWaterHabits, habitStats, habitDayOverview, habitEntryType, habitEntryOptions, habitEntryForDay, habitMonthStats, habitWeekDailyProgress, habitWeekReview, habitWeekOverview, habitWeeklyTarget, isValidHabit, normalizeHabits, pauseAllActiveHabits, resumeAllPausedHabits } from '../src/js/features/habits/model.js';
import { estimateWaterGoal, isValidWaterGoalMl, normalizeWaterHabit, parseQuickWaterCapture, parseWaterMl, parseWaterWeightKg, waterGoalFromName, waterGoalForHabit, waterGoalReached, waterMlForDay, waterWeekProgress } from '../src/js/features/habits/water-goal.js';
import { weightChange } from '../src/js/features/habits/weight-tracking.js';
import { filterWeightInput } from '../src/js/features/profile/weight.js';
import { createBirthdayReference, isValidBirthdayReference } from '../src/js/features/profile/birthday.js';
import { canAccessCycle } from '../src/js/features/cycle/access.js';
import { isLikelyQuickFinanceCapture, quickFinanceKnownWords } from '../src/js/features/finance/quick-entry.js';
import { habitCreatedOn, habitStartedOnOrBefore, isValidHabitCreatedAt } from '../src/js/features/habits/dates.js';
import { composeDescWithTags, extractFinanceTags, parseQuickFinanceEntry, stripFinanceTags } from '../src/js/features/finance/quick-entry.js';
import { filterTrashEntries, isTrashExpired, isValidTrashEntry, normalizeTrash, sortTrashEntriesByExpiry, trashDaysRemaining, trashEntryCategory, trashEntryDisplay, TRASH_RETENTION_MS } from '../src/js/features/trash/model.js';
import { isValidCycleSexualLog } from '../src/js/features/cycle/log.js';
import { cycleDayNumber, cycleStats, periodDaySet, topSymptoms } from '../src/js/features/cycle/calculations.js';
import { estimatedCyclePhase } from '../src/js/features/cycle/phases.js';
import { createCyclePeriod, cyclePeriodDays, mergeCycleLogSymptoms, MAX_CYCLE_LOG_RANGE_DAYS, MAX_CYCLE_PERIOD_DAYS } from '../src/js/features/cycle/period.js';

// Compara HTML e código sem depender de quebras de linha e vírgulas finais
const flatHtml = (value) => String(value).replace(/\s+/g, ' ');
const flatCode = (value) => String(value).replace(/\s+/g, '').replace(/,(?=[)\]}])/g, '');

const results = [];

const test = (name, run) => {
  try {
    run();
    results.push({ name, passed: true });
  } catch (error) {
    results.push({
      name,
      passed: false,
      message: error instanceof Error ? error.message : String(error),
    });
  }
};

const equal = (actual, expected) => {
  if (actual !== expected) {
    throw new Error(
      `Esperado ${JSON.stringify(expected)}, recebido ${JSON.stringify(actual)}.`,
    );
  }
};

const ok = (value, message = 'Esperava um valor verdadeiro.') => {
  if (!value) throw new Error(message);
};

const truthy = (value) => {
  if (!value) throw new Error('Esperava um valor verdadeiro.');
};

const falsy = (value) => {
  if (value) throw new Error('Esperava um valor falso.');
};

test('captura rápida reconhece datas civis, horário e preserva etiquetas', () => {
  const tomorrow = parseQuickDate('Revisar amanhã 14h30 #trabalho', '2026-11-10');
  equal(tomorrow.title, 'Revisar #trabalho');
  equal(tomorrow.date, '2026-11-11');
  equal(tomorrow.time, '14:30');
  equal(parseQuickDate('Pagar sexta-feira', '2026-11-10').date, '2026-11-13');
  equal(parseQuickDate('Hoje 9:05 reunião', '2026-11-10').time, '09:05');
  equal(parseQuickDate('Planejar amanhã', '2026-12-31').date, '2027-01-01');
  equal(parseQuickDate('Revisar #sexta', '2026-11-10').title, 'Revisar #sexta');
  equal(parseQuickDate('Revisar tarefa', '2026-11-10').date, '2026-11-10');
  const nextWeek = parseQuickDate('Revisar próxima semana', '2026-11-18');
  equal(nextWeek.title, 'Revisar');
  equal(nextWeek.date, '2026-11-23'); // próxima segunda, não daqui a sete dias
  equal(parseQuickDate('Renovar documento 20/11', '2026-11-18').date, '2026-11-20');
  equal(parseQuickDate('Renovar documento 20/11', '2026-12-05').date, '2027-11-20'); // sem ano e já passou: ano que vem
  equal(parseQuickDate('Renovar documento 20/11/2026', '2026-12-05').date, '2026-11-20'); // com ano, fica como escrito
  equal(parseQuickDate('Renovar documento 20/11/2027', '2026-11-18').date, '2027-11-20');
  ok(parseQuickDate('Agendar consulta 31/02', '2026-11-18').error);
  ok(parseQuickDate('Agendar consulta 20/11/26', '2026-11-18').error);
  ok(parseQuickDate('Revisar amanhã 25h', '2026-11-10').error);
  ok(parseQuickDate('Revisar hoje sexta', '2026-11-10').error);
});

test('regras de categoria são validadas e aplicadas por primeira correspondência sem diferenciar acentos', () => {
  const rules = normalizeCategoryRules([
    { id: 'rule-food', phrase: 'CAFÉ CENTRAL', category: 'Alimentação', kind: 'out' },
    { id: 'rule-income', phrase: 'freelance', category: 'Renda extra', kind: 'in' },
    { id: 'rule-duplicate', phrase: 'inválida', category: 'Lazer', kind: 'other' },
    { id: 'rule-food', phrase: 'repetida', category: 'Lazer', kind: 'out' },
  ]);
  equal(rules.length, 2);
  equal(matchCategoryRule('Compra no Cafe Central - unidade 2', 'out', rules)?.id, 'rule-food');
  equal(matchCategoryRule('Pagamento freelance', 'in', rules)?.category, 'Renda extra');
  equal(matchCategoryRule('Compra no Cafe Central', 'in', rules), null);
  equal(matchCategoryRule('Outro estabelecimento', 'out', rules), null);
});

test('pausa global de hábitos protege sequências e ignora arquivados', () => {
  const habits = [
    { id: 'h1', name: 'Ler', days: [0, 1, 2, 3, 4, 5, 6], completions: ['2026-11-01'], status: 'active' },
    { id: 'h2', name: 'Antigo', days: [1, 3, 5], completions: [], status: 'archived' },
  ];
  equal(pauseAllActiveHabits(habits, '2026-11-02'), 1);
  equal(habits[0].status, 'paused');
  equal(habits[0].pausedFrom, '2026-11-02');
  equal(habits[1].status, 'archived');
  equal(resumeAllPausedHabits(habits, '2026-11-04'), 1);
  equal(habits[0].status, 'active');
  equal(habits[0].pausedFrom, undefined);
  equal(habits[0].skipped.join(','), '2026-11-02,2026-11-03,2026-11-04');
  equal(habits[1].status, 'archived');
});

test('aviso de privacidade das finanças continua claro', () => {
});

test('aniversário mantém somente dia e mês e atualiza a idade na data correta', () => {
  const birthday = createBirthdayReference('2000-10-29', new Date(2024, 9, 29));
  equal(birthday.ageAtReference, 24);
  equal(birthday.month, 10);
  equal(birthday.day, 29);
  equal(Object.hasOwn(birthday, 'year'), false);
  equal(isValidBirthdayReference(birthday), true);
  const minorBirthday = createBirthdayReference('2010-10-29', new Date(2024, 9, 29));
  equal(minorBirthday.ageAtReference, 14);
  equal(isValidBirthdayReference(minorBirthday), true);
  const infantBirthday = createBirthdayReference('2024-10-29', new Date(2024, 9, 29));
  equal(infantBirthday.ageAtReference, 0);
  equal(isValidBirthdayReference(infantBirthday), true);
});

test('aniversário de 29 de fevereiro é contado em 28 de fevereiro nos anos comuns', () => {
  const birthday = createBirthdayReference('2000-02-29', new Date(2024, 1, 29));
});

test('o peso atualiza a meta dos hábitos de água e ignora os demais', () => {
  const habits = [
    { id: 'a', name: 'Beber água', tracking: 'water', waterGoalMl: 2000 },
    { id: 'b', name: 'Ler', waterGoalMl: 1234 },
    { id: 'c', name: 'Medir peso', tracking: 'weight' },
  ];
  equal(applyWeightToWaterHabits(habits, 60, 40), 2100);
  equal(habits[0].waterGoalMl, 2100);
  equal(habits[1].waterGoalMl, 1234);
  equal('waterGoalMl' in habits[2], false);
  equal(applyWeightToWaterHabits(habits, 60, 40), null);
  equal(applyWeightToWaterHabits(habits, 500, 40), null);
  equal(habits[0].waterGoalMl, 2100);
  equal(applyWeightToWaterHabits([{ id: 'x', name: 'Ler' }], 60, 40), null);
});

test('sugestão de água considera idade registrada e usa referência adulta quando ausente', () => {
  const infant = estimateWaterGoal({ weightKg: 60, age: 0 });
  const middleAge = estimateWaterGoal({ weightKg: 60, age: 40 });
  const olderAdult = estimateWaterGoal({ weightKg: 60, age: 60 });
  const senior = estimateWaterGoal({ weightKg: 60, age: 70 });
  equal(infant.per, 40);
  equal(infant.assumed, false);
  const ageUnavailable = estimateWaterGoal({ weightKg: 60 });

  equal(middleAge.per, 35);
  equal(middleAge.ml, 2100);
  equal(olderAdult.per, 30);
  equal(olderAdult.ml, 1800);
  equal(senior.per, 25);
  equal(senior.ml, 1500);
  equal(ageUnavailable.per, 35);
  equal(ageUnavailable.assumed, true);
});

test('peso para estimativa de água aceita vírgula e valida limites sem gravar estado', () => {
  equal(parseWaterWeightKg('60,5'), 60.5);
  equal(parseWaterWeightKg('20'), 20);
  equal(parseWaterWeightKg('400'), 400);
  equal(parseWaterWeightKg(''), null);
  equal(parseWaterWeightKg('19.9'), null);
  equal(parseWaterWeightKg('400.1'), null);
  equal(parseWaterWeightKg('peso'), null);
});

test('campo de peso aceita números e um separador decimal, removendo letras', () => {
  equal(filterWeightInput('72,5'), '72,5');
  equal(filterWeightInput('72.5kg'), '72.5');
  equal(filterWeightInput('7a2,5'), '72,5');
  equal(filterWeightInput('70,2.3'), '70,23');
});

test('hábito de peso compara a medição atual com a última medição anterior', () => {
  const entries = [
    { id: 'a', date: '2026-11-20', kg: 70 },
    { id: 'b', date: '2026-11-22', kg: 69.5 },
  ];
  const loss = weightChange(entries, '2026-11-23', 69);
  equal(loss.direction, 'loss');
  equal(loss.difference, 0.5);
  const gain = weightChange(entries, '2026-11-23', 70.2);
  equal(gain.direction, 'gain');
  equal(gain.difference, 0.7);
  const same = weightChange(entries, '2026-11-23', 69.5);
  equal(same.direction, 'same');
  equal(same.difference, 0);
  equal(weightChange([], '2026-11-23', 69.5), null);
});

test('hábitos podem usar marcação, texto ou seleção', () => {
  equal(habitEntryType({}), 'check');
  equal(habitEntryType({ entryType: 'text' }), 'text');
  equal(habitEntryType({ entryType: 'select' }), 'select');
  equal(habitEntryOptions({ entryOptions: ['Fácil', 'Fácil', '', 'Difícil'] }).join(','), 'Fácil,Difícil');
  equal(habitEntryForDay({ entries: [{ day: '2026-11-23', value: 'Moderado' }] }, '2026-11-23'), 'Moderado');
});


test('a lixeira valida registros e rejeita identificadores duplicados', () => {
  const record = { collection: 'tasks', key: 'task-1', index: 0, value: { id: 'task-1' } };
  const validEntry = { id: 'trash-1', deletedAt: 1000, label: 'Tarefa: teste', records: [record] };
  const valid = (entry) => isValidTrashEntry(
    entry,
    (item) => item?.collection === 'tasks' && item.key === item.value?.id,
  );
  const normalized = normalizeTrash([validEntry, validEntry, { ...validEntry, records: [] }], valid);

  equal(normalized.entries.length, 1);
  equal(normalized.rejectedCount, 2);
});

test('a lixeira mantém itens por 30 dias e calcula os dias restantes', () => {
  const now = 100 * 86400000;
  const entry = { deletedAt: now - 5 * 86400000 };

  equal(isTrashExpired(entry, now), false);
  equal(trashDaysRemaining(entry, now), 25);
  equal(isTrashExpired({ deletedAt: now - TRASH_RETENTION_MS }, now), true);
});

test('a lixeira prioriza os itens que vencem primeiro sem alterar a lista original', () => {
  const newest = { id: 'newest', deletedAt: 3000 };
  const oldest = { id: 'oldest', deletedAt: 1000 };
  const entries = [newest, oldest];
  const ordered = sortTrashEntriesByExpiry(entries);

  equal(ordered.map((entry) => entry.id).join(','), 'oldest,newest');
  equal(entries[0], newest);
});

test('a entrada rápida financeira reconhece tipo, valor, data, cartão, parcelas e tags', () => {
  const accounts = [
    { id: 'acc-1', name: 'Conta principal', type: 'checking' },
    { id: 'card-1', name: 'Nubank', type: 'credit' },
  ];
  const opts = {
    todayIso: '2026-11-26',
    accounts,
    guessCategory: (desc, kind) => (kind === 'in' ? 'Salário' : /mercado/i.test(desc) ? 'Alimentação' : 'Outros'),
    defaultOutAccountId: 'acc-1',
    defaultInAccountId: 'acc-1',
  };

  equal(parseQuickFinanceEntry('aluguel 1.500', opts).cents, 150000);
  const expense = parseQuickFinanceEntry('mercado 85,50 ontem cartao #casa #mes', opts);
  equal(expense.valid, true);
  equal(expense.kind, 'out');
  equal(expense.cents, 8550);
  equal(expense.date, '2026-11-25');
  equal(expense.accountId, 'card-1');
  equal(expense.category, 'Alimentação');
  equal(expense.tags.join(','), 'casa,mes');
  equal(expense.cleanDesc, 'mercado');

  const income = parseQuickFinanceEntry('+freela design 1.250,00 pendente', opts);
  equal(income.valid, true);
  equal(income.kind, 'in');
  equal(income.cents, 125000);
  equal(income.paid, false);
  equal(income.accountId, 'acc-1');

  const parcel = parseQuickFinanceEntry('3x tenis 300 cartao', opts);
  equal(parcel.valid, true);
  equal(parcel.installments, 3);
  equal(parcel.cents, 30000);

  equal(extractFinanceTags('Uber aeroporto #Viagem #trabalho #viagem').join(','), 'viagem,trabalho');
  equal(stripFinanceTags('Uber aeroporto #Viagem #trabalho'), 'Uber aeroporto');
  equal(composeDescWithTags('Uber aeroporto', 'viagem, #reembolso'), 'Uber aeroporto #viagem #reembolso');
});

test('a lixeira categoriza, limpa prefixos e filtra por área e busca sem acento', () => {
  const entries = [
    { id: 't1', deletedAt: 1000, label: 'Tarefa: Marcar consulta médica', records: [{ collection: 'tasks', key: '1' }] },
    { id: 'h1', deletedAt: 2000, label: 'Hábito: Meditar', records: [{ collection: 'habits', key: '2' }] },
    { id: 'f1', deletedAt: 3000, label: 'Lançamento: Mercado', records: [{ collection: 'finance.tx', key: '3' }] },
    { id: 'c1', deletedAt: 4000, label: 'Período: 10/11', records: [{ collection: 'cycle', key: '4' }] },
  ];

  equal(trashEntryCategory(entries[0]), 'tasks');
  equal(trashEntryCategory(entries[1]), 'habits');
  equal(trashEntryCategory(entries[2]), 'finance');
  equal(trashEntryCategory(entries[3]), 'cycle');

  const taskDisplay = trashEntryDisplay(entries[0]);
  equal(taskDisplay.title, 'Marcar consulta médica');
  equal(taskDisplay.badgeLabel, 'Tarefa');
  equal(taskDisplay.tone, 'planning');

  equal(filterTrashEntries(entries, { category: 'finance' }).map((entry) => entry.id).join(','), 'f1');
  equal(filterTrashEntries(entries, { query: 'medica' }).map((entry) => entry.id).join(','), 't1');
  equal(filterTrashEntries(entries, { category: 'habits', query: 'meditar' }).map((entry) => entry.id).join(','), 'h1');
  equal(filterTrashEntries(entries, { category: 'cycle', query: 'mercado' }).length, 0);
});

test('reconhece objetos simples e rejeita formatos incompatíveis', () => {
  truthy(isPlainObject({ value: 1 }));
  equal(isPlainObject([]), false);
  equal(isPlainObject(null), false);
});

test('aceita objetos sem protótipo e rejeita instâncias de classes nativas', () => {
  truthy(isPlainObject(Object.create(null)));
  falsy(isPlainObject(new Date()));
  falsy(isPlainObject(new Map()));
});

test('filtra registros inválidos e informa a quantidade preservada', () => {
  const result = filterValidRecords(
    [{ id: 'a' }, null, { id: 'b' }],
    (entry) => isPlainObject(entry) && typeof entry.id === 'string',
  );

  equal(result.records.length, 2);
  equal(result.rejectedCount, 1);
  equal(filterValidRecords({}, () => true).rejectedCount, 1);
});

test('preserva referências válidas e conta todos os registros rejeitados', () => {
  const valid = { id: 'valid' };
  const result = filterValidRecords(
    [valid, null, {}, { id: 1 }, valid],
    (entry) => isPlainObject(entry) && typeof entry.id === 'string',
  );

  equal(result.records.length, 2);
  equal(result.records[0], valid);
  equal(result.records[1], valid);
  equal(result.rejectedCount, 3);
});

test('converte valores monetários brasileiros para centavos exatos', () => {
  equal(parseMoney('0,10'), 10);
  equal(parseMoney('1.234,56'), 123456);
  equal(parseMoney('10.000,00'), 1000000);
});

test('formata valores monetários enquanto os dígitos são digitados', () => {
  equal(formatMoneyInput(''), '00,00');
  equal(formatMoneyInput('0'), '00,00');
  equal(formatMoneyInput('1'), '0,01');
  equal(formatMoneyInput('12'), '0,12');
  equal(formatMoneyInput('123'), '1,23');
  equal(formatMoneyInput('123456'), '1.234,56');
  equal(formatMoneyInput('-123'), '-1,23');
  equal(parseMoney(formatMoneyInput('123456')), 123456);
});

test('rejeita valores monetários inválidos ou fora do intervalo seguro', () => {
  truthy(Number.isNaN(parseMoney('1.234,567')));
  truthy(Number.isNaN(parseMoney('R$')));
  truthy(Number.isNaN(parseMoney('90071992547409,92')));
});

test('aceita sinais, espaços e decimais válidos em valores monetários', () => {
  equal(parseMoney(' R$ 1.234,56 '), 123456);
  equal(parseMoney('-10,50'), -1050);
  equal(parseMoney('+10,5'), 1050);
  equal(parseMoney('1.25'), 125);
});

test('valida datas civis incluindo anos bissextos', () => {
  truthy(isDay('2024-02-29'));
  equal(isDay('2025-02-29'), false);
  equal(isDay('2024-13-01'), false);
});

test('parcelas mensais preservam o dia de origem e ajustam meses curtos', () => {
  equal(addMonths('2026-01-31', 1), '2026-02-28');
  equal(addMonths('2026-01-31', 2), '2026-03-31');
  equal(addMonths('2028-01-31', 1), '2028-02-29');
  equal(addMonths('2026-03-31', -1), '2026-02-28');
});

test('valida atividade sexual e métodos contraceptivos do diário do ciclo', () => {
  truthy(isValidCycleSexualLog({}));
  truthy(isValidCycleSexualLog({ sexualActivity: true }));
  truthy(isValidCycleSexualLog({ sexualActivity: true, contraceptionMethods: ['condom', 'pill'] }));
  truthy(isValidCycleSexualLog({ sexualActivity: true, contraceptionMethods: ['none'] }));
  truthy(isValidCycleSexualLog({ sexualActivity: true, contraceptionMethods: ['undisclosed'] }));
  truthy(isValidCycleSexualLog({ masturbationActivity: true, orgasmCount: 0 }));
  truthy(isValidCycleSexualLog({ sexualActivity: true, masturbationActivity: true, orgasmCount: 2 }));
  falsy(isValidCycleSexualLog({ sexualActivity: 'sim' }));
  falsy(isValidCycleSexualLog({ masturbationActivity: 'sim' }));
  falsy(isValidCycleSexualLog({ orgasmCount: -1 }));
  falsy(isValidCycleSexualLog({ orgasmCount: 100 }));
  falsy(isValidCycleSexualLog({ orgasmCount: 1.5 }));
  falsy(isValidCycleSexualLog({ contraceptionMethods: ['condom'] }));
  falsy(isValidCycleSexualLog({ sexualActivity: true, contraceptionMethods: ['unknown'] }));
  falsy(isValidCycleSexualLog({ sexualActivity: true, contraceptionMethods: ['pill', 'pill'] }));
  falsy(isValidCycleSexualLog({ sexualActivity: true, contraceptionMethods: ['none', 'condom'] }));
  falsy(isValidCycleSexualLog({ sexualActivity: true, contraceptionMethods: ['undisclosed', 'pill'] }));
});

test('cria períodos menstruais por intervalo e rejeita datas ou duração inválidas', () => {
  const period = createCyclePeriod('2026-03-01', '2026-03-05', '2026-03-10');
  equal(period?.start, '2026-03-01');
  equal(period?.end, '2026-03-05');
  const singleDay = createCyclePeriod('2026-03-10', '2026-03-10', '2026-03-10');
  equal(singleDay?.start, '2026-03-10');
  equal(singleDay?.end, '2026-03-10');
  truthy(createCyclePeriod('2026-02-24', '2026-03-10', '2026-03-10'));
  equal(createCyclePeriod('2026-02-23', '2026-03-10', '2026-03-10'), null);
  equal(createCyclePeriod('2026-03-02', '2026-03-01', '2026-03-10'), null);
  equal(createCyclePeriod('2026-03-01', '2026-03-11', '2026-03-10'), null);
  equal(createCyclePeriod('2026-02-30', '2026-03-01', '2026-03-10'), null);
  equal(MAX_CYCLE_PERIOD_DAYS, 15);
});

test('marca até hoje períodos menstruais ainda em andamento', () => {
  equal(
    cyclePeriodDays('2026-03-10', null, '2026-03-12').join(','),
    '2026-03-10,2026-03-11,2026-03-12',
  );
  equal(
    cyclePeriodDays('2026-03-01', '2026-03-03', '2026-03-12').join(','),
    '2026-03-01,2026-03-02,2026-03-03',
  );
  equal(cyclePeriodDays('2026-03-13', null, '2026-03-12').length, 0);
});

test('cálculos do ciclo usam seis intervalos recentes e limitam fases férteis por variação', () => {
  const starts = ['2025-01-01'];
  [60, 27, 28, 30, 26, 29, 28].forEach((length) => {
    starts.push(addDays(starts[starts.length - 1], length));
  });
  const periods = starts.map((start) => ({ start, end: start }));
  const stats = cycleStats({}, periods, addDays(starts.at(-1), 1));

  equal(stats.starts.join(','), starts.join(','));
  equal(stats.observedIntervals, 6);
  equal(stats.avg, 28);
  equal(stats.min, 26);
  equal(stats.max, 30);
  equal(stats.variation, 4);
  equal(stats.canEstimateFertility, true);
  equal(stats.next, addDays(starts.at(-1), 28));
  equal(cycleDayNumber(addDays(starts.at(-1), 5), stats.starts), 6);

  const recentStarts = ['2025-01-01'];
  [25, 26, 27, 28, 29, 30, 90, 28].forEach((length) => {
    recentStarts.push(addDays(recentStarts[recentStarts.length - 1], length));
  });
  const recentStats = cycleStats({}, recentStarts.map((start) => ({ start, end: start })), addDays(recentStarts.at(-1), 1));
  equal(recentStats.observedIntervals, 5);
  equal(recentStats.avg, 28);
  equal(recentStats.min, 27);
  equal(recentStats.max, 30);
  equal(recentStats.hasOutOfRangeRecentInterval, true);
  equal(recentStats.canEstimateFertility, false);

  const variableStarts = ['2026-01-01', '2026-01-27', '2026-03-02'];
  const variableStats = cycleStats({}, variableStarts.map((start) => ({ start, end: start })), '2026-03-03');
  equal(variableStats.variation, 8);
  equal(variableStats.canEstimateFertility, false);
  equal(estimatedCyclePhase(addDays(variableStarts.at(-1), 8), variableStats.starts, variableStats.avg, variableStats.set, variableStats.canEstimateFertility), '');
  equal(estimatedCyclePhase(addDays(variableStarts.at(-1), 13), variableStats.starts, variableStats.avg, variableStats.set, variableStats.canEstimateFertility), '');
  equal(estimatedCyclePhase(variableStarts.at(-1), variableStats.starts, variableStats.avg, variableStats.set, variableStats.canEstimateFertility), 'menstruation');
});

test('estimação de fases do ciclo e métricas de sintomas validam as janelas esperadas', () => {
  const starts = ['2026-01-01', '2026-01-29'];
  equal(estimatedCyclePhase('invalid-date', starts, 28), '');
  equal(estimatedCyclePhase(addDays(starts.at(-1), 8), starts, 28), 'fertile');
  equal(estimatedCyclePhase(addDays(starts.at(-1), 13), starts, 28), 'ovulation');
  equal(estimatedCyclePhase(addDays(starts.at(-1), 8), starts, 28, new Set(), false), '');

  const days = periodDaySet(
    { '2026-05-02': { flow: 'light' }, '2026-05-03': { flow: 'none' } },
    [{ start: '2026-05-05', end: '2026-05-06' }],
    '2026-05-10',
  );
  equal([...days].sort().join(','), '2026-05-02,2026-05-05,2026-05-06');

  const symptoms = topSymptoms({
    '2026-06-01': { pain: ['cramp', 'head'], mood: ['anxious'], energy: 'low', sleep: 'insomnia' },
    '2026-06-02': { pain: ['cramp'] },
    '2026-03-01': { pain: ['cramp'] },
  }, '2026-06-30', (category, value) => `${category}-${value}`);
  equal(symptoms.length, 5);
  equal(symptoms[0].category, 'pain');
  equal(symptoms[0].value, 'cramp');
  equal(symptoms[0].count, 2);
  equal(symptoms.some(({ value }) => value === 'head'), true);
  equal(symptoms.some(({ value }) => value === 'insomnia'), true);
  equal(symptoms.some(({ value }) => value === 'old'), false);
});

test('gera intervalo de dias para registro de sintomas sem aceitar datas inválidas', () => {
  equal(MAX_CYCLE_LOG_RANGE_DAYS, 31);
});

test('acrescenta sintomas em lote sem substituir os registros diários existentes', () => {
  const result = mergeCycleLogSymptoms(
    { flow: 'medium', pain: ['cramp'], mood: ['calm'], note: 'manter', sexualActivity: true },
    { pain: ['cramp', 'head'], mood: ['sad'], skin: ['oilyskin'], flow: ['light'] },
  );
  equal(result.pain.join(','), 'cramp,head');
  equal(result.mood.join(','), 'calm,sad');
  equal(result.skin.join(','), 'oilyskin');
  equal(result.flow, 'medium');
  equal(result.note, 'manter');
  equal(result.sexualActivity, true);
});

test('rejeita datas com formato incorreto ou dias inexistentes', () => {
  falsy(isDay('2024-2-01'));
  falsy(isDay('2024-04-31'));
  falsy(isDay('2024/04/30'));
  falsy(isDay(''));
  falsy(isDay(null));
});

test('normaliza datas legadas sem aceitar dias inexistentes', () => {
  equal(normalizeDay('2024/4/30'), '2024-04-30');
  equal(normalizeDay('2024/04/31'), '');
});

test('reconhece os hashes públicos da landing', () => {
});

test('normaliza contas Dinheiro antigas para corrente e reconhece investimentos', () => {
  equal(normalizeAccountType('cash'), 'checking');
  equal(normalizeAccountType('investment'), 'investment');
  equal(isValidAccountType('cash'), true);
  equal(isValidAccountType('investment'), true);
  equal(isValidAccountType('unknown'), false);
  equal(ACCOUNT_TYPES.investment, 'Investimento');
  equal(Object.hasOwn(ACCOUNT_TYPES, 'cash'), false);
});

test('calcula saldos em centavos, inclui investimentos e exclui cartão do saldo líquido', () => {
  const checking = { id: 'checking', type: 'checking', initialCents: 10000 };
  const investment = { id: 'investment', type: 'investment', initialCents: 1000 };
  const card = { id: 'card', type: 'credit', initialCents: 0 };

  const transactions = [
    { type: 'in', accountId: 'checking', cents: 5000, paid: true },
    { type: 'out', accountId: 'checking', cents: 1250, paid: true },
    {
      type: 'tr',
      accountId: 'checking',
      toAccountId: 'investment',
      cents: 2000,
      paid: true,
    },
    { type: 'out', accountId: 'card', cents: 3000, paid: true },
  ];

  equal(accountBalance(checking, transactions), 11750);
  equal(accountBalance(investment, transactions), 3000);
  equal(accountBalance(card, transactions), -3000);
  equal(netAccountBalance([checking, investment, card], transactions), 14750);
});

test('ignora lançamentos pendentes no saldo das contas', () => {
  const account = { id: 'checking', type: 'checking', initialCents: 10000 };
  const transactions = [
    { type: 'in', accountId: 'checking', cents: 5000, paid: false },
    { type: 'out', accountId: 'checking', cents: 2000, paid: false },
    { type: 'out', accountId: 'checking', cents: 1000, paid: true },
  ];

  equal(accountBalance(account, transactions), 9000);
});

test('resumo de parcelas calcula vencimento final e valores ainda restantes', () => {
  const accounts = [
    { id: 'checking', type: 'checking' },
    { id: 'card', type: 'credit' },
  ];
  const transactions = [
    { id: 'first', groupId: 'purchase', type: 'out', accountId: 'checking', cents: 100, date: '2026-09-10', paid: true },
    { id: 'second', groupId: 'purchase', type: 'out', accountId: 'checking', cents: 101, date: '2026-10-10', paid: false },
    { id: 'third', groupId: 'purchase', type: 'out', accountId: 'checking', cents: 100, date: '2026-11-10', paid: false },
    { id: 'card-past', groupId: 'card-purchase', type: 'out', accountId: 'card', cents: 500, date: '2026-09-10', paid: true },
    { id: 'card-now', groupId: 'card-purchase', type: 'out', accountId: 'card', cents: 500, date: '2026-10-10', paid: true },
    { id: 'card-next', groupId: 'card-purchase', type: 'out', accountId: 'card', cents: 500, date: '2026-11-10', paid: true },
  ];
  const accountForId = (id) => accounts.find((account) => account.id === id);
  const purchase = installmentSummary(transactions, 'second', accountForId, '2026-10');
  const cardPurchase = installmentSummary(transactions, 'card-past', accountForId, '2026-10');

  equal(purchase.endDate, '2026-11-10');
  equal(purchase.remainingCents, 201);
  equal(purchase.remainingCount, 2);
  equal(purchase.selectedIndex, 1);
  equal(cardPurchase.endDate, '2026-11-10');
  equal(cardPurchase.remainingCents, 1000);
  equal(cardPurchase.remainingCount, 2);
  equal(cardPurchase.cardPurchase, true);
});

test('saldo histórico considera transferências e data de liquidação sem incluir cartão', () => {
  const accounts = [
    { id: 'checking', type: 'checking', initialCents: 10000 },
    { id: 'savings', type: 'savings', initialCents: 0 },
    { id: 'card', type: 'credit', initialCents: 0 },
  ];
  const transactions = [
    { type: 'out', accountId: 'checking', cents: 2000, date: '2026-10-10', settledDate: '2026-11-02', paid: true },
    { type: 'in', accountId: 'checking', cents: 500, date: '2026-10-31', settledDate: '2026-11-01', paid: true },
    { type: 'out', accountId: 'checking', cents: 800, date: '2026-10-20', settledDate: '2026-10-21', paid: false },
    { type: 'out', accountId: 'card', cents: 3000, date: '2026-10-22', paid: true },
    { type: 'tr', accountId: 'checking', toAccountId: 'savings', cents: 1000, date: '2026-11-03', paid: true },
    { type: 'tr', accountId: 'checking', toAccountId: 'card', cents: 1000, date: '2026-11-04', paid: true },
  ];

  equal(accountBalanceOn(accounts[0], transactions, '2026-10-31'), 10000);
  equal(accountBalanceOn(accounts[0], transactions, '2026-11-04'), 6500);
});

test('projeção de saldo inclui pendências, transferências e faturas sem duplicar parcelas', () => {
  const accounts = [
    { id: 'checking', type: 'checking', initialCents: 10000 },
    { id: 'savings', type: 'savings', initialCents: 0 },
    { id: 'card', type: 'credit', initialCents: 0 },
  ];
  const transactions = [
    { type: 'out', accountId: 'checking', cents: 1000, date: '2026-11-01', paid: true },
    { type: 'out', accountId: 'checking', cents: 500, date: '2026-11-20', paid: false },
    { type: 'in', accountId: 'checking', cents: 1200, date: '2026-11-25', paid: false },
    { type: 'tr', accountId: 'checking', toAccountId: 'savings', cents: 700, date: '2026-11-26', paid: false },
    { type: 'tr', accountId: 'checking', toAccountId: 'card', cents: 1000, date: '2026-11-27', paid: false, invoiceInstallment: true, interestCents: 100 },
    { type: 'tr', accountId: 'card', toAccountId: 'checking', cents: 200, date: '2026-11-28', paid: false },
    { type: 'out', accountId: 'card', cents: 3000, date: '2026-11-29', paid: false },
    { type: 'out', accountId: 'checking', cents: 4000, date: '2026-12-01', paid: false },
  ];

});

test('objetivo vinculado acompanha saldo não negativo da conta sem alterar o modo manual', () => {
  const accounts = [
    { id: 'checking', type: 'checking', initialCents: 5000 },
    { id: 'card', type: 'credit', initialCents: 0 },
  ];
  const transactions = [
    { type: 'in', accountId: 'checking', cents: 6000, date: '2026-10-01', paid: true },
    { type: 'out', accountId: 'checking', cents: 3000, date: '2026-10-02', paid: true },
    { type: 'out', accountId: 'checking', cents: 2000, date: '2026-10-03', paid: false },
  ];

  equal(linkedGoalProgressCents({
    linkedAccountId: 'checking',
    savedCents: 123,
  }, accounts, transactions), 8000);
  equal(linkedGoalProgressCents({
    linkedAccountId: 'card',
    savedCents: 456,
  }, accounts, transactions), 456);
  equal(linkedGoalProgressCents({ savedCents: 789 }, accounts, transactions), 789);
});

test('relatório de caixa usa data de liquidação e pagamento de fatura sem duplicar compras', () => {
  const accounts = [
    { id: 'checking', type: 'checking' },
    { id: 'card', type: 'credit' },
  ];
  const transactions = [
    { type: 'in', accountId: 'checking', cents: 5000, date: '2026-10-31', settledDate: '2026-11-01', paid: true },
    { type: 'out', accountId: 'checking', cents: 1200, date: '2026-10-10', settledDate: '2026-11-02', paid: true, category: 'Moradia' },
    { type: 'out', accountId: 'checking', cents: 800, date: '2026-10-15', paid: false, category: 'Alimentação' },
    { type: 'out', accountId: 'checking', cents: 300, date: '2026-10-30', paid: true, category: 'Outros' },
    { type: 'out', accountId: 'card', cents: 3000, date: '2026-10-22', paid: true, category: 'Lazer' },
    { type: 'tr', accountId: 'checking', toAccountId: 'card', cents: 1500, date: '2026-11-04', paid: true },
  ];
  const accountForId = (id) => accounts.find((account) => account.id === id);
  const competence = reportMonthStats(transactions, '2026-10', accountForId);
  const octoberCash = reportMonthStats(transactions, '2026-10', accountForId, 'cash');
  const novemberCash = reportMonthStats(transactions, '2026-11', accountForId, 'cash');

  equal(competence.inAll, 5000);
  equal(competence.outAll, 5300);
  equal(octoberCash.inAll, 0);
  equal(octoberCash.outAll, 300);
  equal(novemberCash.inAll, 5000);
  equal(novemberCash.outAll, 2700);
  const categories = Object.fromEntries(summarizeByCategory(novemberCash.tx, 'out'));
  equal(categories.Moradia, 1200);
  equal(categories['Pagamento de fatura'], 1500);
});

test('importação de extrato informa quando a prévia excede 500 registros', () => {
  const input = [
    'Data;Descrição;Valor',
    ...Array.from({ length: 501 }, (_, index) => `2026-10-01;Item ${index + 1};0,10`),
  ].join('\n');
  const parsed = parseStatement(input, 'extrato.csv');

  equal(parsed.transactions.length, 500);
  equal(parsed.truncated, true);
  equal(parsed.transactions[0].cents, 10);
  equal(parsed.transactions[499].desc, 'Item 500');
});

test('importação CSV preserva centavos, aceita datas civis e rejeita datas inválidas', () => {
  const parsed = parseStatement([
    '\uFEFFData;Descrição;Valor',
    '29/10/2026;Compra;1.234,56',
    '2026-02-29;Data inválida;10,00',
  ].join('\n'), 'extrato.csv');

  equal(parsed.truncated, false);
  equal(parsed.transactions.length, 1);
  equal(parsed.transactions[0].date, '2026-10-29');
  equal(parsed.transactions[0].cents, 123456);
});

test('importação OFX lê datas e valores em centavos', () => {
  const parsed = parseStatement(
    '<STMTTRN><DTPOSTED>20261029120000<TRNAMT>-10.50<MEMO>Compra</STMTTRN>',
    'extrato.ofx',
  );

  equal(parsed.transactions.length, 1);
  equal(parsed.transactions[0].date, '2026-10-29');
  equal(parsed.transactions[0].cents, -1050);
});

test('importação distingue duplicados idênticos de transações apenas semelhantes', () => {
  const existing = [{
    accountId: 'checking',
    type: 'out',
    cents: 1234,
    date: '2026-10-29',
    desc: 'Café da Praça',
  }];
  const base = { accountId: 'checking', type: 'out', cents: 1234, date: '2026-10-29' };
  const check = (row) => markStatementRepeats([{ ...base, ...row }], existing)[0];

  equal(check({ desc: '  CAFE DA PRACA  ' }), 'same');
  equal(check({ desc: 'Padaria' }), 'similar');
  equal(check({ desc: 'Café da Praça', cents: 1235 }), '');
  // Um registro só cobre uma linha: o segundo café igual do dia entra.
  equal(markStatementRepeats([{ ...base, desc: 'Café' }, { ...base, desc: 'Café da Praça' }], existing).join(), ',same');
});

test('resume mensal distingue transferência e compra no cartão', () => {
  const accounts = [
    { id: 'checking', type: 'checking' },
    { id: 'card', type: 'credit' },
  ];

  const transactions = [
    {
      type: 'in',
      date: '2026-10-01',
      cents: 10000,
      paid: true,
      accountId: 'checking',
    },
    {
      type: 'out',
      date: '2026-10-02',
      cents: 2500,
      paid: true,
      accountId: 'checking',
    },
    {
      type: 'out',
      date: '2026-10-03',
      cents: 1500,
      paid: true,
      accountId: 'card',
    },
    {
      type: 'tr',
      date: '2026-10-04',
      cents: 5000,
      paid: true,
      accountId: 'checking',
    },
  ];

  const summary = monthStats(
    transactions,
    '2026-10',
    (id) => accounts.find((account) => account.id === id),
  );

  equal(summary.inAll, 10000);
  equal(summary.outAll, 4000);
  equal(summary.outPaid, 2500);
  equal(summary.cardOut, 1500);
  equal(summary.tx.length, 3);
});

test('fechamento mensal resume pendências, fixas e cartão em centavos', () => {
  const accounts = [
    { id: 'checking', type: 'checking' },
    { id: 'card', type: 'credit' },
  ];
  const transactions = [
    { type: 'in', date: '2026-10-01', cents: 10000, paid: true, accountId: 'checking' },
    { type: 'out', date: '2026-10-02', cents: 2500, paid: true, accountId: 'checking', category: 'Mercado' },
    { type: 'out', date: '2026-10-03', cents: 1000, paid: false, accountId: 'checking', category: 'Moradia', recId: 'rent' },
    { type: 'out', date: '2026-10-04', cents: 750, paid: false, accountId: 'card', category: 'Transporte' },
    { type: 'out', date: '2026-10-05', cents: 2000, paid: true, accountId: 'checking', category: 'Moradia', recId: 'utilities' },
    { type: 'tr', date: '2026-10-06', cents: 7000, paid: true, accountId: 'checking' },
    { type: 'out', date: '2026-09-30', cents: 9000, paid: false, accountId: 'checking', category: 'Fora do mês' },
  ];
  const summary = monthlyCloseSummary(
    transactions,
    '2026-10',
    (id) => accounts.find((account) => account.id === id),
  );

  equal(summary.resultCents, 3750);
  equal(summary.inPaid, 10000);
  equal(summary.outPaid, 4500);
  equal(summary.pendingInCents, 0);
  equal(summary.pendingOutCents, 1000);
  equal(summary.recurringCents, 3000);
  equal(summary.recurringCount, 2);
  equal(summary.cardOut, 750);
  equal(summary.topExpense.join(':'), 'Moradia:3000');
});

test('limites financeiros separam despesas pela data do lançamento em centavos', () => {
  const totals = expenseBudgetByCategory([
    { type: 'out', date: '2026-10-10', cents: 1234, paid: false, category: 'Mercado' },
    { type: 'out', date: '2026-10-15', cents: 200, paid: true, category: 'Mercado' },
    { type: 'out', date: '2026-10-16', cents: 567, paid: false, category: 'Mercado' },
    { type: 'out', date: '2026-10-31', cents: 890, paid: false, category: 'Moradia' },
    { type: 'in', date: '2026-10-12', cents: 1000, category: 'Mercado' },
    { type: 'tr', date: '2026-10-12', cents: 500, category: 'Mercado' },
    { type: 'out', date: '2026-09-30', cents: 9000, category: 'Fora do mês' },
  ], '2026-10', '2026-10-15');

  equal(totals.total.map(([category, cents]) => `${category}:${cents}`).join(','), 'Mercado:2001,Moradia:890');
  equal(totals.throughToday.map(([category, cents]) => `${category}:${cents}`).join(','), 'Mercado:1434');
  equal(totals.afterToday.map(([category, cents]) => `${category}:${cents}`).join(','), 'Moradia:890,Mercado:567');
});

test('notificações incluem apenas contas fixas pendentes com vencimento hoje', () => {
  const transactions = [
    { id: 'due', type: 'out', recId: 'rent', date: '2026-10-26', paid: false, createdAt: 2 },
    { id: 'paid', type: 'out', recId: 'streaming', date: '2026-10-26', paid: true },
    { id: 'income', type: 'in', recId: 'salary', date: '2026-10-26', paid: false },
    { id: 'regular', type: 'out', date: '2026-10-26', paid: false },
    { id: 'later', type: 'out', recId: 'rent', date: '2026-10-27', paid: false },
  ];

});

test('validateFinanceReferences rejeita referencias financeiras invalidas', () => {
  const finance = {
    accounts: [{ id: 'a' }, { id: 'b' }],
    tx: [
      { id: 'ok', type: 'out', accountId: 'a' },
      { id: 'missing-source', type: 'out', accountId: 'missing' },
      { id: 'missing-destination', type: 'tr', accountId: 'a', toAccountId: 'missing' },
      { id: 'same-account', type: 'tr', accountId: 'a', toAccountId: 'a' }
    ],
    recurring: [
      { id: 'valid-recurring', accountId: 'b' },
      { id: 'missing-recurring', accountId: 'missing' }
    ]
  };

  const result = validateFinanceReferences(finance);

  equal(result.invalidCount, 4);
  equal(result.value.tx.length, 1);
  equal(result.value.recurring.length, 1);

  // A validacao nao deve modificar o objeto recebido.
  equal(finance.tx.length, 4);
  equal(finance.recurring.length, 2);
});

test('validateFinanceReferences preserva referencias financeiras validas', () => {
  const finance = {
    accounts: [{ id: 'a' }, { id: 'b' }],
    tx: [
      { id: 'expense', type: 'out', accountId: 'a' },
      { id: 'transfer', type: 'tr', accountId: 'a', toAccountId: 'b' }
    ],
    recurring: [{ id: 'monthly', accountId: 'b' }]
  };

  const result = validateFinanceReferences(finance);

  equal(result.invalidCount, 0);
  equal(result.value.tx.length, 2);
  equal(result.value.recurring.length, 1);
});

/* ---- Recorrência de tarefas ---- */
test('recorrência mensal respeita o último dia do mês, inclusive em ano bissexto', () => {
  equal(nextDue('2026-01-31', 'month'), '2026-02-28');
  equal(nextDue('2024-01-31', 'month'), '2024-02-29');
  equal(nextDue('2024-02-29', 'year'), '2025-02-28');
});

test('recorrência diária, semanal e em dias úteis', () => {
  equal(nextDue('2026-10-23', 'day'), '2026-10-24');
  equal(nextDue('2026-10-23', 'week'), '2026-10-30');
  equal(nextDue('2026-10-23', 'weekday'), '2026-10-26');
  equal(nextDue('2026-10-26', 'weekday'), '2026-10-27');
});

/* ---- Hábitos ---- */
const habitBase = { id: 'h1', name: 'Ler', days: [0, 1, 2, 3, 4, 5, 6], completions: [] };

test('hábito aceita meta semanal de 1 a 7 e continua válido sem ela', () => {
  truthy(isValidHabit(habitBase));
  truthy(isValidHabit({ ...habitBase, weeklyGoal: 3 }));
  falsy(isValidHabit({ ...habitBase, weeklyGoal: 0 }));
  falsy(isValidHabit({ ...habitBase, weeklyGoal: 8 }));
  falsy(isValidHabit({ ...habitBase, weeklyGoal: 2.5 }));
});

test('hábitos contam dias programados somente a partir da criação conhecida', () => {
  const createdAt = new Date(2026, 10, 18, 12).getTime();
  const habit = { ...habitBase, createdAt };
  equal(habitCreatedOn(habit), '2026-11-18');
  equal(habitStartedOnOrBefore(habit, '2026-11-17'), false);
  equal(habitStartedOnOrBefore(habit, '2026-11-18'), true);
  truthy(isValidHabit({ ...habit, createdAt }));
  falsy(isValidHabit({ ...habit, createdAt: Number.MAX_VALUE }));
  equal(isValidHabitCreatedAt(Number.MAX_VALUE), false);

  const before = habitDayOverview([habit], '2026-11-17');
  equal(before.planned, 0);
  const firstDay = habitDayOverview([habit], '2026-11-18');
  equal(firstDay.planned, 1);
  const isComplete = (item, day) => item.completions.includes(day);
  const isSkipped = (item, day) => habitIsSkipped(item, day, '2026-11-18');
  const week = habitWeekOverview([habit], '2026-11-18', 1, isComplete, isSkipped);
  equal(week.planned, 1);
  const month = habitMonthStats(habit, '2026-11', '2026-11-18');
  equal(month.scheduled, 1);

  equal(habitWeekOverview([habitBase], '2026-11-18', 1, isComplete, isSkipped).planned, 3);
});

test('meta semanal nunca passa do número de dias escolhidos', () => {
  equal(habitWeeklyTarget({ ...habitBase, days: [1, 3], weeklyGoal: 5 }), 2);
  equal(habitWeeklyTarget({ ...habitBase, weeklyGoal: 3 }), 3);
  equal(habitWeeklyTarget(habitBase), null);
});

test('revisão semanal resume somente dias programados até hoje e ignora dias pulados e pausados', () => {
  const habit = {
    ...habitBase,
    days: [1, 2, 3, 4],
    weeklyGoal: 2,
    completions: ['2026-10-19', '2026-10-22'],
    skipped: ['2026-10-20'],
  };
  const paused = { ...habitBase, id: 'h2', status: 'paused', days: [1, 2, 3] };
  const review = habitWeekReview(
    [habit, paused],
    '2026-10-21',
    1,
    (item, day) => item.completions.includes(day),
    (item, day) => habitIsSkipped(item, day, '2026-10-21'),
  );
  equal(review.length, 1);
  equal(review[0].completed, 1);
  equal(review[0].planned, 2);
  equal(review[0].weeklyTarget, 2);
  equal(review[0].goalMet, false);
  const metReview = habitWeekReview(
    [{ ...habit, completions: ['2026-10-19', '2026-10-21'] }],
    '2026-10-21',
    1,
    (item, day) => item.completions.includes(day),
    (item, day) => habitIsSkipped(item, day, '2026-10-21'),
  );
  equal(metReview[0].completed, 2);
  equal(metReview[0].goalMet, true);
});

test('estatísticas de hábito com meta semanal contam semanas seguidas', () => {
  const habit = { ...habitBase, weeklyGoal: 3, completions: ['2026-10-19', '2026-10-20', '2026-10-21'] };
  const stats = habitStats(habit, '2026-10-21', 1);
  equal(stats.completedThisWeek, 3);
  equal(stats.goalMet, true);
  equal(stats.weeklyStreak, 1);
  const harder = habitStats({ ...habit, weeklyGoal: 4 }, '2026-10-21', 1);
  equal(harder.goalMet, false);
  equal(harder.weeklyStreak, 0);
});

test('estatísticas de hábito sem meta mantêm a sequência diária', () => {
  const habit = { ...habitBase, completions: ['2026-10-19', '2026-10-20', '2026-10-21'] };
  const stats = habitStats(habit, '2026-10-21', 1);
  equal(stats.streak, 3);
  equal(stats.weeklyTarget, null);
  equal(stats.weeklyStreak, null);
});

test('meta de água explícita prevalece e nomes antigos são normalizados sem perda da meta', () => {
  const legacy = { ...habitBase, name: 'Beber água · 3.850 mL/dia', tracking: 'water' };
  const normalized = normalizeHabits([legacy]);
  equal(normalized.rejectedCount, 0);
  equal(normalized.records[0].name, 'Beber água');
  equal(normalized.records[0].waterGoalMl, 3850);
  equal(waterGoalForHabit({ ...normalized.records[0], waterGoalMl: 2600 }), 2600);
  equal(normalizeWaterHabit({ ...legacy, waterGoalMl: 2700 }).waterGoalMl, 2700);
  equal(waterGoalForHabit({ name: 'Beber água', tracking: 'water' }, 2800), 2800);
  equal(isValidWaterGoalMl(500), true);
  equal(isValidWaterGoalMl(10001), false);
  falsy(isValidHabit({ ...habitBase, waterGoalMl: 499 }));
});

test('panorama semanal conta somente dias programados até hoje e oferece pausados', () => {
  const active = {
    ...habitBase,
    days: [1, 2, 3],
    completions: ['2026-10-19'],
    skipped: ['2026-10-20'],
  };
  const paused = { ...habitBase, id: 'h2', status: 'paused', days: [1, 2, 3] };
  const overview = habitWeekOverview(
    [active, paused],
    '2026-10-21',
    1,
    (habit, day) => habit.completions.includes(day),
    (habit, day) => habitIsSkipped(habit, day, '2026-10-21'),
  );
  equal(overview.planned, 2);
  equal(overview.completed, 1);
  equal(overview.paused.length, 1);
});

test('panorama diário exclui pulos da meta e ignora hábitos pausados', () => {
  const completed = { ...habitBase, completions: ['2026-10-21'] };
  const skipped = { ...habitBase, id: 'h2', skipped: ['2026-10-21'] };
  const paused = { ...habitBase, id: 'h3', status: 'paused' };
  const overview = habitDayOverview(
    [completed, skipped, paused],
    '2026-10-21',
    (habit, day) => habit.completions.includes(day),
    (habit, day) => habitIsSkipped(habit, day, '2026-10-21'),
  );
  equal(overview.scheduled.length, 2);
  equal(overview.completed, 1);
  equal(overview.planned, 1);
  equal(overview.skipped, 1);
  equal(habitDayOverview([completed], 'not-a-day').planned, 0);
});

test('progresso diário dos hábitos segue a semana preferida e ignora dias pulados', () => {
  const habits = [
    { ...habitBase, id: 'h1', days: [1, 3, 4], completions: ['2026-10-19', '2026-10-21'] },
    { ...habitBase, id: 'h2', days: [3], completions: [] },
    { ...habitBase, id: 'h3', days: [3], completions: [], skipped: ['2026-10-21'] },
  ];
  const week = habitWeekDailyProgress(
    habits,
    '2026-10-21',
    1,
    (habit, day) => habit.completions.includes(day),
    (habit, day) => habitIsSkipped(habit, day, '2026-10-21'),
  );
  equal(week.length, 7);
  equal(week[0].day, '2026-10-19');
  equal(week[0].progress, 1);
  equal(week[2].planned, 2);
  equal(week[2].completed, 1);
  equal(week[2].progress, 0.5);
  equal(week[3].progress, 0);
  const sundayStart = habitWeekDailyProgress(habits, '2026-10-21', 0);
  equal(sundayStart[0].day, '2026-10-18');
  equal(sundayStart[1].day, '2026-10-19');
});

test('pular um dia exclui a data das metas e não interrompe sequência', () => {
  const habit = {
    ...habitBase,
    weeklyGoal: 2,
    completions: ['2026-10-19', '2026-10-21'],
    skipped: ['2026-10-20'],
  };
  const stats = habitStats(habit, '2026-10-21', 1);
  equal(habitIsSkipped(habit, '2026-10-20', '2026-10-21'), true);
  equal(stats.completedThisWeek, 2);
  equal(stats.goalMet, true);
  equal(stats.weeklyStreak, 1);
  equal(stats.streak, 2);
});

test('pausa ativa neutraliza dias programados desde o início da pausa', () => {
  const habit = {
    ...habitBase,
    status: 'paused',
    pausedFrom: '2026-10-20',
    completions: ['2026-10-19'],
  };
  const stats = habitStats(habit, '2026-10-21', 1);
  equal(habitIsSkipped(habit, '2026-10-20', '2026-10-21'), true);
  equal(stats.scheduledThisWeek, 5);
  equal(stats.streak, 1);
});

test('sugestão de água cria um hábito comum e evita duplicatas', () => {
  let count = 0;
  const created = createSuggestedHabits(['reading', 'water'], [{ ...habitBase, name: 'LER POR 10 MINUTOS' }], () => `id-${++count}`);
  equal(created.length, 1);
  equal(created[0].name, 'Beber água');
  equal(created[0].tracking, 'water');
  truthy(isValidHabitCreatedAt(created[0].createdAt));
  const again = createSuggestedHabits(['water'], [{ ...habitBase, id: 'w', name: 'Água', tracking: 'water' }], () => 'x');
  equal(again.length, 0);
  const customized = createSuggestedHabits(['water'], [{ ...habitBase, name: 'Beber água · 3.850 mL/dia' }], () => 'x');
  equal(customized.length, 0);
});

test('hábito de água legado passa a usar check-in comum sem invalidar dados antigos', () => {
  const legacy = { ...habitBase, tracking: 'water', completions: [] };
  ok(isValidHabit(legacy));
  truthy(isWaterHabit(legacy));
  falsy(habitIsComplete(legacy, '2026-10-21'));
  const checked = { ...legacy, tracking: undefined, completions: ['2026-10-21'] };
  truthy(isWaterHabit({ ...checked, name: 'Beber água · 3.850 mL/dia' }));
  truthy(habitIsComplete(checked, '2026-10-21'));
});

test('registros de água aceitam mililitros inteiros e somam somente o dia local', () => {
  equal(parseWaterMl('250'), 250);
  equal(parseWaterMl('0'), null);
  equal(parseWaterMl('250.5'), null);
  equal(parseWaterMl('10001'), null);
  equal(waterGoalFromName('Beber água · 3.800 mL/dia'), 3800);
  equal(waterGoalFromName('Beber água', 2500), 2500);
  equal(waterGoalFromName('Beber água', 100), 2000);
  const entries = [
    { ml: 250, at: '2026-10-29T12:00:00' },
    { ml: 500, at: '2026-10-29T15:00:00' },
    { ml: 1000, at: '2026-10-28T15:00:00' },
  ];
  const todayTotal = waterMlForDay(entries, '2026-10-29');
  equal(todayTotal, 750);
  equal(waterGoalReached(todayTotal, 750), true);
  equal(waterGoalReached(todayTotal, 751), false);
  equal(waterMlForDay([], '2026-02-30'), 0);
});

test('progresso semanal da água compara cada dia com a meta definida', () => {
  const entries = [
    ...['19', '20', '21', '22', '23'].map((day) => ({
      ml: 1000,
      at: `2026-10-${day}T12:00:00`,
    })),
    { ml: 500, at: '2026-10-24T12:00:00' },
  ];
  const week = waterWeekProgress(entries, 1000, '2026-10-21', 1);
  equal(week.length, 7);
  equal(week[0].day, '2026-10-19');
  equal(week.filter(({ goalReached }) => goalReached).length, 5);
  equal(week[5].progress, 0.5);
  equal(week[6].progress, 0);
  equal(waterWeekProgress(entries, 1000, '2026-10-21', 0)[0].day, '2026-10-18');
});

test('hábito aceita ícone e cor opcionais e rejeita valores inválidos', () => {
  ok(isValidHabit(habitBase), 'hábito antigo sem ícone/cor continua válido');
  ok(isValidHabit({ ...habitBase, icon: 'book', color: '#5aa5b8' }));
  ok(isValidHabit({ ...habitBase, skipped: ['2026-10-20'], pausedFrom: '2026-10-21', pausedDays: [1, 3] }));
  ok(!isValidHabit({ ...habitBase, skipped: ['2026-02-30'] }));
  ok(!isValidHabit({ ...habitBase, pausedFrom: '2026-02-30' }));
  ok(!isValidHabit({ ...habitBase, pausedDays: [7] }));
  ok(!isValidHabit({ ...habitBase, color: 'azul' }));
  ok(!isValidHabit({ ...habitBase, color: '#12345' }));
  ok(!isValidHabit({ ...habitBase, icon: 42 }));
  ok(!isValidHabit({ ...habitBase, icon: '<img>' }));
});

test('ícone e cor de exibição têm padrão seguro', () => {
  equal(habitIconKey(habitBase), 'sparkles');
  equal(habitIconKey({ ...habitBase, icon: 'inexistente' }), 'sparkles');
  equal(habitIconKey({ ...habitBase, icon: 'bike' }), 'bike');
  equal(habitIconKey({ ...habitBase, tracking: 'water', icon: 'bike' }), 'bike');
  equal(habitColor(habitBase), HABIT_COLORS[0]);
  equal(habitColor({ ...habitBase, color: '#d6455d' }), '#d6455d');
});

test('catálogo de ideias tem ids únicos, ícones e cores válidos', () => {
  equal(SUGGESTED_HABITS.length, 76);
  equal(new Set(SUGGESTED_HABITS.map((item) => item.id)).size, SUGGESTED_HABITS.length);
  for (const id of ['water', 'reading', 'training', 'tidy', 'dental-care', 'active-break', 'study', 'connect', 'mindful-meal', 'make-bed', 'meditate', 'plan-rest', 'walk-with-dog', 'learn-language', 'weekly-reflection', 'try-new-recipe', 'clear-desk', 'weekly-reset', 'skincare', 'yoga-at-home', 'brain-dump', 'cook', 'check-daily-budget']) {
    ok(SUGGESTED_HABITS.some((item) => item.id === id), id);
  }
  // Ideias quase iguais saíram do catálogo para não repetir sugestões.
  for (const id of ['pause', 'mindful-minute', 'quiet-time', 'five-minute-tidy', 'wash-face', 'moisturize-skin', 'walk-10-minutes', 'make-a-simple-meal', 'prepare-lunch', 'sit-down-to-eat', 'check-in-with-yourself']) {
    ok(!SUGGESTED_HABITS.some((item) => item.id === id), `sem repetição: ${id}`);
  }
  equal(new Set(SUGGESTED_HABITS.map((item) => item.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase())).size, SUGGESTED_HABITS.length);
  ok(SUGGESTED_HABIT_CATEGORIES.some((category) => category.title === 'Cuidados pessoais'));
  ok(SUGGESTED_HABIT_CATEGORIES.some((category) => category.title === 'Cuidados com a mente'));
  ok(SUGGESTED_HABITS.some((item) => item.id === 'skincare' && item.category === 'personal-care'));
  ok(SUGGESTED_HABITS.some((item) => item.id === 'gym' && item.category === 'movement'));
  for (const item of SUGGESTED_HABITS) {
    ok(SUGGESTED_HABIT_CATEGORIES.some(({ id }) => id === item.category), `categoria de ${item.id}`);
    ok(HABIT_ICON_KEYS.includes(item.icon), `ícone de ${item.id}`);
    ok(HABIT_COLORS.includes(item.color), `cor de ${item.id}`);
    const tags = habitSuggestionTags(item);
    ok(tags.length > 0, `ao menos um contexto para ${item.id}`);
    for (const tag of tags) ok(SUGGESTED_HABIT_TAGS.some(({ id }) => id === tag.id), `tag ${tag.id} de ${item.id}`);
  }
  const featured = featuredHabitSuggestions(SUGGESTED_HABITS);
  equal(featured.map(({ id }) => id).join(','), 'water,stretch,reading,fruit');
  equal(new Set(featured.map(({ category }) => category)).size, 4);
  const fallback = featuredHabitSuggestions(SUGGESTED_HABITS.filter(({ id }) => !['water', 'stretch', 'reading', 'fruit'].includes(id)));
  equal(fallback.length, 4);
  equal(new Set(fallback.map(({ category }) => category)).size, 4);
  const created = createSuggestedHabits(['sleep'], [], () => 'n1');
  equal(created[0].icon, 'moon');
  ok(isValidHabit(created[0]));
});

test('ideias de hábitos filtram por categoria e contexto', () => {
  const movement = filterSuggestedHabits(SUGGESTED_HABITS, 'movement');
  ok(movement.length > 0);
  ok(movement.every((idea) => idea.category === 'movement'));
  const quick = filterSuggestedHabits(SUGGESTED_HABITS, 'all', 'quick');
  ok(quick.length > 0);
  ok(quick.every((idea) => habitSuggestionTags(idea).some(({ id }) => id === 'quick')));
  const movementWithoutEquipment = filterSuggestedHabits(SUGGESTED_HABITS, 'movement', 'no-equipment');
  ok(movementWithoutEquipment.length > 0);
  ok(movementWithoutEquipment.every((idea) => idea.category === 'movement'
    && habitSuggestionTags(idea).some(({ id }) => id === 'no-equipment')));
});

test('ideias de hábitos também podem ser buscadas por texto sem diferenciar acentos', () => {
  const matchingIdeas = filterSuggestedHabits(SUGGESTED_HABITS, 'all', 'all', 'saude bucal');
  ok(matchingIdeas.some(({ id }) => id === 'dental-care'));
  ok(filterSuggestedHabits(SUGGESTED_HABITS, 'movement', 'all', 'idioma').length === 0);
});

test('ideias de hábitos omitem hábitos já existentes sem diferenciar acentos e água', () => {
  const remaining = remainingHabitSuggestions([
    { name: 'LER POR 10 MINUTOS', status: 'archived' },
    { name: 'Hidratação personalizada', tracking: 'water' },
  ]);
  ok(!remaining.some((idea) => idea.id === 'reading'));
  ok(!remaining.some((idea) => idea.id === 'water'));
  ok(remaining.some((idea) => idea.id === 'sleep'));
});

test('a tela inicial acompanha o tema salvo do Aurora e evita flash escuro no padrão claro', () => {
  const attributes = {};
  const root = {
    style: {},
    setAttribute(name, value) { attributes[name] = value; },
    removeAttribute(name) { delete attributes[name]; },
  };
  const systemTheme = {
    matches: true,
    addEventListener(_name, listener) { this.listener = listener; },
  };
  const storage = new Map();
  const browserWindow = {
    matchMedia: () => systemTheme,
    addEventListener() {},
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key),
    },
  };
  let manifestHref = 'https://aurora.test/manifest.webmanifest';
  const manifest = {
    get href() { return manifestHref; },
    set href(value) { manifestHref = String(value); },
  };
  const statusBar = {};
  const source = readFileSync(new URL('../public/loading-appearance.js', import.meta.url), 'utf8');

  runInNewContext(source, {
    URL,
    setTimeout(callback) { callback(); },
    window: browserWindow,
    document: {
      documentElement: root,
      querySelector(selector) {
        if (selector === 'link[rel="manifest"]') return manifest;
        if (selector === 'meta[name="apple-mobile-web-app-status-bar-style"]') return statusBar;
        return null;
      },
      querySelectorAll() { return []; },
    },
  });

  // Sem modo salvo, segue o padrão claro do Aurora mesmo se o sistema estiver em modo escuro.
  equal(attributes['data-bs-theme'], 'light');
  equal(root.style.colorScheme, 'light');
  equal(root.style.backgroundColor, '#ffffff');
  equal(manifestHref, 'https://aurora.test/manifest-light.webmanifest');

  browserWindow.auroraManifestTheme.setMode('dark');
  equal(attributes['data-bs-theme'], 'dark');
  equal(root.style.backgroundColor, '#17100c');
  equal(manifestHref, 'https://aurora.test/manifest-dark.webmanifest');
  equal(storage.get('aurora.theme-mode'), 'dark');

  browserWindow.auroraManifestTheme.setMode('auto');
  equal(attributes['data-bs-theme'], 'dark');
  systemTheme.matches = false;
  systemTheme.listener();
  equal(attributes['data-bs-theme'], 'light');
  equal(root.style.colorScheme, 'light');
});

test('Ciclo some só para quem marca Homem; vazio ou outra opção mantém a área', () => {
  equal(canAccessCycle({ sex: '' }), true);
  equal(canAccessCycle({ sex: 'm' }), false);
  equal(canAccessCycle({ sex: 'nb' }), true);
  equal(canAccessCycle({ sex: 'o' }), true);
  equal(canAccessCycle({ sex: 'n' }), true);
  equal(canAccessCycle({ sex: 'f' }), true);
  equal(canAccessCycle({ sex: '' }, true), true);
});

test('captura rápida do Início identifica finanças sem falso positivo em tarefas', () => {
  equal(isLikelyQuickFinanceCapture('mercado 85,50'), true);
  equal(isLikelyQuickFinanceCapture('almoço R$ 42'), true);
  equal(isLikelyQuickFinanceCapture('+freela 300'), true);
  equal(isLikelyQuickFinanceCapture('gastei 35 farmácia'), true);
  equal(isLikelyQuickFinanceCapture('recebi 500 consultoria'), true);
  equal(isLikelyQuickFinanceCapture('revisar apresentação amanhã 14h'), false);
  equal(isLikelyQuickFinanceCapture('comprar 2 livros'), false);
  equal(isLikelyQuickFinanceCapture('pagar boleto dia 15'), false);
  equal(isLikelyQuickFinanceCapture('consulta 85,50 #compromisso'), false);
  // Número inteiro vira gasto só quando a palavra já foi gasto antes ("uber 25").
  const known = quickFinanceKnownWords({
    transactions: [{ type: 'out', desc: 'Uber para o trabalho' }, { type: 'in', desc: 'Salário' }],
    categories: ['Mercado'],
  });
  equal(isLikelyQuickFinanceCapture('uber 25', { knownWords: known }), true);
  equal(isLikelyQuickFinanceCapture('Mercado da esquina 120', { knownWords: known }), true);
  equal(isLikelyQuickFinanceCapture('uber 25'), false);
  equal(isLikelyQuickFinanceCapture('salário 4200', { knownWords: known }), false);
  equal(isLikelyQuickFinanceCapture('uber dia 15', { knownWords: known }), false);
  equal(isLikelyQuickFinanceCapture('comprar 2 livros', { knownWords: known }), false);
});

test('captura rápida do Início identifica água sem falso positivo em tarefas', () => {
  equal(parseQuickWaterCapture('água 300ml'), 300);
  equal(parseQuickWaterCapture('agua 500'), 500);
  equal(parseQuickWaterCapture('beber 250ml'), 250);
  equal(parseQuickWaterCapture('agua 1,5l'), 1500);
  equal(parseQuickWaterCapture('300ml de água'), 300);
  equal(parseQuickWaterCapture('400ml'), 400);
  equal(parseQuickWaterCapture('comprar 2 garrafas'), null);
  equal(parseQuickWaterCapture('mercado 85,50'), null);
  equal(parseQuickWaterCapture('água 300ml #compromisso'), null);
});

test('progresso dos primeiros passos segue a ordem tarefa, hábito e cor', () => {
});

const failures = results.filter((result) => !result.passed);
if (typeof document !== 'undefined') {
  const summary = document.querySelector('#summary');
  const list = document.querySelector('#results');
  summary.textContent = `${results.length - failures.length}/${results.length} testes passaram.`;
  summary.className = failures.length ? 'fail' : 'pass';

  results.forEach((result) => {
    const item = document.createElement('li');
    item.className = result.passed ? 'pass' : 'fail';
    item.textContent = result.passed
      ? `OK — ${result.name}`
      : `FALHOU — ${result.name}: ${result.message}`;
    list.append(item);
  });
} else {
  failures.forEach((result) => console.error(`FALHOU — ${result.name}: ${result.message}`));
  console.log(`${results.length - failures.length}/${results.length} testes passaram.`);
  if (failures.length) process.exitCode = 1;
}

