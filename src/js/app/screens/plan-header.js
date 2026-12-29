import { areaHeader } from './area-title.js';

/** O alto de Planejar. @param {string} current @param {any} detail o período @param {any} prefs */
export const planHeader = (current, detail, prefs) =>
  areaHeader({ area: 'Planejar', current, pages: ['calendario', 'listas', 'ano'], prefs, detail });
