// Ajustes: a conta, o tema e o caminho para o resto.
import { areasOf } from '../../features/account/areas.js';
import { choiceCount, setLook, THEMES } from '../../features/account/look.js';
import { photoOf } from '../../features/account/photo.js';
import { joinWords, plural } from '../../features/day/labels.js';
import { hasNews } from '../../features/latest-news.js';
import { normalizeReminders } from '../../features/reminders/plan.js';
import { trashItems } from '../../features/trash/restore.js';
import { canInstall } from '../../services/pwa-install.js';
import { avatar } from '../../ui/avatar.js';
import { segmented, switchRow } from '../../ui/controls.js';
import { block, list, listRow } from '../../ui/lists.js';
import { h } from '../../utils/dom.js';
import { hrefOf } from '../navigation.js';
import { areaHelpButton } from '../area-help.js';
import { openInstallSheet } from '../sheets/install.js';
import { hueColor, settingRow } from './settings-page.js';

const OPENING = { on: 'Ligados', off: 'Desligados' };

function partsNote(settings) {
  const names = areasOf(settings).flatMap(({ isOn, title }) => (isOn ? [title] : []));
  return names.length ? joinWords(names) : 'Só o seu dia e o Planejar';
}

/** @param {import('../app.js').App} app */
export function settingsScreen(app) {
  function reminderNote(prefs) {
    const isOn = normalizeReminders(prefs.reminders).on && (!app.reminders || app.reminders.state() === 'on');
    return OPENING[isOn ? 'on' : 'off'];
  }

  async function setLock(isOn) {
    try {
      await (isOn ? app.lock.turnOn() : app.lock.turnOff());
      app.say(isOn ? 'O app vai pedir para desbloquear' : 'Bloqueio desligado');
    } catch (error) {
      console.warn('aurora: o bloqueio não mudou.', error);
      app.say('Não deu para confirmar neste aparelho.');
    }
    app.draw();
  }

  return {
    draw() {
      const { account } = app;
      const { settings } = account;
      const { profile, look = {}, prefs } = settings;
      const name = profile.preferredName || profile.name || 'Você';
      const choices = choiceCount(settings);
      const kept = trashItems(account, { now: new Date(), hasCycle: app.hasCycle }).length;
      return h`<div class="settings settings-home"><div class="page-title"><div class="title-help"><h1 tabindex="-1">Ajustes</h1>${areaHelpButton('ajustes')}</div></div>
        ${list([
          listRow({
            title: name,
            note: 'Nome, foto e conta',
            lead: avatar({ name, photo: photoOf(settings) }),
            href: hrefOf('perfil'),
          }),
        ])}
        <div>${block(
          'Aparência',
          h`${segmented(
            'Tema',
            THEMES.map(({ value, title }) => ({
              title,
              selected: value === (look.mode || 'light'),
              data: { action: 'theme', value },
            })),
          )}${list([
            settingRow({
              id: 'acessibilidade',
              icon: 'universal-access',
              hue: 'purple',
              title: 'Texto, contraste e movimento',
              note: choices > 0 && plural(choices, 'ajuste ligado', 'ajustes ligados'),
            }),
          ])}`,
        )}
        ${block(
          'Organização',
          list([
            settingRow({ id: 'partes', icon: 'eye', hue: 'orange', title: 'O que aparece', note: partsNote(settings) }),
            settingRow({
              id: 'preferencias',
              icon: 'sliders',
              hue: 'teal',
              title: 'Preferências',
              note: 'Semana e valores',
            }),
            settings.areas.finances &&
              settingRow({
                id: 'categorias',
                icon: 'tag',
                hue: 'pink',
                title: 'Categorias',
                note: 'Nomes, cores e limites',
              }),
            settingRow({ id: 'lembretes', icon: 'bell', hue: 'yellow', title: 'Lembretes', note: reminderNote(prefs) }),
            settingRow({
              id: 'agenda',
              icon: 'calendar3',
              hue: 'blue',
              title: 'Agenda Google',
              note: 'Seus compromissos no mesmo dia',
            }),
          ]),
        )}
        ${block(
          'Aparelho e dados',
          h`${list([
            canInstall() &&
              settingRow({
                icon: 'phone',
                hue: 'green',
                title: 'Colocar na tela de início',
                note: 'Abre como um aplicativo',
                data: { action: 'install' },
              }),
            settingRow({
              id: 'dados',
              icon: 'cloud-arrow-down',
              hue: 'blue',
              title: 'Baixar ou restaurar',
              note: 'Uma cópia dos seus dados',
            }),
            settingRow({
              id: 'lixeira',
              icon: 'trash3',
              title: 'Lixeira',
              note: kept ? plural(kept, 'item', 'itens') : 'Vazia',
            }),
          ])}${
            app.lock &&
            switchRow({
              title: 'Bloquear o app',
              note: 'Pede Face ID, digital ou a senha da tela',
              icon: 'lock',
              color: hueColor('purple'),
              checked: app.lock.isOn(),
              data: { action: 'lock' },
            })
          }`,
        )}
        ${block(
          'Ajuda',
          list([
            settingRow({
              id: 'novidades',
              icon: 'party-popper',
              hue: 'orange',
              title: 'Novidades',
              note: hasNews(settings) && 'Tem coisa nova',
            }),
            settingRow({
              id: 'ajuda',
              icon: 'chat-dots',
              hue: 'green',
              title: 'Ajuda e sugestões',
              note: 'Contato, termos e apoio',
            }),
          ]),
        )}</div></div>`;
    },
    actions: {
      theme({ value }) {
        app.change((draft) => setLook(draft, { mode: value }));
        app.draw();
      },
      install: () => openInstallSheet(app),
      lock: (_data, input) => void setLock(/** @type {HTMLInputElement} */ (input).checked),
    },
  };
}
