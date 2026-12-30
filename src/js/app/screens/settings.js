// Ajustes: a conta e um assunto por linha. O que está ligado aparece à direita.
import { THEMES } from '../../features/account/look.js';
import { photoOf } from '../../features/account/photo.js';
import { normalizeReminders } from '../../features/reminders/plan.js';
import { avatar } from '../../ui/avatar.js';
import { icon } from '../../ui/icons.js';
import { list, listRow } from '../../ui/lists.js';
import { h } from '../../utils/dom.js';
import { hrefOf, screenOf } from '../navigation.js';
import { areaHelpButton } from '../area-help.js';
import { settingRow } from './settings-page.js';

const subject = (id, value = '') => {
  const { title, icon: drawing } = screenOf(id);
  return settingRow({
    id,
    title,
    icon: drawing,
    trail: value ? h`<span class="row-value">${value}${icon('chevron-right')}</span>` : undefined,
  });
};

/** @param {import('../app.js').App} app */
export const settingsScreen = (app) => ({
  draw() {
    const { settings } = app.account;
    const { profile, look = {}, prefs, areas } = settings;
    const name = profile.preferredName || profile.name || 'Você';
    const theme = THEMES.find(({ value }) => value === (look.mode || 'light'));
    const isWarning = normalizeReminders(prefs.reminders).on && (!app.reminders || app.reminders.state() === 'on');
    return h`<div class="settings settings-home"><div class="page-title"><div class="title-help"><h1 tabindex="-1">Ajustes</h1>${areaHelpButton('ajustes')}</div></div>
      ${list([
        listRow({
          title: name,
          note: 'Nome, foto e conta',
          lead: avatar({ name, photo: photoOf(settings) }),
          href: hrefOf('perfil'),
        }),
        subject('acessibilidade', theme?.title),
        subject('partes'),
        areas.finances && subject('categorias'),
        subject('lembretes', isWarning ? 'Ligados' : 'Desligados'),
        subject('dados'),
        subject('ajuda'),
      ])}</div>`;
  },
  actions: {},
});
