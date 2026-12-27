// Conta de exemplo, no mesmo formato que vem do banco. As datas acompanham o dia de hoje.
import { addDays, addMonths, pk, shiftMonth } from '../utils/dates.js';

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const HISTORY = 40;
/** Quem mais usa a lista de compras do exemplo. O id é o do banco, por isso ele tem este formato. */
export const SAMPLE_MARKET = '5b0f2c1e-7a34-4c1d-9b52-000000000001';
const SAMPLE_BOOKS = '5b0f2c1e-7a34-4c1d-9b52-000000000002';
const at = (day, hour) => {
  const date = pk(day);
  date.setHours(hour);
  return date;
};

/** @param {string} today @param {{ withPast?: boolean }} [options] `withPast` traz os meses de gastos que Finanças compara */
export function sampleAccount(today, { withPast = false } = {}) {
  const day = (offset) => addDays(today, offset);
  const daysAgo = (...offsets) => offsets.map((offset) => day(-offset)).sort();
  /** Os últimos dias, um a um, e antes deles um ritmo que falha dois dias seguidos de vez em quando. */
  const history = (recent, missEvery) =>
    daysAgo(
      ...recent,
      ...Array.from({ length: HISTORY }, (_, index) => index + 7).filter((offset) => offset % missEvery > 1),
    );
  const createdAt = at(day(-40), 9).getTime();
  const task = (id, title, dueDate, extra) => ({
    id,
    title,
    done: false,
    dueDate,
    priority: 'normal',
    createdAt,
    order: 0,
    focusSeconds: 0,
    ...extra,
  });
  const listItem = (list, title, order, done = false) => ({
    ...task(`${list}-${order}`, title, null, { list, order, done }),
    ...(done ? { doneAt: at(day(-1), 10).toISOString() } : {}),
  });
  const goal = (id, title, target, current) => ({
    id,
    title,
    action: '',
    quarter: '',
    done: false,
    track: { kind: 'count', target, current },
  });
  const habit = (id, name, completions, extra) => ({
    id,
    name,
    days: EVERY_DAY,
    status: 'active',
    completions,
    createdAt,
    ...extra,
  });
  const tx = (id, type, desc, cents, date, extra) => ({
    id,
    type,
    accountId: 'conta',
    desc,
    cents,
    date,
    paid: false,
    createdAt,
    ...extra,
  });

  /** Seis meses de salário e gastos, para Finanças ter o que comparar. */
  const past = () =>
    [0, -1, -2, -3, -4, -5].flatMap((offset) => {
      const month = shiftMonth(today.slice(0, 7), offset);
      const paid = (id, type, desc, cents, date, category) =>
        tx(`${id}-${month}`, type, desc, cents, `${month}-${date}`, {
          category,
          paid: true,
          settledDate: `${month}-${date}`,
        });
      const extra = Math.abs(offset) * 1370;
      return [
        paid('salario', 'in', 'Salário', 420000, '01', 'Salário'),
        paid('moradia', 'out', 'Condomínio', 98000 + extra, '01', 'Moradia'),
        paid('feira', 'out', 'Feira', 45000 - extra, '01', 'Alimentação'),
        paid('carro', 'out', 'Combustível', 21000 + extra, '01', 'Transporte'),
        paid('presente', 'out', 'Farmácia', 9000 + extra, '01', 'Outros'),
      ];
    });

  const cardPurchases = () => [
    tx('streaming', 'out', 'Streaming', 4490, day(-5), { accountId: 'cartao', category: 'Lazer', paid: true }),
    ...[1, 2, 3, 4].map((number) =>
      tx(`tenis-${number}`, 'out', `Tênis (${number}/4)`, 8990, addMonths(day(-9), number - 1), {
        accountId: 'cartao',
        category: 'Compras',
        paid: true,
        groupId: 'tenis',
      }),
    ),
  ];

  return {
    account: {
      settings: {
        profile: { name: 'Marina', preferredName: 'Marina', sex: 'f', age: 28, weightKg: 60, heightCm: null },
        areas: { finances: true, habits: true, water: true, cycle: true, gym: false },
        theme: 'rose',
        look: {},
        lists: [
          { id: SAMPLE_MARKET, name: 'Mercado', color: '#c97994' },
          { id: SAMPLE_BOOKS, name: 'Livros para ler', color: '#c97994' },
        ],
        cats: { out: [], in: [] },
        weightTracking: false,
        onboardingComplete: true,
        introSeen: true,
        prefs: {
          waterGoalMl: 2000,
          dayFocus: {},
          trash: [],
          annualPlans: {
            [today.slice(0, 4)]: {
              intention: '',
              goals: [
                goal('livros', 'Ler 12 livros', 12, 9),
                goal('guardar', 'Guardar dinheiro 12 meses', 12, 10),
                goal('curso', 'Terminar 10 módulos do curso', 10, 4),
              ],
            },
          },
        },
      },
      tasks: [
        task('relatorio', 'Enviar o relatório do mês', day(-1)),
        task('casa', 'Arrumar a casa', today, {
          time: '18:00',
          repeat: 'week',
          icon: 'home',
          subtasks: [
            { id: 'louca', title: 'Lavar a louça', done: true },
            { id: 'sala', title: 'Varrer a sala', done: false },
            { id: 'lixo', title: 'Tirar o lixo', done: false },
          ],
        }),
        task('presente', 'Comprar o presente', day(1)),
        task('lampada', 'Trocar a lâmpada', null),
        task('time-feita', 'Reunião do time', today, {
          done: true,
          doneAt: at(today, 11).toISOString(),
          time: '10:15',
          groupId: 'google-calendar:exemplo:principal:time-hoje',
        }),
        ...['Café', 'Ovos', 'Arroz', 'Detergente', 'Banana'].map((title, index) =>
          listItem('Mercado', title, index, index < 2),
        ),
        ...['Dom Casmurro', 'Vidas secas', 'Quarto de despejo'].map((title, index) =>
          listItem('Livros para ler', title, index),
        ),
      ],
      habits: [
        habit('agua', 'Beber água', history([1, 2, 3, 5], 5), { tracking: 'water', icon: 'droplet' }),
        habit('dormir', 'Dormir antes das 23h', history([1, 3, 4, 6], 4), { moment: 'noite', icon: 'moon' }),
        habit('ler', 'Ler 10 páginas', history([0, 1, 2, 3, 4, 5, 6], 7), { moment: 'manha', icon: 'book' }),
      ],
      water: [8, 9, 11, 12, 13].map((hour) => ({
        id: `copo-${hour}`,
        ml: 250,
        at: at(today, hour).toISOString(),
      })),
      gym: { templates: [], logs: [] },
      finance: {
        accounts: [
          { id: 'conta', name: 'Conta do dia a dia', type: 'checking', initialCents: 187000 },
          {
            id: 'cartao',
            name: 'Cartão',
            type: 'credit',
            initialCents: 0,
            limitCents: 300000,
            closingDay: withPast ? 25 : 0,
            dueDay: withPast ? 5 : 0,
            linkedAccountId: 'conta',
          },
          { id: 'reserva', name: 'Reserva', type: 'savings', initialCents: 40000 },
        ],
        tx: [
          tx('freela', 'in', 'Freela do site', 50000, today),
          tx('internet', 'out', 'Internet', 11990, today, { category: 'Moradia' }),
          tx('luz', 'out', 'Conta de luz', 14230, day(3), { category: 'Moradia' }),
          tx('aluguel', 'out', 'Aluguel', 145000, day(14), { category: 'Moradia' }),
          tx('mercado', 'out', 'Mercado', 21260, day(-8), {
            category: 'Alimentação',
            paid: true,
            settledDate: day(-8),
          }),
          ...(withPast ? [...past(), ...cardPurchases()] : []),
        ],
        budgets: { Alimentação: { cents: 90000 }, Transporte: { cents: 20000 } },
        goals: [{ id: 'viagem', name: 'Viagem', targetCents: 150000, savedCents: 90000, deadline: '' }],
        recurring: [
          {
            id: 'academia',
            type: 'out',
            desc: 'Academia',
            cents: 9900,
            day: 10,
            category: 'Saúde',
            accountId: 'conta',
            startYM: today.slice(0, 7),
            lastYM: shiftMonth(today.slice(0, 7), 3),
          },
        ],
      },
      cycle: withPast ? [105, 77, 48, 19].map((offset) => ({ start: day(-offset), end: day(4 - offset) })) : [],
      cycleLog: withPast
        ? Object.fromEntries([
            ...[105, 77, 48, 19].flatMap((offset) => [
              [day(-offset), { flow: 'medium', pain: ['cramp'], energy: 'low' }],
              [day(1 - offset), { flow: 'heavy', pain: ['cramp', 'head'] }],
            ]),
            [day(-1), { sleep: 'great', energy: 'normal' }],
          ])
        : {},
      weight: [],
      checkins: [],
      diary: withPast
        ? [
            {
              date: addMonths(today, -1),
              text: 'Primeira aula de cerâmica. Saiu uma tigela torta, e eu adorei.',
              mood: 5,
            },
            { date: day(-9), text: 'Caminhada no parque com a Bia.', mood: 4 },
            { date: day(-6), text: 'Muita coisa para um dia só.', mood: 2 },
            { date: day(-3), text: 'Dormi tarde, mas o dia rendeu.', mood: 3 },
            { date: day(-1), text: 'Almoço demorado com a Bia. Rimos muito.', mood: 5 },
          ]
        : [],
    },
    events: [
      { title: 'Reunião do time', day: today, time: '10:15', end: '10:30', ...calendar('time-hoje') },
      { title: 'Consulta', day: today, time: '14:00', end: '14:30', ...calendar('consulta') },
      { title: 'Reunião do time', day: day(1), time: '10:15', end: '10:30', ...calendar('time-amanha') },
    ],
  };
}

const calendar = (id) => ({ id, calendarId: 'principal', accountIdentity: 'exemplo' });
