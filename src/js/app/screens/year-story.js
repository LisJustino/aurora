// O ano contado em capítulos, cada um com um número ou um desenho. O que a conta não tem fica de fora.
import { capitalize, joinWords, plural } from '../../features/day/labels.js';
import { nextYear, yearStory } from '../../features/planning/year.js';
import { yearDots } from '../../ui/calendar.js';
import { logo, markSun, sun } from '../../ui/sun.js';
import { brl } from '../../utils/currency.js';
import { MESES_L } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';

const BANDS = 6;
/** Sequência comprida não cabe em sóis: o número já diz. */
const MOST_SUNS = 60;

const monthNames = (months) => capitalize(joinWords(months.map((month) => MESES_L[month])));

/**
 * O que vai na imagem do ano. Sem dinheiro e sem o nome de nada, porque ela é feita para mostrar a outras pessoas.
 * @returns {{ value: string, label: string }[]}
 */
export const yearFacts = ({ sunny, best, habit }) => [
  { value: String(sunny), label: sunny === 1 ? 'dia com algo resolvido' : 'dias com algo resolvido' },
  ...(best.length ? [{ value: capitalize(MESES_L[best[0]].slice(0, 3)), label: 'o mês com mais sol' }] : []),
  ...(habit
    ? [{ value: String(habit.count), label: `${habit.isDaily ? 'dias seguidos' : 'vezes seguidas'} em um hábito` }]
    : []),
];

const opening = (year, today) => ({
  content: h`${sun(BANDS, BANDS)}<div><h1 tabindex="-1">${
    today < `${year}-12-31` ? `O seu ${year} está quase completo` : `O seu ${year} chegou ao fim`
  }</h1><p>Veja como foi, um pedaço de cada vez.</p></div>`,
  button: 'Ver o meu ano',
});

const daysChapter = ({ days, sunny, done, perDay }) => ({
  content: h`<div><h1 tabindex="-1"><span class="story-number">${sunny}</span>${sunny === 1 ? 'dia' : 'dias'} com algo resolvido</h1>
    <p>Cada sol é um dia. Quanto mais forte, mais do dia você resolveu.${
      done > 0 &&
      ` Foram ${done.toLocaleString('pt-BR')} ${done === 1 ? 'coisa' : 'coisas'}${perDay > 1 ? `, umas ${perDay} por dia` : ''}.`
    }</p></div>${yearDots(days)}`,
});

function bestChapter({ days, best }) {
  const [month] = best;
  const lit = days[month].filter(Boolean).length;
  const note =
    lit === days[month].length
      ? 'Você resolveu algo todos os dias.'
      : `Você resolveu algo em ${plural(lit, 'dia', 'dias')}.`;
  return {
    content: h`<div><h1 tabindex="-1">${monthNames(best)} ${
      best.length > 1 ? 'foram os seus meses com mais sol' : 'foi o seu mês com mais sol'
    }</h1>${best.length === 1 && h`<p>${note}</p>`}</div>${yearDots(days, best)}`,
  };
}

const habitChapter = ({ habit: { name, count, isDaily } }) => ({
  content: h`<div><h1 tabindex="-1"><span class="story-number">${count}</span>${isDaily ? 'dias seguidos' : 'vezes seguidas'}</h1>
    <p>${name} foi o seu hábito mais firme do ano.</p></div>${
      count <= MOST_SUNS &&
      h`<div class="story-streak" aria-hidden="true">${Array.from({ length: count }, () => markSun(1))}</div>`
    }`,
});

const savedChapter = ({ saved }) => ({
  content: h`${sun(BANDS, BANDS)}<div><h1 tabindex="-1"><span class="story-number is-long num">${brl(saved.cents)}</span>guardados</h1>
    <p>Em ${saved.names}.</p></div>`,
});

const imageChapter = (year, story) => ({
  content: h`<div class="story-image"><header><h1 tabindex="-1">Meu ${year}</h1><span class="word">${logo()}</span></header>
    ${yearDots(story.days)}<dl>${yearFacts(story).map(({ value, label }) => h`<div><dt>${value}</dt><dd>${label}</dd></div>`)}</dl></div>`,
  more: h`<button class="btn btn-light btn-lg btn-block" type="button" data-action="keep-image">Guardar a imagem</button>`,
  button: `Escolher o que vai para ${nextYear(year)}`,
});

/**
 * @param {any} account @param {string} year @param {string} today
 * @returns {{ content: any, button: string, more?: any }[]}
 */
export function yearChapters(account, year, today) {
  const story = yearStory(account, year, today);
  const chapters = [
    opening(year, today),
    story.sunny > 0 && daysChapter(story),
    story.sunny > 0 && story.best.length > 0 && bestChapter(story),
    story.habit && habitChapter(story),
    story.saved && savedChapter(story),
    story.sunny > 0 && imageChapter(year, story),
  ];
  return chapters.filter(Boolean).map((chapter) => ({ button: 'Continuar', ...chapter }));
}
