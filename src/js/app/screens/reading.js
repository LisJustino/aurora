// Aparência: o tema, o texto, a cor, o movimento e a semana. A lista de leitura também aparece na folha da tela de entrada.
import {
  isChosen,
  READING,
  setLook,
  TEXT_SIZES,
  textSizeOf,
  THEMES,
  toggleChoice,
} from '../../features/account/look.js';
import { segmented } from '../../ui/controls.js';
import { block, list } from '../../ui/lists.js';
import { h, raw } from '../../utils/dom.js';
import { settingRow, settingsPage, toggleRow } from './settings-page.js';

const BASE_SIZE = 16;

const sizes = (current) =>
  h`<div class="segmented is-sizes" role="group" aria-label="Tamanho do texto">${TEXT_SIZES.map(
    ({ title, scale }) =>
      h`<button type="button" aria-pressed="${String(scale === current)}" aria-label="${title}" data-action="text-size"
        data-value="${scale}"><span aria-hidden="true" style="${raw(`font-size:${scale * BASE_SIZE}px`)}">A</span></button>`,
  )}</div>`;

/** @param {any} settings @param {(choice: any) => boolean} [fits] */
export const readingChoices = (settings, fits = () => true) =>
  READING.map(({ title, choices }) => {
    const shown = choices.filter(fits);
    return (
      shown.length > 0 &&
      block(
        title,
        h`${title === 'Texto' && sizes(textSizeOf(settings.look))}${shown.map((choice) =>
          toggleRow({ ...choice, checked: isChosen(settings, choice) }),
        )}`,
      )
    );
  });

/** @param {import('../app.js').App} app */
export const readingScreen = (app) => ({
  draw() {
    const { settings } = app.account;
    const { mode = 'light', weekStart } = settings.look || {};
    return settingsPage(
      'Aparência',
      h`${block(
        'Tema',
        segmented(
          'Tema',
          THEMES.map(({ value, title }) => ({ title, selected: value === mode, data: { action: 'theme', value } })),
        ),
      )}${readingChoices(settings)}${block(
        'A semana começa',
        segmented('Primeiro dia da semana', [
          { title: 'Domingo', selected: weekStart === 0, data: { action: 'week-start', value: 0 } },
          { title: 'Segunda', selected: weekStart !== 0, data: { action: 'week-start', value: 1 } },
        ]),
      )}
        <p class="muted">O aurora também segue o seu aparelho: tema escuro, contraste e menos movimento.</p>${list([
          settingRow({
            icon: 'chat-square-text',
            title: 'Algo ficou difícil de usar?',
            note: 'Conte para a gente arrumar',
            id: 'ajuda',
          }),
        ])}`,
    );
  },
  actions: {
    theme({ value }) {
      app.change((draft) => setLook(draft, { mode: value }));
      app.draw();
    },
    'week-start'({ value }) {
      app.change((draft) => setLook(draft, { weekStart: Number(value) }));
      app.draw();
    },
    'text-size'({ value }) {
      app.change((draft) => setLook(draft, { textScale: Number(value) }));
      app.draw();
    },
    toggle({ value }) {
      app.change((draft) => toggleChoice(draft, value));
      app.draw();
    },
  },
});
