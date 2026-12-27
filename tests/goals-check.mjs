// O que se quer para o ano. Os números vêm do protótipo e de contas feitas à mão.
import assert from 'node:assert/strict';
import test from 'node:test';
import { goalLinks, linkGoal, linkOf, recordsOf, setGoalShare } from '../src/js/features/planning/goals.js';
import { isYearClosed } from '../src/js/features/day/reviews.js';
import { sampleAccount } from '../src/js/app/sample-account.js';
import {
  addGoal,
  goalsByMonth,
  goalsOf,
  isGoalTrack,
  normalizeAnnualPlans,
  readGoal,
  removeGoal,
  renameGoal,
  setGoalMonth,
  stepGoal,
} from '../src/js/features/planning/goals.js';
import {
  canCloseYear,
  carryChoice,
  carryOptions,
  closeYear,
  yearLimits,
  yearMonths,
  yearRecap,
  yearStory,
} from '../src/js/features/planning/year.js';

const today = '2026-12-22';
const YEAR = '2026';
const plain = (text) => text.replace(/\u00a0/g, ' ');

function open(...goals) {
  const { account } = sampleAccount(today);
  account.settings.prefs.annualPlans = {};
  goals.forEach((text) => addGoal(account, YEAR, text));
  const view = () => goalsOf(account, YEAR, today).map(({ title, note, done }) => [title, plain(note), done]);
  const first = () => goalsOf(account, YEAR, today)[0];
  return { account, view, first };
}
const track = (account, extra) => {
  const goal = { id: 'meta', title: 'Meta', action: '', quarter: '', done: false, ...extra };
  account.settings.prefs.annualPlans = { [YEAR]: { intention: '', goals: [goal] } };
};

test('a meta sai do texto: quanto e do quê', () => {
  const read = (text) => {
    const { title, target, unit } = readGoal(text);
    return [title, target, unit];
  };
  assert.deepEqual(read('ler 12 livros'), ['Ler 12 livros', 12, 'livros']);
  assert.deepEqual(read('  guardar dinheiro   12 meses '), ['Guardar dinheiro 12 meses', 12, 'meses']);
  assert.deepEqual(read('fazer 1 viagem'), ['Fazer 1 viagem', 1, 'viagem']);
  assert.deepEqual(read('correr 100km'), ['Correr 100km', 100, 'km']);
  // Sem quantidade, é cumprir ou não cumprir. Ano, dinheiro, hora e "por semana" não são quantidade do ano.
  for (const text of [
    'terminar o curso',
    'passar no concurso de 2027',
    'viajar em 2027 com a família',
    'guardar R$ 5.000',
    'juntar 5000 reais',
    'acordar às 6h',
    'dormir 8 horas por noite',
    'treinar 3 vezes por semana',
    'ler 10 páginas todo dia',
  ])
    assert.equal(readGoal(text).target, 0, text);
});

test('o mais soma um, e a última cumpre', () => {
  const { account, view, first } = open('Ler 3 livros', 'Terminar o curso');
  assert.deepEqual(view(), [
    ['Ler 3 livros', '0 de 3 livros', false],
    ['Terminar o curso', 'Falta cumprir', false],
  ]);
  const [books, course] = goalsOf(account, YEAR, today);
  stepGoal(account, YEAR, books.id, -1);
  assert.equal(first().note, '0 de 3 livros');
  stepGoal(account, YEAR, books.id, 1);
  assert.deepEqual([first().note, first().share.toFixed(2)], ['1 de 3 livros', '0.33']);
  stepGoal(account, YEAR, books.id, 2);
  stepGoal(account, YEAR, course.id, 1);
  assert.deepEqual(view(), [
    ['Ler 3 livros', 'Cumprido', true],
    ['Terminar o curso', 'Cumprido', true],
  ]);
  stepGoal(account, YEAR, course.id, -1);
  assert.equal(view()[1][1], 'Falta cumprir');
  // Passar da meta também conta, e dá para voltar.
  stepGoal(account, YEAR, books.id, 1);
  assert.deepEqual([first().current, first().share], [4, 1]);
});

test('mudar o número no nome muda a meta, e tirar o número tira a conta', () => {
  const { account, first } = open('Ler 12 livros');
  stepGoal(account, YEAR, first().id, 5);
  renameGoal(account, YEAR, first().id, 'Ler 20 livros');
  assert.equal(first().note, '5 de 20 livros');
  renameGoal(account, YEAR, first().id, '  ');
  assert.equal(first().title, 'Ler 20 livros');
  renameGoal(account, YEAR, first().id, 'Ler mais');
  assert.deepEqual([first().title, first().note], ['Ler mais', 'Falta cumprir']);
});

