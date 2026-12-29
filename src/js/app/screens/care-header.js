import { isAreaOn } from '../../features/cycle/access.js';
import { screenOf } from '../navigation.js';
import { areaHeader } from './area-title.js';

/** O alto de Cuidados. @param {string} current @param {{ areas: any, profile: any, prefs: any }} settings */
export const careHeader = (current, { areas, profile, prefs }) =>
  areaHeader({
    area: 'Cuidados',
    current,
    pages: ['habitos', 'diario', 'ciclo'].filter((id) => {
      const { area } = screenOf(id);
      return id === current || !area || isAreaOn(areas, area, profile);
    }),
    prefs,
  });
