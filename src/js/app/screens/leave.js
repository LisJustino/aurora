// Apagar a conta em três passos: o motivo, a cópia e a palavra que confirma.
import { isLeaveWord, LEAVE_REASONS } from '../../features/account/leaving.js';
import { isConnectionError, OFFLINE_MESSAGE } from '../../services/account-errors.js';
import { choice } from '../../ui/controls.js';
import { field, textInput } from '../../ui/fields.js';
import { duo } from '../../ui/icons.js';
import { list } from '../../ui/lists.js';
import { $, h } from '../../utils/dom.js';
import { downloadEverything } from '../export-files.js';
import { hrefOf } from '../navigation.js';

import { settingRow, smallButton } from './settings-page.js';
import { stepFromLocation, stepHref, stepScreen } from './steps.js';

const ID = 'apagar';
const STEPS = 3;
const GONE = [
  ['person', 'Seu nome, e-mail e foto'],
  ['clipboard-check', 'Tudo o que você registrou'],
  ['people', 'As listas que você compartilhou'],
];

/** @param {import('../app.js').App} app */
export function leaveScreen(app) {
  let reason = '';
  let hasCopy = false;
  let problem = '';
  let isBusy = false;

  const steps = [
    {
      title: h`Por que você<br>quer sair?`,
      button: () => 'Continuar',
      content: () => h`<p class="lead">Só se quiser contar. Guardamos o motivo sem nada que mostre quem saiu.</p>
        <div role="radiogroup" aria-label="Motivo">${LEAVE_REASONS.map(({ value, title }) =>
          choice({ type: 'radio', name: 'reason', value, title, checked: value === reason, slim: true }),
        )}</div>`,
    },
    {
      title: h`Quer levar<br>uma cópia?`,
      button: () => (hasCopy ? 'Continuar' : 'Continuar sem baixar'),
      content: () =>
        h`<p class="lead">Depois de apagar, não dá para recuperar nada.</p>${list([
          settingRow({
            title: 'Tudo em um arquivo',
            note: hasCopy ? 'Baixado' : 'Planilhas e um backup, num .zip',
            icon: 'cloud-arrow-down',
            trail: smallButton(hasCopy ? 'Baixar de novo' : 'Baixar', { action: 'copy', value: '' }),
          }),
        ])}`,
    },
    {
      title: h`Apagar<br>tudo?`,
      button: () => (isBusy ? 'Apagando…' : 'Apagar conta e dados'),
      content: () => h`<ul class="icon-list">${GONE.map(([icon, text]) => h`<li>${duo(icon)}${text}</li>`)}</ul>
        ${field(
          'leave-word',
          'Digite APAGAR para confirmar',
          textInput('leave-word', {
            name: 'word',
            maxlength: 12,
            autocomplete: 'off',
            autocapitalize: 'characters',
            spellcheck: 'false',
          }),
        )}<p class="field-error" role="alert">${problem}</p>`,
    },
  ];

  async function finish() {
    if (isBusy) return;
    problem = isLeaveWord($('#leave-word').value) ? '' : 'A palavra é APAGAR.';
    if (problem) {
      app.draw();
      return $('#leave-word').focus();
    }
    isBusy = true;
    app.draw();
    try {
      await app.service.deleteAccount(reason);
    } catch (error) {
      console.error('aurora: a conta não foi apagada.', error);
      problem = isConnectionError(error)
        ? OFFLINE_MESSAGE
        : 'Não deu para apagar agora. Nada mudou na sua conta. Tente de novo.';
      isBusy = false;
      app.draw();
    }
  }

  return {
    isWhole: true,
    onShow() {
      if (stepFromLocation(STEPS) === 1) [reason, hasCopy] = ['', false];
      problem = '';
    },
    draw() {
      const step = stepFromLocation(STEPS);
      const { title, content, button } = steps[step - 1];
      return stepScreen({
        label: 'Apagar conta',
        title,
        step,
        total: STEPS,
        back: step > 1 ? stepHref(ID, step - 1) : hrefOf('perfil'),
        content: content(),
        button: button(),
        isSetting: true,
      });
    },
    changes: {
      reason({ value }) {
        reason = value;
      },
    },
    actions: {
      async copy() {
        hasCopy = (await downloadEverything(app)) || hasCopy;
        app.draw();
      },
    },
    submit() {
      const step = stepFromLocation(STEPS);
      if (step === STEPS) finish();
      else app.openPath(stepHref(ID, step + 1));
    },
  };
}