test('meta do app anterior com o número fora do nome continua com ele', () => {
  const { account, first } = open();
  track(account, { title: 'Ler', track: { kind: 'count', target: 12, current: 9 } });
  assert.deepEqual([first().note, first().share], ['9 de 12', 0.75]);
  renameGoal(account, YEAR, 'meta', 'Ler por prazer');
  assert.equal(first().note, '9 de 12');
});

test('meta sem conta mostra o primeiro passo, quando há um', () => {
  const { account, first } = open();
  track(account, { action: 'Escolher o curso.' });
  assert.deepEqual([first().note, first().share, first().canStep], ['Escolher o curso.', 0, true]);
});

test('meta ligada a um hábito anda sozinha', () => {
  const { account, first } = open();
  const day = (n) => new Date(Date.UTC(2026, 0, n)).toISOString().slice(0, 10);
  const habit = (count) => ({
    id: 'ler',
    name: 'Ler',
    days: [0, 1, 2, 3, 4, 5, 6],
    status: 'active',
    completions: Array.from({ length: count }, (_, index) => day(index + 1)),
  });
  track(account, { track: { kind: 'habit', habitId: 'ler', targetPct: 80 } });
  // Em 11 de janeiro são 10 dias fechados; hoje, em aberto, não conta. 6 de 10 é 75% do que faltava para 80%.
  account.habits = [habit(6)];
  let [goal] = goalsOf(account, YEAR, '2026-01-11');
  assert.deepEqual([goal.note, goal.share, goal.canStep, goal.done], ['6 de 10 dias', 0.75, false, false]);
  account.habits = [habit(9)];
  [goal] = goalsOf(account, YEAR, '2026-01-11');
  assert.deepEqual([goal.share, goal.done], [1, false], 'no ritmo, mas o ano não acabou');
  account.habits = [habit(300)];
  [goal] = goalsOf(account, YEAR, '2027-01-02');
  assert.deepEqual([goal.note, goal.done], ['Cumprido', true]);
  account.habits = [];
  assert.equal(first().note, 'O hábito não existe mais');
});

test('meta ligada a um objetivo mostra o dinheiro que já tem', () => {
  const { account, first } = open();
  track(account, { track: { kind: 'finance-goal', goalId: 'reserva' } });
  account.finance.goals = [{ id: 'reserva', name: 'Reserva', targetCents: 200000, savedCents: 40000 }];
  assert.deepEqual([plain(first().note), first().share, first().canStep], ['R$ 400,00 de R$ 2.000,00', 0.2, false]);
  account.finance.goals[0].savedCents = 200000;
  assert.deepEqual([first().note, first().done], ['Cumprido', true]);
  account.finance.goals = [];
  assert.equal(first().note, 'O objetivo não existe mais');
});

test('apagar tira só aquela, e o ano continua no formato do app anterior', () => {
  const { account, view, first } = open('Ler 12 livros', 'Terminar o curso');
  removeGoal(account, YEAR, first().id);
  assert.deepEqual(view(), [['Terminar o curso', 'Falta cumprir', false]]);
  addGoal(account, '2027', 'Fazer 3 viagens');
  const { annualPlans } = account.settings.prefs;
  assert.deepEqual(normalizeAnnualPlans(annualPlans), annualPlans);
  assert.equal(annualPlans['2027'].intention, '');
});

test('registro estranho não chega à tela', () => {
  const goal = { id: 'a', title: 'Ler', action: '', quarter: 'q1', done: false };
  const plan = (extra) => ({ 2026: { intention: '', goals: [{ ...goal, ...extra }] } });
  const count = (value) => normalizeAnnualPlans(value)[2026]?.goals.length ?? null;
  assert.equal(count(plan()), 1);
  for (const extra of [{ id: '' }, { title: ' ' }, { done: 'sim' }, { quarter: 'q5' }, { track: { kind: 'outro' } }])
    assert.equal(count(plan(extra)), 0, JSON.stringify(extra));
  assert.equal(count(null), null);
  assert.equal(count({ 2026: { intention: 1, goals: [] } }), null);
  assert.ok(isGoalTrack({ kind: 'habit', habitId: 'x', targetPct: 80 }));
  assert.ok(!isGoalTrack({ kind: 'habit', habitId: 'x', targetPct: 75 }));
  assert.ok(!isGoalTrack({ kind: 'count', target: 1.5, current: 0 }));
  assert.ok(!isGoalTrack({ kind: 'finance-goal', goalId: '' }));
});

