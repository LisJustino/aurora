// @ts-check
// Desenhos das telas vazias. Cada um tem o sol da marca e uma coisa da área.
import { raw } from '../utils/dom.js';
import { sunBands } from './sun.js';

const sunAt = (x, bottom, size) =>
  `<g transform="translate(${x} ${bottom - 60 * size}) scale(${size})">${sunBands(6, 6)}</g>`;
const drawing = (content) => raw(`<svg class="drawing" viewBox="0 0 200 124" aria-hidden="true">${content}</svg>`);

export const DRAWINGS = {
  diary: drawing(`${sunAt(64, 92, 0.6)}
    <path class="hill" d="M100 88C84 76 58 74 34 80V112C58 106 84 108 100 118C116 108 142 106 166 112V80C142 74 116 76 100 88Z"/>
    <path class="sky-line" d="M100 88V118M48 88q20-3 38 4M48 97q20-3 38 4M114 92q18-7 38-4M114 101q12-5 24-4M150 104l-3 7l6-4"/>
    <path class="roof" d="M150 104L172 66"/>`),
  lists: drawing(`${sunAt(40, 112, 0.72)}
    <path class="sky-line" d="M16 112H184M112 60C106 44 110 32 120 24C126 36 126 48 121 60M121 60C124 46 132 38 143 36C143 48 136 56 129 60M140 60V40a6 6 0 0 1 12 0V60"/>
    <path class="hill" d="M98 58H160L166 112H92Z"/><path class="roof" d="M116 70a13 13 0 0 0 26 0"/>`),
  habits: drawing(`${sunAt(28, 112, 1.2)}<path class="sky-line" d="M12 112H188"/><path class="roof" d="M100 84V44"/>
    <path class="hill" d="M100 62C84 62 76 52 76 40C92 40 100 48 100 62Z"/>
    <path class="hill" d="M100 50C100 34 110 26 126 26C126 42 116 50 100 50Z"/>
    <path class="hill" d="M80 84H120L114 112H86Z"/><path class="hill" d="M76 78H124V87H76Z"/>`),
};
