// @ts-check
import { CYCLE_GOALS } from './goal.js';

const ICONS = {
  track: 'droplet',
  conceive: 'calendar-heart',
  pregnant: 'balloon-heart',
  perimenopause: 'thermometer-half',
};

export const GOALS = CYCLE_GOALS.map(({ id, label, hint }) => ({ id, title: label, note: hint, icon: ICONS[id] }));
export const goalText = (kind) => GOALS.find(({ id }) => id === kind) || GOALS[0];
