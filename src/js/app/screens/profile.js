// Perfil: nome, foto, o que a pessoa contou de si e a conta.
import { photoOf, readPhoto, setPhoto } from '../../features/account/photo.js';
import { GENDERS, WEIGHT_LIMITS, readWeight, setAbout } from '../../features/account/about.js';
import { avatar } from '../../ui/avatar.js';
import { chip, option } from '../../ui/controls.js';
import { field, textInput } from '../../ui/fields.js';
import { block, list } from '../../ui/lists.js';
import { h } from '../../utils/dom.js';
import { hrefOf } from '../navigation.js';
import { openEmailSheet } from '../sheets/email.js';
import { askInSheet } from '../sheet.js';
import { hueColor, settingRow, settingsPage } from './settings-page.js';

const NAME_LENGTH = 50;
const ENTRY = { google: 'Entra com o Google', apple: 'Entra com a Apple', email: 'Entra com senha ou código' };

/** @param {import('../app.js').App} app */
export function profileScreen(app) {
  let opened = '';
  let weightProblem = '';

  const genderRow = (sex) =>
    option({
      title: 'Gênero',
      value: GENDERS.find(({ value }) => value === sex)?.title || '',
      icon: 'person',
      color: hueColor('purple'),
      open: opened === 'sex',
      data: { action: 'open-row', id: 'sex' },
      content: h`<div class="chips" role="group" aria-label="Gênero">${GENDERS.map(({ value, title }) =>
        chip({ title, selected: value === sex, data: { action: 'sex', value } }),
      )}</div>`,
    });

  const weightRow = (weightKg) =>
    option({
      title: 'Peso',
      value: weightKg ? `${String(weightKg).replace('.', ',')} kg` : '',
      icon: 'heart-pulse',
      color: hueColor('teal'),
      open: opened === 'weight',
      data: { action: 'open-row', id: 'weight' },
      content: h`<label class="unit-field">${textInput('weight', {
        name: 'weight',
        value: weightKg ? String(weightKg).replace('.', ',') : '',
        inputmode: 'decimal',
        maxlength: 5,
        autocomplete: 'off',
        'aria-label': 'Peso em quilos',
      })}<span aria-hidden="true">kg</span></label><p class="${weightProblem ? 'field-error' : 'form-text'}">${
        weightProblem || 'Serve só para sugerir a meta de água. Deixe em branco para tirar.'
      }</p>`,
    });

  return {
    draw() {
      const { settings } = app.account;
      const { profile } = settings;
      const name = profile.preferredName || profile.name || '';
      const photo = photoOf(settings);
      return settingsPage(
        'Perfil',
        h`<div class="profile-photo">${avatar({ name: name || 'Você', photo, isLarge: true })}
          <label class="btn btn-light">${photo ? 'Trocar foto' : 'Pôr uma foto'}<input class="visually-hidden" type="file" name="photo" accept="image/*"></label>
          ${photo && h`<button class="btn btn-link" type="button" data-action="no-photo">Tirar</button>`}</div>
          ${field('profile-name', 'Nome', textInput('profile-name', { name: 'name', value: name, maxlength: NAME_LENGTH, autocomplete: 'given-name' }))}
          <div class="settings-group">${block('Sobre você', h`${genderRow(profile.sex)}${weightRow(profile.weightKg)}`)}
          ${block(
            'Conta',
            list([
              settingRow({
                title: app.service.email,
                note: ENTRY[app.service.provider] || ENTRY.email,
                icon: 'envelope',
                hue: 'blue',
                data: { action: 'email' },
              }),
              settingRow({ title: 'Sair da conta', icon: 'door-open', hue: 'orange', data: { action: 'leave' } }),
              settingRow({
                title: 'Sair de todos os aparelhos',
                note: 'Se perdeu o celular ou usou um que não é seu',
                icon: 'phone',
                hue: 'purple',
                data: { action: 'leave-everywhere' },
              }),
              settingRow({
                title: 'Apagar conta',
                note: 'Apaga tudo, sem volta',
                icon: 'trash3',
                danger: true,
                href: hrefOf('apagar'),
              }),
            ]),
          )}</div>`,
      );
    },
    onShow() {
      opened = '';
      weightProblem = '';
    },
    actions: {
      'open-row'({ id }) {
        opened = opened === id ? '' : id;
        app.draw();
      },
      sex({ value }) {
        app.change((draft) => setAbout(draft, { sex: draft.settings.profile.sex === value ? '' : value }));
        app.draw();
      },
      'no-photo'() {
        const undo = app.change((draft) => setPhoto(draft, ''));
        app.draw();
        app.say('Foto tirada', undo);
      },
      email: () => openEmailSheet(app),
      leave: () => app.leave(),
      async 'leave-everywhere'() {
        const answer = await askInSheet({
          label: 'Conta',
          title: 'Sair de todos os aparelhos?',
          text: 'Este também sai. Para voltar, é só entrar de novo.',
          options: [
            { value: 'yes', title: 'Sair de todos', kind: 'primary' },
            { value: '', title: 'Voltar' },
          ],
        });
        if (answer) app.leave({ everywhere: true });
      },
    },
    changes: {
      name(input) {
        const name = input.value.replace(/\s+/g, ' ').trim();
        const { profile } = app.account.settings;
        if (!name) return void (input.value = profile.preferredName || profile.name || '');
        app.change((draft) => {
          Object.assign(draft.settings.profile, { preferredName: name, name });
        });
        app.draw();
      },
      weight(input) {
        const weight = readWeight(input.value);
        weightProblem =
          weight === undefined ? `Confira o peso, em quilos. De ${WEIGHT_LIMITS.min} a ${WEIGHT_LIMITS.max}.` : '';
        if (weight !== undefined) app.change((draft) => setAbout(draft, { weightKg: weight }));
        app.draw();
      },
      async photo(input) {
        const [file] = input.files;
        input.value = '';
        if (!file) return;
        try {
          const photo = await readPhoto(file);
          const undo = app.change((draft) => setPhoto(draft, photo));
          app.draw();
          app.say('Foto trocada', undo);
        } catch (error) {
          app.say(error instanceof TypeError ? error.message : 'Não deu para usar essa foto. Escolha outra.');
        }
      },
    },
  };
}
