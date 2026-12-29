// A imagem do ano, para guardar ou mandar. Desenhada no aparelho, com as cores do tema que a pessoa usa.
import { dayTone } from '../ui/calendar.js';
import { MESES } from '../utils/dates.js';
import { downloadFile } from '../utils/download.js';
import { isNativeApp } from '../utils/platform.js';
import { yearFacts } from './screens/year-story.js';

const WIDTH = 1080;
const HEIGHT = 1350;
const EDGE = 84;
const TYPE = 'image/png';
const DISPLAY = '"Funnel Display Variable", system-ui, sans-serif';
const TEXT = '"Funnel Sans Variable", system-ui, sans-serif';

const GRID = { top: 300, row: 60, label: 88 };
const FACTS = { top: 1130, gap: 28 };

function halfSun(context, x, y, radius, color) {
  context.fillStyle = color;
  context.beginPath();
  context.arc(x, y, radius, Math.PI, 0);
  context.fill();
}

/** Quebra o texto na largura e devolve as linhas. */
function linesOf(context, text, width) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const longer = `${lines[lines.length - 1]} ${word}`.trim();
    if (context.measureText(longer).width <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/** @param {string} year @param {ReturnType<typeof import('../features/planning/year.js').yearStory>} story */
async function draw(year, story) {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: WIDTH, height: HEIGHT });
  const context = canvas.getContext('2d');
  const styles = getComputedStyle(document.documentElement);
  const color = (name) => styles.getPropertyValue(`--${name}`).trim();
  await Promise.all([document.fonts.load(`650 90px ${DISPLAY}`), document.fonts.load(`400 30px ${TEXT}`)]);

  const write = (text, x, y, font, tone) => {
    context.font = font;
    context.fillStyle = color(tone);
    context.fillText(text, x, y);
  };
  context.fillStyle = color('bg');
  context.fillRect(0, 0, WIDTH, HEIGHT);
  write(`Meu ${year}`, EDGE, 190, `650 92px ${DISPLAY}`, 'ink');

  context.font = `700 50px ${DISPLAY}`;
  const nameAt = WIDTH - EDGE - context.measureText('aurora').width;
  write('aurora', nameAt, 188, context.font, 'ink');
  [
    [40, 'logo-2'],
    [30, 'logo-1'],
    [20, 'logo-0'],
  ].forEach(([radius, tone]) => halfSun(context, nameAt - 58, 188, Number(radius), color(String(tone))));

  const step = (WIDTH - EDGE * 2 - GRID.label) / 31;
  story.days.forEach((days, month) => {
    const y = GRID.top + month * GRID.row;
    write(MESES[month], EDGE, y, `400 30px ${TEXT}`, 'muted');
    days.forEach((share, index) => {
      const tone = dayTone(share);
      halfSun(
        context,
        EDGE + GRID.label + step * (index + 0.5),
        y,
        step * 0.44,
        color(`sun-${tone ? 5 - tone : 'off'}`),
      );
    });
  });

  const facts = yearFacts(story);
  const column = (WIDTH - EDGE * 2 - FACTS.gap * (facts.length - 1)) / facts.length;
  facts.forEach(({ value, label }, index) => {
    const x = EDGE + index * (column + FACTS.gap);
    write(value, x, FACTS.top, `650 84px ${DISPLAY}`, 'ink');
    context.font = `400 32px ${TEXT}`;
    linesOf(context, label, column).forEach((line, row) =>
      write(line, x, FACTS.top + 52 + row * 40, `400 32px ${TEXT}`, 'muted'),
    );
  });
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('A imagem saiu vazia.'))), TYPE),
  );
}

/**
 * No celular, abre a janela de compartilhar, que tem "Salvar imagem". No computador, baixa.
 * @param {string} year @param {any} story
 * @returns {Promise<boolean>} falso quando a pessoa fecha essa janela
 */
export async function saveYearImage(year, story) {
  const blob = await draw(year, story);
  const name = `aurora-meu-${year}.png`;
  const files = [new File([blob], name, { type: TYPE })];
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  if (!isNativeApp() && isTouch && navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files });
      return true;
    } catch (error) {
      if (error.name === 'AbortError') return false;
      // O aparelho recusou a janela: baixa.
    }
  }
  return downloadFile(name, blob, TYPE);
}
