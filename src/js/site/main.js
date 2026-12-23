// A página inicial já vem pronta do build. Aqui o exemplo ganha vida.
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import '@fontsource-variable/funnel-display/wght.css';
import '@fontsource-variable/funnel-sans/wght.css';
import '../../css/app.scss';
import '../../css/site.scss';
import { useDeviceLook } from '../app/device-look.js';
import { openReadingSheet } from '../app/sheets/reading.js';
import { slide } from '../app/slide.js';
import { registerWorker } from '../app/worker.js';
import { $ } from '../utils/dom.js';
import { patch } from '../utils/patch.js';
import { demoDay, demoView } from './demo.js';

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const isCalm = () => calm.matches || document.documentElement.dataset.motion === 'reduce';

let items = demoDay();
let doneOpen = false;

function draw(fresh = false) {
  const update = () => patch($('#demo'), demoView(items, { doneOpen, fresh }));
  if (isCalm()) update();
  else slide(update);
}

const actions = {
  reading: openReadingSheet,
  toggle({ key }) {
    const { done } = items.find((item) => item.key === key);
    items = items.map((item) => (item.key === key ? { ...item, done: !done } : item));
    draw(!done);
  },
  later({ key }) {
    items = items.filter((item) => item.key !== key);
    draw();
  },
  'done-group'() {
    doneOpen = !doneOpen;
    draw();
  },
  restart() {
    items = demoDay();
    doneOpen = false;
    draw();
  },
};

useDeviceLook();
document.addEventListener('click', ({ target }) => {
  const button = target.closest('#app [data-action]');
  if (button) actions[button.dataset.action]?.(button.dataset);
});
registerWorker();