test('como foi o ano: a média dos dias de cada mês, e mês sem nada fica apagado', () => {
  const { account } = open();
  const months = yearMonths(account, YEAR, today);
  assert.equal(months.length, 12);
  assert.deepEqual(months.slice(0, 10), Array(10).fill(null));
  // Só um hábito, feito em metade dos dias de dezembro que já passaram.
  account.tasks = [];
  account.finance.tx = [];
  const days = Array.from({ length: 20 }, (_, index) => `2026-12-${String(index + 1).padStart(2, '0')}`);
  account.habits = [
    {
      id: 'ler',
      name: 'Ler',
      days: [0, 1, 2, 3, 4, 5, 6],
      status: 'active',
      createdAt: 0,
      completions: days.filter((_, i) => i % 2),
    },
  ];
  assert.equal(yearMonths(account, YEAR, '2026-12-21')[11], 0.5);
});

test('o ano em números: quanto foi resolvido, o melhor mês e o que foi guardado', () => {
  const { account } = open();
  const task = (id, dueDate, extra) => ({ id, title: id, dueDate, done: true, priority: 'normal', ...extra });
  account.habits = [];
  account.tasks = [
    task('a', '2026-11-03'),
    task('b', '2026-11-04'),
    task('c', '2026-12-01', { done: false }),
    task('d', '2026-12-02'),
    task('e', '2025-12-30'),
    task('café', '2026-12-02', { list: 'Mercado' }),
  ];
  account.finance.tx = [
    { id: 'luz', type: 'out', accountId: 'conta', recId: 'r', cents: 100, date: '2026-11-10', paid: true },
    { id: 'padaria', type: 'out', accountId: 'conta', cents: 100, date: '2026-11-10', paid: true },
  ];
  account.finance.goals = [
    { id: 'g', name: 'Reserva', targetCents: 500000, savedCents: 90000 },
    { id: 'h', name: 'Viagem', targetCents: 300000, savedCents: 40000 },
    { id: 'i', name: 'Carro', targetCents: 300000, savedCents: 0 },
  ];
  const recap = yearRecap(account, YEAR, today);
  // 3 tarefas e a conta fixa, em 50 dias desde 3 de novembro: menos de uma por dia.
  assert.deepEqual([recap.done, recap.perDay, recap.best], [4, 0, ['novembro']]);
  assert.deepEqual(recap.saved, { cents: 130000, names: 'Reserva e Viagem' });
  account.settings.areas.finances = false;
  assert.equal(yearRecap(account, YEAR, today).saved, null);
  assert.deepEqual(yearRecap(open().account, '2025', today).best, []);
});

test('a história do ano: dias com sol, melhor mês e hábito mais firme', () => {
  const { account } = open();
  const story = yearStory(account, YEAR, today);
  assert.deepEqual([story.days.length, story.days[1].length, story.days[11].length], [12, 28, 31]);
  assert.equal(story.days[11][30], null, 'o dia que não chegou fica sem nada');
  assert.equal(story.sunny, story.days.flat().filter((share) => share > 0).length);
  assert.ok(story.best.every((month) => month >= 0 && month < 12));
  const [habit] = account.habits;
  account.habits = [
    { ...habit, name: 'Virada', completions: ['2025-12-30', '2025-12-31', '2026-01-01'], createdAt: 0 },
    { ...habit, name: 'Ler', completions: Array.from({ length: 9 }, (_, index) => `2026-12-1${index}`), createdAt: 0 },
  ];
  assert.deepEqual(yearStory(account, YEAR, today).habit, { name: 'Ler', isDaily: true, count: 9 });
  account.habits.pop();
  assert.equal(yearStory(account, YEAR, today).habit, null, 'menos de uma semana não conta, nem dia de outro ano');
  account.settings.areas.habits = false;
  assert.equal(yearStory(account, YEAR, today).habit, null);
});

test('vai do primeiro ano com metas até cinco à frente', () => {
  const { account } = open('Ler 12 livros');
  assert.deepEqual(yearLimits(account, today), { first: '2026', last: '2031' });
  addGoal(account, '2024', 'Terminar o curso');
  assert.equal(yearLimits(account, today).first, '2024');
});

