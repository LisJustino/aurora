import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sampleAccount } from '../src/js/app/sample-account.js';
import { chosenIn, loggedCount, setNote, setWeight, toggleOption } from '../src/js/features/cycle/day-log.js';
import {
  endPeriod,
  openPeriod,
  removePeriod,
  savePeriod,
  startPeriod,
  startProblem,
} from '../src/js/features/cycle/edit-periods.js';
import { cycleOverview } from '../src/js/features/cycle/overview.js';
import { isValidCycleSexualLog } from '../src/js/features/cycle/log.js';
import { itemByKey, plannedItems, todayItems } from '../src/js/features/day/items.js';
import { toggleItem } from '../src/js/features/day/resolve.js';

const TODAY = '2026-12-23';
const context = { today: TODAY, now: new Date('2026-12-23T10:00:00') };
const open = (options) => sampleAccount(TODAY, options).account;
const withPast = () => open({ withPast: true });

test('a tela diz o mesmo que as previsões do app anterior', () => {
  const view = cycleOverview(withPast(), TODAY);
  assert.equal(view.day, 20);
  assert.equal(view.stats.avg, 29);
  assert.equal(view.next, '2027-01-02');
  assert.equal(view.distance, 10);
  assert.equal(view.fertileWindow.start, '2027-01-11');
  assert.deepEqual(view.arc.fertile, [10, 15]);
  assert.equal(view.phase.title, 'Fase lútea');
});

test('com um período só, a data é estimada com 28 dias e sem janela fértil', () => {
  const account = open();
  assert.equal(cycleOverview(account, TODAY).next, '');
  startPeriod(account, '2026-12-13', TODAY);
  const view = cycleOverview(account, TODAY);
  assert.equal(view.isGuess, true);
  assert.equal(view.next, '2027-01-10');
  assert.equal(view.arc.fertile, null);
  assert.equal(view.fertileWindow, null);
});

test('com pílula, nada de janela fértil', () => {
  const account = withPast();
  account.settings.prefs.cycleGoal = {
    kind: 'track',
    pill: { start: '2026-12-10', active: 21, pause: 7 },
  };
  const view = cycleOverview(account, TODAY);
  assert.equal(view.arc.fertile, null);
  assert.deepEqual(view.forecasts, []);
});

test('começar, terminar e corrigir um período', () => {
  const account = open();
  startPeriod(account, '2026-12-20', TODAY);
  assert.equal(openPeriod(account, TODAY).start, '2026-12-20');
  assert.equal(cycleOverview(account, TODAY).periodDay, 4);
  assert.match(startProblem(account, '2026-12-15', TODAY), /perto/);
  assert.match(startProblem(account, '2026-12-24', TODAY), /não chegou/);
  assert.equal(startProblem(account, '2026-11-20', TODAY), '');
  endPeriod(account, TODAY);
  assert.deepEqual(account.cycle, [{ start: '2026-12-20', end: TODAY }]);
  savePeriod(account, '2026-12-20', { start: '2026-12-19', days: 3 }, TODAY);
  assert.deepEqual(account.cycle, [{ start: '2026-12-19', end: '2026-12-21' }]);
  removePeriod(account, '2026-12-19', context.now);
  assert.equal(account.cycle.length, 0);
  assert.equal(account.settings.prefs.trash[0].records[0].key, '2026-12-19|2026-12-21');
});

test('um período esquecido aberto fecha quando o próximo começa', () => {
  const account = open();
  account.cycle.push({ start: '2026-11-20', end: null });
  startPeriod(account, TODAY, TODAY);
  assert.equal(account.cycle[0].end, '2026-12-04');
  startPeriod(account, '2026-10-20', TODAY);
  assert.equal(account.cycle[2].end, '2026-10-24');
});

test('marcar e desmarcar deixa o dia como estava', () => {
  const account = open();
  toggleOption(account, TODAY, 'flow', 'light');
  toggleOption(account, TODAY, 'flow', 'heavy');
  toggleOption(account, TODAY, 'pain', 'cramp');
  toggleOption(account, TODAY, 'pain', 'head');
  toggleOption(account, TODAY, 'medicationTaken', 'no');
  assert.deepEqual(account.cycleLog[TODAY], {
    flow: 'heavy',
    pain: ['cramp', 'head'],
    medicationTaken: false,
  });
  assert.deepEqual(chosenIn(account.cycleLog[TODAY], 'medicationTaken'), ['no']);
  assert.equal(loggedCount(account.cycleLog[TODAY]), 3);
  toggleOption(account, TODAY, 'flow', 'heavy');
  toggleOption(account, TODAY, 'pain', 'cramp');
  toggleOption(account, TODAY, 'pain', 'head');
  toggleOption(account, TODAY, 'medicationTaken', 'no');
  assert.equal(account.cycleLog[TODAY], undefined);
});

test('o método acompanha a relação, e o registro continua válido', () => {
  const account = open();
  toggleOption(account, TODAY, 'contraceptionMethods', 'condom');
  assert.equal(account.cycleLog[TODAY].sexualActivity, true);
  toggleOption(account, TODAY, 'contraceptionMethods', 'none');
  assert.deepEqual(account.cycleLog[TODAY].contraceptionMethods, ['none']);
  assert.ok(isValidCycleSexualLog(account.cycleLog[TODAY]));
  toggleOption(account, TODAY, 'sexualActivity', 'no');
  assert.deepEqual(account.cycleLog[TODAY], { sexualActivity: false });
});

test('o peso mais novo vai para o perfil e a meta de água', () => {
  const account = open();
  assert.equal(setWeight(account, TODAY, 'abc'), false);
  assert.equal(setWeight(account, TODAY, '70,5'), true);
  assert.equal(account.settings.profile.weightKg, 70.5);
  assert.equal(account.habits[0].waterGoalMl, 2450);
  setWeight(account, '2026-12-01', '65');
  assert.equal(account.settings.profile.weightKg, 70.5);
  setNote(account, TODAY, '  ');
  assert.deepEqual(account.cycleLog[TODAY], { weightKg: 70.5 });
});

test('sem autorização, nada do Ciclo entra no dia', () => {
  const account = withPast();
  account.settings.prefs.cycleGoal = {
    kind: 'track',
    pill: {
      start: '2026-12-10',
      active: 21,
      pause: 7,
      time: '21:00',
      onToday: true,
    },
    appointments: [
      { id: 'c1', date: TODAY, time: '15:00', title: 'Ginecologista' },
      { id: 'c2', date: '2026-12-28', title: 'Exame' },
    ],
  };
  const kinds = (hasCycle) =>
    todayItems(account, { today: TODAY, hasCycle })
      .filter(({ kind }) => ['pill', 'appointment'].includes(kind))
      .map(({ title }) => title);
  assert.deepEqual(kinds(false), []);
  assert.equal(itemByKey(account, 'pill:hoje', { today: TODAY }), undefined);
  assert.deepEqual(kinds(true), ['Ginecologista', 'Tomar a pílula']);
  assert.equal(plannedItems(account, '2026-12-28', { today: TODAY }).length, 0);
  assert.equal(plannedItems(account, '2026-12-28', { today: TODAY, hasCycle: true })[0].title, 'Exame');
  account.settings.prefs.cycleDiscreet = true;
  assert.deepEqual(kinds(true), ['Consulta', 'Tomar o remédio']);
  const pill = itemByKey(account, 'pill:hoje', {
    today: TODAY,
    hasCycle: true,
  });
  assert.equal(pill.note, '');
  toggleItem(account, pill, context);
  assert.equal(account.cycleLog[TODAY].medicationTaken, true);
});
