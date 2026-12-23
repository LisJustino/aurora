// Compromissos das agendas Google conectadas: o que cada tela pede, o que não abre e o que volta sozinho.
import assert from 'node:assert/strict';
import test, { afterEach, mock } from 'node:test';
import { agendaReader, createAgenda } from '../src/js/app/agenda.js';

const MINUTE = 60_000;
const event = (title, day) => ({ id: `${title}-${day}`, title, day });
const part = (events, complete = true) => ({ events, complete });

/** @param {(from: string, to: string) => any} answer */
function open(answer) {
  const asked = [];
  let changes = 0;
  const agenda = createAgenda({
    async read(from, to) {
      asked.push(`${from} a ${to}`);
      return answer(from, to);
    },
    onChange: () => (changes += 1),
  });
  return { agenda, asked, changes: () => changes, titles: () => agenda.get().map(({ title }) => title) };
}

afterEach(() => mock.timers.reset());

test('cada pedaço é lido uma vez e dura cinco minutos', async () => {
  mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-22T09:00:00') });
  const { agenda, asked, changes } = open(() => part([event('Dentista', '2026-12-22')]));
  await agenda.load('2026-12-22', '2026-12-24');
  await agenda.load('2026-12-22', '2026-12-24');
  assert.deepEqual([asked.length, changes()], [1, 1]);
  await agenda.load('2026-12-22', '2026-12-24', { again: true });
  assert.deepEqual([asked.length, changes()], [2, 1], 'igual ao que já estava, a tela não redesenha');
  mock.timers.tick(6 * MINUTE);
  await agenda.load('2026-12-22', '2026-12-24');
  assert.equal(asked.length, 3);
});

test('atualizar lê de novo cada pedaço que já foi lido', async () => {
  const { agenda, asked } = open(() => part([]));
  await agenda.load('2026-12-22', '2026-12-24');
  await agenda.load('2027-01-01', '2027-02-01');
  await agenda.reload();
  assert.deepEqual(asked.slice(2), ['2026-12-22 a 2026-12-24', '2027-01-01 a 2027-02-01']);
});

test('o mês do Calendário entra junto com o que Hoje já tinha', async () => {
  const { agenda, titles } = open((from) =>
    part(from === '2026-12-22' ? [event('Dentista', '2026-12-22')] : [event('Viagem', '2027-01-05')]),
  );
  await agenda.load('2026-12-22', '2026-12-24');
  await agenda.load('2027-01-01', '2027-02-01');
  assert.deepEqual(titles(), ['Dentista', 'Viagem']);
});

test('sem resposta, fica o que já estava, e a volta da internet tenta de novo', async () => {
  let isDown = false;
  const { agenda, asked, titles } = open(() => (isDown ? part([], false) : part([event('Dentista', '2026-12-22')])));
  await agenda.load('2026-12-22', '2026-12-24');
  isDown = true;
  await agenda.load('2026-12-22', '2026-12-24', { again: true });
  assert.deepEqual(titles(), ['Dentista']);
  isDown = false;
  agenda.retry();
  await Promise.resolve();
  assert.equal(asked.length, 3);
  agenda.retry();
  assert.equal(asked.length, 3, 'o que abriu não é pedido de novo');
});

const ACCOUNTS = [
  { id: '1', email: 'pessoal@exemplo.com', selectedCalendarIds: [] },
  { id: '2', email: 'trabalho@exemplo.com', selectedCalendarIds: ['equipe'] },
];

/** O servidor e o Google de mentira. @param {(body: any) => string | null} problem código do erro, ou nada */
function connect(problem = () => null) {
  const calendars = [];
  mock.method(globalThis, 'fetch', async (address) => {
    const { pathname } = new URL(address);
    if (pathname.endsWith('/calendarList')) {
      const items = [
        { id: 'principal', summary: 'Principal', primary: true, accessRole: 'owner' },
        { id: 'equipe', summary: 'Equipe', accessRole: 'reader' },
      ];
      return Response.json({ items });
    }
    calendars.push(decodeURIComponent(pathname.split('/').at(-2)));
    const start = { dateTime: '2026-12-22T15:00:00-03:00' };
    return Response.json({ items: [{ id: `item-${calendars.length}`, summary: calendars.at(-1), start }] });
  });
  const client = {
    functions: {
      async invoke(_name, { body }) {
        const code = problem(body);
        if (code) return { data: null, error: { context: Response.json({ error: code }) } };
        const answers = { list: { accounts: ACCOUNTS }, token: { accessToken: 'chave', expiresIn: 3600 } };
        return { data: answers[body.action], error: null };
      },
    },
  };
  return { read: agendaReader(client), calendars };
}

test('de cada conta vêm os calendários escolhidos ou, sem escolha, o principal', async () => {
  const { read, calendars } = connect();
  const { events, complete } = await read('2026-12-22', '2026-12-24');
  assert.deepEqual([calendars.sort(), events.length, complete], [['equipe', 'principal'], 2, true]);
  assert.deepEqual(events.map(({ accountIdentity }) => accountIdentity).sort(), [
    'pessoal@exemplo.com',
    'trabalho@exemplo.com',
  ]);
});

test('uma conta que falha não esconde a outra; acesso retirado no Google não é tentado de novo', async (context) => {
  context.mock.method(console, 'warn', () => {});
  const failing = (code) => connect(({ action, id }) => (action === 'token' && id === '2' ? code : null)).read;
  const busy = await failing('service-unavailable')('2026-12-22', '2026-12-24');
  assert.deepEqual([busy.events.length, busy.complete], [1, false]);
  const revoked = await failing('reauthorization-required')('2026-12-22', '2026-12-24');
  assert.deepEqual([revoked.events.length, revoked.complete], [1, true]);
  const { read } = connect(() => 'service-unavailable');
  assert.deepEqual(await read('2026-12-22', '2026-12-24'), { events: [], complete: false });
});
