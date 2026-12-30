// As opções do que se anota num dia do Ciclo. Vale na tela e na folha do dia.
import { chosenIn, TOPICS, topicSummary } from '../features/cycle/day-log.js';
import { optionIcon } from '../features/cycle/option-icons.js';
import { chip, option } from '../ui/controls.js';
import { duo, icon } from '../ui/icons.js';
import { h } from '../utils/dom.js';

const plain = (text) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const optionChip = (log, day, key, [value, title]) =>
  chip({
    title,
    icon: optionIcon(key, value),
    selected: chosenIn(log, key).includes(value),
    data: { action: 'log', day, key, value },
  });

export const optionGroup = (log, day, { key, title, options }, label = title) =>
  h`${title && h`<h3 class="sheet-label">${title}</h3>`}<div class="chips" role="group" aria-label="${label}">${options.map(
    (entry) => optionChip(log, day, key, entry),
  )}</div>`;

/** Um assunto numa linha que abre. @param {{ log: any, day: string, open: string, only?: string, title?: string }} view `only` mostra só uma das chaves */
export function topicRow(topic, { log, day, open, only, title = topic.title }) {
  const groups = only ? topic.groups.filter(({ key }) => key === only) : topic.groups;
  return option({
    title,
    icon: topic.icon,
    color: topicColor(topic.id),
    value: topicSummary(log, { groups }),
    open: open === topic.id,
    content:
      open === topic.id
        ? groups.map((group) =>
            optionGroup(log, day, only ? { ...group, title: '' } : group, group.title || topic.title),
          )
        : '',
    data: { action: 'topic', id: topic.id },
  });
}

// Cada assunto tem a sua cor, e as opções mais usadas ficam à mostra.
const LOOKS = {
  bleeding: { hue: 'red' },
  pain: { hue: 'orange', quick: ['cramp', 'head', 'breast', 'back'] },
  mood: { hue: 'yellow', quick: ['calm', 'happy', 'sensitive', 'irritated', 'anxious', 'sad'] },
  energy: { hue: 'green' },
  sleep: { hue: 'purple' },
  digestion: { hue: 'teal' },
  skin: { hue: 'pink' },
  discharge: { hue: 'blue' },
  social: { hue: 'orange' },
  intimacy: { hue: 'red' },
  tests: { hue: 'purple' },
  medication: { hue: 'green' },
};

/** A cor de um assunto. Sem cor própria, o desenho fica no tom do texto. @param {string} id */
export const topicColor = (id) => LOOKS[id] && `var(--c-${LOOKS[id].hue})`;

/**
 * Um assunto de hoje, já com as opções. O nome abre o que sobrou, quando há mais.
 * @param {{ id: string, title: string, icon: string, groups: any[] }} topic
 * @param {{ log: any, day: string, open: string, only?: string, title?: string }} view
 */
export function quickTopic(topic, { log, day, open, only, title = topic.title }) {
  const groups = only ? topic.groups.filter(({ key }) => key === only) : topic.groups;
  const { hue, quick } = LOOKS[topic.id];
  const isOpen = open === topic.id;
  const head = h`${duo(topic.icon)}<span>${title}</span><em>${topicSummary(log, { groups })}</em>`;
  return h`<div class="quick-topic" style="--hue:var(--c-${hue})">${
    quick
      ? h`<button class="option-button" type="button" data-action="topic" data-id="${topic.id}" aria-expanded="${String(isOpen)}">${head}${icon('chevron-down')}</button>`
      : h`<div class="option-button">${head}</div>`
  }${
    isOpen && quick
      ? groups.map((group) => optionGroup(log, day, group, group.title || title))
      : // Os grupos do mesmo registro viram uma fileira só, para o espaço entre as opções ser um só.
        [...new Set(groups.map(({ key }) => key))].map((key) => {
          const options = groups.filter((group) => group.key === key).flatMap((group) => group.options);
          const shown = quick ? options.filter(([value]) => quick.includes(value)) : options;
          return optionGroup(log, day, { key, title: '', options: shown }, title);
        })
  }</div>`;
}

/** O que combina com a busca, sem abrir nada. */
export function foundOptions(log, day, query) {
  const words = plain(query.trim());
  return TOPICS.map((topic) => ({
    title: topic.title,
    color: topicColor(topic.id),
    chips: topic.groups.flatMap(({ key, title, options }) =>
      options
        .filter(([, label]) => plain(`${label} ${title} ${topic.title}`).includes(words))
        .map((entry) => optionChip(log, day, key, entry)),
    ),
  })).filter(({ chips }) => chips.length);
}
