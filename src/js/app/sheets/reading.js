import { setLook, THEMES, toggleChoice } from '../../features/account/look.js';
import { segmented } from '../../ui/controls.js';
import { block } from '../../ui/lists.js';
import { h } from '../../utils/dom.js';
import { readDeviceLook, saveDeviceLook } from '../device-look.js';
import { readingChoices } from '../screens/reading.js';
import { openSheet, sheetHead } from '../sheet.js';

const savedMode = () => {
  try {
    return localStorage.getItem('aurora.theme-mode') || 'light';
  } catch {
    return 'light';
  }
};

/** As opções de leitura que valem antes de entrar na conta. */
export function openReadingSheet() {
  const draft = { settings: { look: readDeviceLook(), prefs: {} } };
  const change = (mutate) => {
    mutate();
    saveDeviceLook(draft.settings.look);
    sheet.redraw();
  };
  const sheet = openSheet({
    draw: () => h`${sheetHead('Neste aparelho', 'muted')}<h2 id="sheet-title">Acessibilidade</h2>
      <div class="settings">${block(
        'Tema',
        segmented(
          'Tema',
          THEMES.map(({ value, title }) => ({
            title,
            selected: value === (draft.settings.look.mode || savedMode()),
            data: { action: 'theme', value },
          })),
        ),
      )}${readingChoices(draft.settings, (choice) => choice.in === 'look')}</div>`,
    actions: {
      theme: ({ value }) => change(() => setLook(draft, { mode: value })),
      'text-size': ({ value }) => change(() => setLook(draft, { textScale: Number(value) })),
      toggle: ({ value }) => change(() => toggleChoice(draft, value)),
    },
  });
}
