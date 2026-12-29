// Um dia do mês, na tela larga: o que há nele, para marcar, abrir ou adicionar.
import { h } from '../../utils/dom.js';
import { sheetHead, withBack } from '../sheet.js';

const IN_PLACE = ['toggle', 'add', 'step', 'later', 'all-later'];

/**
 * @param {import('../app.js').App} app
 * @param {{ title: () => string, draw: () => any, actions?: Record<string, () => void> }} day
 */
export function openDaySheet(app, day) {
  const open = () => openDaySheet(app, day);
  const leaveTo = async (next) => {
    await sheet.close();
    withBack(open, next);
  };
  const sheet = app.openSheet({
    draw: () => h`${sheetHead('Calendário', 'muted')}<h2 id="sheet-title">${day.title()}</h2>${day.draw()}
      <div class="actions block-actions"><button class="btn btn-light" type="button" data-action="add-here">Adicionar neste dia</button></div>`,
    actions: {
      ...Object.fromEntries(IN_PLACE.map((name) => [name, (data) => app.act(name, data)])),
      ...day.actions,
      open: ({ key }) => leaveTo(() => app.openItem(key)),
      'add-here': () => leaveTo(() => app.act('open-add', {})),
    },
  });
}
