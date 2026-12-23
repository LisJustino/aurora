// As opções do que se anota num dia do Ciclo. Vale na tela e na folha do dia.
import { chosenIn, TOPICS, topicSummary } from '../features/cycle/day-log.js';
import { chip, option } from '../ui/controls.js';
import { h } from '../utils/dom.js';

const plain = (text) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const optionChip = (log, day, key, [value, title]) =>
  chip({ title, selected: chosenIn(log, key).includes(value), data: { action: 'log', day, key, value } });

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

/** O que combina com a busca, sem abrir nada. */
export function foundOptions(log, day, query) {
  const words = plain(query.trim());
  return TOPICS.map((topic) => ({
    title: topic.title,
    chips: topic.groups.flatMap(({ key, title, options }) =>
      options
        .filter(([, label]) => plain(`${label} ${title} ${topic.title}`).includes(words))
        .map((entry) => optionChip(log, day, key, entry)),
    ),
  })).filter(({ chips }) => chips.length);
}
