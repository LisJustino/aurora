// Feriados nacionais. As listas vêm das portarias do governo federal de 2024 a 2026 e do calendário de 2027.
import assert from 'node:assert/strict';
import test from 'node:test';
import { holidayOn, holidayText, optionalDayOn } from '../src/js/features/planning/holidays.js';
import { addDays } from '../src/js/utils/dates.js';

function holidaysOf(year) {
  const found = [];
  for (let day = `${year}-01-01`; day.startsWith(year); day = addDays(day, 1))
    if (holidayOn(day)) found.push(`${day.slice(8)}/${day.slice(5, 7)}`);
  return found.join(' ');
}

test('os dez feriados nacionais de cada ano, com a Sexta-feira Santa no dia certo', () => {
  assert.equal(holidaysOf('2024'), '01/01 29/03 21/04 01/05 07/09 12/10 02/11 15/11 20/11 25/12');
  assert.equal(holidaysOf('2025'), '01/01 18/04 21/04 01/05 07/09 12/10 02/11 15/11 20/11 25/12');
  assert.equal(holidaysOf('2026'), '01/01 03/04 21/04 01/05 07/09 12/10 02/11 15/11 20/11 25/12');
  assert.equal(holidaysOf('2027'), '01/01 26/03 21/04 01/05 07/09 12/10 02/11 15/11 20/11 25/12');
});

test('a Sexta-feira Santa acompanha a Páscoa, da mais cedo à mais tarde', () => {
  const fridays = ['2008-03-21', '2016-03-25', '2028-04-14', '2029-03-30', '2030-04-19', '2038-04-23'];
  assert.deepEqual(new Set(fridays.map(holidayOn)), new Set(['Sexta-feira Santa']));
});

test('Consciência Negra só é nacional desde 2024, e ponto facultativo não é feriado', () => {
  assert.deepEqual([holidayOn('2023-11-20'), holidayOn('2024-11-20')], ['', 'Consciência Negra']);
  // Carnaval, Cinzas, Corpus Christi, Servidor Público e vésperas de 2027.
  const optional = ['2027-02-08', '2027-02-09', '2027-02-10', '2027-05-27', '2027-10-28', '2027-12-24', '2027-12-31'];
  assert.deepEqual([...new Set(optional.map(holidayOn))], ['']);
});

test('Carnaval e Corpus Christi vêm como ponto facultativo', () => {
  // Datas das portarias do governo federal.
  const carnival = ['2025-03-03', '2025-03-04', '2026-02-16', '2026-02-17', '2027-02-08', '2027-02-09'];
  assert.deepEqual([...new Set(carnival.map(optionalDayOn))], ['Carnaval']);
  assert.deepEqual(['2025-06-19', '2026-06-04', '2027-05-27'].map(optionalDayOn), Array(3).fill('Corpus Christi'));
  assert.deepEqual(['2026-12-25', '2027-02-09', '2027-02-10'].map(holidayText), [
    'Natal, feriado nacional',
    'Carnaval, ponto facultativo',
    '',
  ]);
});
