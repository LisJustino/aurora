// @ts-check
// Aparência e leitura. Cada escolha é uma chave de `settings.look` ou de `settings.prefs`.

export const TEXT_SIZES = [
  { title: 'Normal', scale: 1 },
  { title: 'Grande', scale: 1.2 },
  { title: 'Maior', scale: 1.4 },
  { title: 'Máximo', scale: 1.65 },
];
/** O valor vazio é o café, a cor de sempre. */
export const COLORS = [
  { value: '', title: 'Café', paint: 'coffee' },
  { value: 'pink', title: 'Rosa', paint: 'pink' },
  { value: 'purple', title: 'Lilás', paint: 'purple' },
  { value: 'green', title: 'Verde', paint: 'green' },
  { value: 'blue', title: 'Azul', paint: 'blue' },
];
export const THEMES = [
  { value: 'auto', title: 'Automático' },
  { value: 'light', title: 'Claro' },
  { value: 'dark', title: 'Escuro' },
];

/** @typedef {{ key: string, title: string, note?: string, icon: string, in: 'look' | 'prefs', startsOn?: boolean }} Choice */
/** @type {{ title: string, choices: Choice[] }[]} */
export const READING = [
  {
    title: 'Texto',
    choices: [
      {
        key: 'readableFont',
        in: 'look',
        icon: 'fonts',
        title: 'Letra mais legível',
        note: 'Formas bem diferentes entre si, boa para baixa visão',
      },
      {
        key: 'wideSpacing',
        in: 'look',
        icon: 'body-text',
        title: 'Mais espaço no texto',
        note: 'Entre linhas, letras e palavras',
      },
    ],
  },
  {
    title: 'Cor',
    choices: [
      {
        key: 'contrast',
        in: 'look',
        icon: 'circle-half',
        title: 'Mais contraste',
        note: 'Textos, linhas e foco mais fortes',
      },
      { key: 'underlineLinks', in: 'look', icon: 'link-45deg', title: 'Sublinhar links' },
    ],
  },
  {
    title: 'Movimento e tempo',
    choices: [
      { key: 'reduceMotion', in: 'look', icon: 'wind', title: 'Menos movimento', note: 'O sol muda sem animação' },
      {
        key: 'slowNotices',
        in: 'prefs',
        icon: 'hourglass-split',
        title: 'Avisos sem pressa',
        note: 'Ficam na tela até você fechar',
      },
      { key: 'vibrationEnabled', in: 'prefs', icon: 'phone-vibrate', title: 'Vibrar ao resolver', startsOn: true },
    ],
  },
  {
    title: 'Atenção',
    choices: [
      {
        key: 'oneAtATime',
        in: 'prefs',
        icon: 'bullseye',
        title: 'Uma coisa de cada vez',
        note: 'Hoje mostra só o próximo passo',
      },
    ],
  },
];
const CHOICES = READING.flatMap(({ choices }) => choices);

/** @param {any} settings @param {Choice} choice */
export const isChosen = (settings, { key, in: place, startsOn = false }) => settings[place]?.[key] ?? startsOn;

export function toggleChoice({ settings }, key) {
  const choice = CHOICES.find((other) => other.key === key);
  if (choice) settings[choice.in] = { ...settings[choice.in], [key]: !isChosen(settings, choice) };
}

export function setLook({ settings }, change) {
  settings.look = { ...settings.look, ...change };
}

/** A mais próxima do que está guardado: o app anterior tinha uma régua. */
export const textSizeOf = ({ textScale = 1 } = {}) =>
  TEXT_SIZES.reduce((best, size) => (Math.abs(size.scale - textScale) < Math.abs(best.scale - textScale) ? size : best))
    .scale;

export const choiceCount = (settings) =>
  CHOICES.filter((choice) => isChosen(settings, choice) !== Boolean(choice.startsOn)).length +
  Number(textSizeOf(settings.look) !== 1);
