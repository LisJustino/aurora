import { finishOnboard } from './actions.js';
import { ONBOARDING_AREAS } from './onboarding.js';
import { render } from './render.js';
import { ui } from './state.js';

export const ONBOARDING_ACTIONS = {
  'ob-theme': (el) => {
    ui.dlg.d.theme = el.dataset.v;
    render();
  },
  'ob-next': () => {
    ui.dlg.d.step = 1;
    render();
  },
  'ob-back': () => {
    ui.dlg.d.step = 0;
    render();
  },
  'ob-area': (el) => {
    const area = el.dataset.v;
    if (!ONBOARDING_AREAS.some((item) => item.id === area)) return;
    ui.dlg.d.areas[area] = !ui.dlg.d.areas[area];
    render();
  },
  'ob-skip': () => finishOnboard(true),
  'ob-finish': () => finishOnboard(),
};
