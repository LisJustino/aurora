// @ts-check
// Feriados nacionais, calculados no aparelho: não dependem da Agenda Google nem de outro serviço.
// Carnaval, Cinzas e Corpus Christi são ponto facultativo, por isso ficam de fora.
import { addDays, pad } from '../../utils/dates.js';

/** @type {Record<string, string>} */
const FIXED = {
  '01-01': 'Ano-Novo',
  '04-21': 'Tiradentes',
  '05-01': 'Dia do Trabalho',
  '09-07': 'Independência do Brasil',
  '10-12': 'Nossa Senhora Aparecida',
  '11-02': 'Finados',
  '11-15': 'Proclamação da República',
  '11-20': 'Consciência Negra',
  '12-25': 'Natal',
};
// Lei 14.759, de 21 de dezembro de 2023. Antes disso era feriado só em alguns lugares.
const FIRST_CONSCIENCE_DAY = '2024-11-20';

/** Domingo de Páscoa, pelo algoritmo de Meeus. @param {number} year */
function easterOf(year) {
  const { floor } = Math;
  const cycle = year % 19;
  const century = floor(year / 100);
  const rest = year % 100;
  const moon = (19 * cycle + century - floor(century / 4) - floor((8 * century + 13) / 25) + 15) % 30;
  const sunday = (32 + 2 * (century % 4) + 2 * floor(rest / 4) - moon - (rest % 4)) % 7;
  const place = moon + sunday - 7 * floor((cycle + 11 * moon + 22 * sunday) / 451) + 114;
  return `${year}-${pad(floor(place / 31))}-${pad((place % 31) + 1)}`;
}

/** O feriado nacional do dia, vazio quando não há. @param {string} day */
export function holidayOn(day) {
  const date = day.slice(5);
  if (date === '11-20' && day < FIRST_CONSCIENCE_DAY) return '';
  if (day === addDays(easterOf(Number(day.slice(0, 4))), -2)) return 'Sexta-feira Santa';
  return FIXED[date] || '';
}
