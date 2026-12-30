import { setLook } from '../../features/account/look.js';
import { segmented } from '../../ui/controls.js';
import { block } from '../../ui/lists.js';
import { h } from '../../utils/dom.js';
import { settingsPage, toggleRow } from './settings-page.js';

/** @param {import('../app.js').App} app */
export const preferencesScreen = (app) => ({
  draw() {
    const { look, prefs } = app.account.settings;
    const startsOnSunday = look?.weekStart === 0;
    return settingsPage(
      'Preferências',
      h`${block(
        'A semana começa',
        segmented('Primeiro dia da semana', [
          { title: 'Domingo', selected: startsOnSunday, data: { action: 'week-start', value: 0 } },
          { title: 'Segunda', selected: !startsOnSunday, data: { action: 'week-start', value: 1 } },
        ]),
      )}${block(
        'Privacidade',
        toggleRow({
          title: 'Esconder valores',
          note: 'Os números de Finanças ficam borrados',
          icon: 'eye-slash',
          hue: 'blue',
          checked: prefs.financeValuesHidden === true,
          key: 'values',
        }),
      )}`,
    );
  },
  actions: {
    'week-start'({ value }) {
      app.change((draft) => setLook(draft, { weekStart: Number(value) }));
      app.draw();
    },
    toggle(_data, input) {
      const isHidden = /** @type {HTMLInputElement} */ (input).checked;
      app.change(({ settings }) => {
        settings.prefs.financeValuesHidden = isHidden;
      });
      app.draw();
    },
  },
});