test('dá para fechar o ano a partir de dezembro, uma vez', () => {
  const { account } = open('Ler 12 livros');
  assert.deepEqual(
    [canCloseYear(account, YEAR, '2026-11-30'), canCloseYear(account, YEAR, '2026-12-01')],
    [false, true],
  );
  assert.equal(canCloseYear(account, YEAR, '2027-01-10'), true, 'quem esqueceu fecha em janeiro');
  assert.equal(canCloseYear(account, '2027', today), false);
  closeYear(account, YEAR, { choices: {}, added: [] }, today);
  assert.deepEqual([isYearClosed(account, YEAR), canCloseYear(account, YEAR, today)], [true, false]);
});

test('fechar o ano leva o que foi escolhido: do zero, de onde parou ou nada', () => {
  const { account } = open('Ler 12 livros', 'Terminar 10 módulos do curso', 'Fazer 3 viagens', 'Aprender a nadar');
  const [books, course, trips, swim] = goalsOf(account, YEAR, today);
  stepGoal(account, YEAR, books.id, 9);
  stepGoal(account, YEAR, course.id, 4);
  stepGoal(account, YEAR, trips.id, 3);
  const goals = goalsOf(account, YEAR, today);
  // Livros e viagens recomeçam a cada ano; o curso continua; o que foi cumprido não vai junto.
  assert.deepEqual(goals.map(carryChoice), ['again', 'continue', 'leave', 'again']);
  assert.deepEqual(
    [goals[0], goals[2]].map((goal) => carryOptions(goal).map(({ title }) => title)),
    [
      ['Do zero', 'Continuar', 'Não levar'],
      ['De novo', 'Não levar'],
    ],
  );
  addGoal(account, '2027', 'Aprender a nadar');
  closeYear(
    account,
    YEAR,
    { choices: { [trips.id]: 'again', [swim.id]: 'again' }, added: ['Guardar dinheiro 12 meses'] },
    today,
  );
  assert.deepEqual(
    goalsOf(account, '2027', today).map(({ title, note }) => [title, note]),
    [
      ['Aprender a nadar', 'Falta cumprir'],
      ['Ler 12 livros', '0 de 12 livros'],
      ['Terminar 10 módulos do curso', '4 de 10 módulos'],
      ['Fazer 3 viagens', '0 de 3 viagens'],
      ['Guardar dinheiro 12 meses', '0 de 12 meses'],
    ],
  );
  assert.equal(goalsOf(account, YEAR, today)[0].note, '9 de 12 livros', 'o ano fechado não muda');
});

test('"em julho" põe a meta em julho, o mês muda à mão e as sem mês ficam no fim', () => {
  const account = { habits: [], finance: { goals: [], accounts: [], tx: [] }, settings: { prefs: {} } };
  addGoal(account, '2027', 'ler 12 livros');
  addGoal(account, '2027', 'viajar em julho');
  const groups = () => goalsByMonth(goalsOf(account, '2027', '2026-12-23')).map(({ name }) => name);
  assert.deepEqual(groups(), ['Julho', 'O ano todo']);
  const [books] = goalsOf(account, '2027', '2026-12-23');
  setGoalMonth(account, '2027', books.id, 3);
  assert.deepEqual(groups(), ['Março', 'Julho']);
  setGoalMonth(account, '2027', books.id, 0);
  assert.deepEqual(groups(), ['Julho', 'O ano todo']);
});

test('ligar a meta a um hábito ou objetivo e desligar', () => {
  const { account, first } = open('Ler 12 livros');
  const { id } = first();
  const links = goalLinks(account).map(([value]) => value);
  const habit = links.find((link) => link.startsWith('habit:'));
  const money = links.find((link) => link.startsWith('finance-goal:'));
  const record = () => recordsOf(account, YEAR).find((goal) => goal.id === id);
  linkGoal(account, YEAR, id, habit);
  assert.deepEqual([linkOf(record()), record().track.targetPct, first().canStep], [habit, 80, false]);
  setGoalShare(account, YEAR, id, 60);
  setGoalShare(account, YEAR, id, 33);
  assert.equal(record().track.targetPct, 60);
  linkGoal(account, YEAR, id, money);
  assert.equal(linkOf(record()), money);
  linkGoal(account, YEAR, id, '');
  assert.deepEqual([first().target, first().current, linkOf(record())], [12, 0, '']);
  account.settings.areas.habits = false;
  assert.ok(goalLinks(account).every(([value]) => !value.startsWith('habit:')));
});
