// @ts-check
// O que dá para anotar num dia do Ciclo e como cada coisa é guardada.
import { applyWeightToWaterHabits } from '../habits/model.js';
import { parseWaterWeightKg } from '../habits/water-goal.js';
import { CYCLE_CONTRACEPTION_METHODS, CYCLE_TEST_RESULTS } from './log.js';
import { CYC } from './options.js';

export const NOTE_LENGTH = 500;
const HIDDEN = 'undisclosed';

/**
 * @typedef {object} Group
 * @property {string} key onde fica no registro do dia
 * @property {string} title
 * @property {boolean} single só uma opção vale
 * @property {[string, string][]} options
 *
 * @typedef {{ id: string, title: string, icon: string, groups: Group[] }} Topic
 */

/** @param {string} id @returns {any} */
const of = (id) => CYC.find((topic) => topic.id === id);
/** @returns {Group} */
const group = (key, title, options, single = true) => ({ key, title, single, options });
const whole = (id, title = '') => group(id, title, of(id).opts, Boolean(of(id).single));
/** @returns {Group[]} */
const divided = (id) =>
  of(id).subgroups.map(({ label, values }) =>
    group(
      id,
      label,
      values.map((value) => of(id).opts.find(([option]) => option === value)),
      false,
    ),
  );
/** @type {[string, string][]} */
const YES_NO = [
  ['yes', 'Sim'],
  ['no', 'Não'],
];
const visible = (options) => options.filter(([value]) => value !== HIDDEN);
const METHODS = visible(CYCLE_CONTRACEPTION_METHODS.map(({ id, label }) => [id, label]));
const RESULTS = visible(CYCLE_TEST_RESULTS);

/** @type {Topic[]} */
export const TOPICS = [
  {
    id: 'bleeding',
    title: 'Sangramento',
    icon: 'droplet',
    groups: [whole('flow', 'Fluxo'), whole('color', 'Cor'), whole('clots', 'Coágulos')],
  },
  { id: 'pain', title: 'Dor e corpo', icon: 'bandaid', groups: divided('pain') },
  { id: 'mood', title: 'Humor', icon: 'emoji-smile', groups: divided('mood') },
  { id: 'energy', title: 'Energia', icon: 'lightning-charge', groups: [whole('energy')] },
  { id: 'sleep', title: 'Sono', icon: 'moon-stars', groups: [whole('sleep')] },
  { id: 'digestion', title: 'Digestão e apetite', icon: 'cup-hot', groups: divided('digestion') },
  { id: 'skin', title: 'Pele e cabelo', icon: 'person', groups: divided('skin') },
  { id: 'discharge', title: 'Corrimento', icon: 'moisture', groups: [whole('discharge')] },
  { id: 'social', title: 'Vida social', icon: 'people', groups: [whole('social')] },
  {
    id: 'intimacy',
    title: 'Intimidade',
    icon: 'heart',
    groups: [
      group('sexualActivity', 'Relação', YES_NO),
      group('contraceptionMethods', 'Método', METHODS, false),
      group('libido', 'Libido', [
        ['high', 'Alta'],
        ['low', 'Baixa'],
      ]),
      group('masturbationActivity', 'Masturbação', YES_NO),
      group('orgasmOccurred', 'Orgasmo', YES_NO),
      group('sexToysUsed', 'Brinquedos', YES_NO),
    ],
  },
  {
    id: 'tests',
    title: 'Testes',
    icon: 'eyedropper',
    groups: [group('ovulationTestResult', 'Ovulação', RESULTS), group('pregnancyTestResult', 'Gravidez', RESULTS)],
  },
  {
    id: 'medication',
    title: 'Remédio',
    icon: 'capsule',
    groups: [
      group('medicationTaken', '', [
        ['yes', 'Tomei'],
        ['no', 'Não tomei'],
      ]),
    ],
  },
];

const FLAGS = new Set(['sexualActivity', 'masturbationActivity', 'orgasmOccurred', 'sexToysUsed', 'medicationTaken']);
const SINGLE = new Set(TOPICS.flatMap(({ groups }) => groups.filter(({ single }) => single).map(({ key }) => key)));

/** O que está marcado numa chave, sempre como lista de textos. */
export function chosenIn(log, key) {
  const value = log?.[key];
  if (value === undefined || value === null || value === '') return [];
  if (typeof value === 'boolean') return [value ? 'yes' : 'no'];
  return Array.isArray(value) ? value : [value];
}

/** "Cólica, Dor de cabeça". */
export const topicSummary = (log, { groups }) =>
  [
    ...new Set(
      groups.flatMap(({ key, options }) =>
        options.filter(([value]) => chosenIn(log, key).includes(value)).map(([, label]) => label),
      ),
    ),
  ].join(', ');

/** Quantos assuntos têm algo anotado no dia. */
export const loggedCount = (log) =>
  TOPICS.filter((topic) => topicSummary(log, topic)).length +
  Number(Boolean(log?.note)) +
  Number(Boolean(log?.weightKg));

/** Muda o registro de um dia. Dia sem nada anotado sai da conta. */
export function editDay(account, day, mutate) {
  const log = { ...account.cycleLog[day] };
  mutate(log);
  const isEmpty = !Object.entries(log).some(
    ([key, value]) => key !== 'sample' && value !== undefined && !(Array.isArray(value) && !value.length),
  );
  if (isEmpty) delete account.cycleLog[day];
  else account.cycleLog[day] = log;
}

/** Marca uma opção, ou desmarca a que já estava. */
export function toggleOption(account, day, key, value) {
  editDay(account, day, (log) => {
    const chosen = chosenIn(log, key);
    const isOn = chosen.includes(value);
    if (FLAGS.has(key)) log[key] = isOn ? undefined : value === 'yes';
    else if (SINGLE.has(key)) log[key] = isOn ? undefined : value;
    else if (key === 'contraceptionMethods' && !isOn && value === 'none') log[key] = ['none'];
    else {
      const others =
        key === 'contraceptionMethods' ? chosen.filter((other) => other !== 'none' && other !== HIDDEN) : chosen;
      log[key] = isOn ? chosen.filter((other) => other !== value) : [...others, value];
    }
    if (log[key] === undefined || log[key].length === 0) delete log[key];
    if (key === 'contraceptionMethods' && log[key]) log.sexualActivity = true;
    if (log.sexualActivity !== true) delete log.contraceptionMethods;
    if (log.orgasmOccurred !== true) delete log.orgasmCount;
  });
}

export function setNote(account, day, text) {
  const note = text.trim().slice(0, NOTE_LENGTH);
  editDay(account, day, (log) => {
    if (note) log.note = note;
    else delete log.note;
  });
}

/**
 * O peso mais recente vale também no perfil e na meta de água.
 * @returns {boolean} falso quando não é um peso em quilos
 */
export function setWeight(account, day, text) {
  const weightKg = text.trim() ? parseWaterWeightKg(text) : 0;
  if (weightKg === null) return false;
  editDay(account, day, (log) => {
    if (weightKg) log.weightKg = weightKg;
    else delete log.weightKg;
  });
  const latest = Object.keys(account.cycleLog)
    .filter((other) => account.cycleLog[other].weightKg)
    .sort()
    .at(-1);
  if (!latest || latest !== day) return true;
  const { profile } = account.settings;
  profile.weightKg = weightKg;
  applyWeightToWaterHabits(account.habits, weightKg, profile.age);
  return true;
}
