// Agenda Google: conectar uma conta e escolher os calendários que entram no dia.
import { toggleRow, settingsPage } from './settings-page.js';
import { googleMark } from '../../ui/icons.js';
import { block, emptyState } from '../../ui/lists.js';
import { h, raw } from '../../utils/dom.js';
import { askInSheet } from '../sheet.js';

const FAILED = 'As agendas não abriram. Confira a internet e tente de novo.';

/** @param {import('../app.js').App} app */
export function googleAgendaScreen(app) {
  const { calendars } = app.service;
  /** @type {any[] | null} */
  let accounts = null;
  let problem = '';
  let isBusy = false;

  async function load() {
    try {
      accounts = await calendars.list();
      problem = '';
    } catch (error) {
      console.error('aurora: as agendas conectadas não foram lidas.', error);
      problem = FAILED;
    }
    app.draw();
  }

  async function run(work, message) {
    if (isBusy) return;
    isBusy = true;
    app.draw();
    try {
      await work();
      accounts = await calendars.list();
      app.agenda.reload();
      app.say(message);
    } catch (error) {
      console.error('aurora: a agenda não foi mudada.', error);
      app.say(error?.message || FAILED);
    }
    isBusy = false;
    app.draw();
  }

  const connectButton = (title, kind = 'primary') =>
    h`<button class="btn btn-${kind}" type="button" data-action="connect"${(isBusy || !calendars.isReady()) && raw(' disabled')}>${googleMark}${title}</button>`;

  const accountBlock = ({ id, email, calendars: own, hasFailed }) =>
    block(
      email || 'Conta do Google',
      h`${hasFailed && h`<p class="field-error" role="alert">O Google não deixou ler esta conta. Desconecte e conecte de novo.</p>`}
        ${own.map(({ id: calendar, name, isOn }) =>
          toggleRow({
            title: name,
            icon: 'calendar3',
            hue: 'blue',
            checked: isOn,
            action: 'calendar',
            key: `${id} ${calendar}`,
          }),
        )}<div class="actions block-actions"><button class="btn btn-light btn-sm" type="button" data-action="disconnect" data-id="${id}">Desconectar</button></div>`,
    );

  function content() {
    if (problem)
      return h`<p class="lead" role="alert">${problem}</p><div class="actions"><button class="btn btn-light" type="button" data-action="again">Tentar de novo</button></div>`;
    if (!accounts) return h`<p class="muted" role="status">Buscando as suas agendas…</p>`;
    if (!accounts.length)
      return emptyState({
        icon: 'calendar3',
        title: 'Seus compromissos no mesmo dia',
        text: 'O aurora lê a sua agenda e nunca muda nada nela.',
        actions: connectButton('Conectar'),
      });
    return h`${accounts.map(accountBlock)}<p class="muted">O aurora só lê. Marcar aqui não muda a sua agenda.</p>
      <div class="actions block-actions">${connectButton('Conectar outra conta', 'light')}</div>`;
  }

  return {
    onShow() {
      load();
      calendars
        .prepare()
        .then(() => app.draw())
        .catch((error) => console.warn('aurora: a janela do Google não foi preparada.', error));
    },
    draw: () => settingsPage('Agenda Google', content()),
    actions: {
      again: load,
      connect: () => run(() => calendars.connect(), 'Agenda conectada'),
      calendar({ value }) {
        const [id, ...rest] = value.split(' ');
        const calendar = rest.join(' ');
        const { calendars: own } = accounts.find((account) => account.id === id);
        const isOn = (other) => (other.id === calendar ? !other.isOn : other.isOn);
        const chosen = own.filter(isOn).map((other) => other.id);
        if (!chosen.length) {
          app.say('Deixe pelo menos um. Para tirar tudo, desconecte.');
          return app.draw();
        }
        run(() => calendars.select(id, chosen), 'Calendários atualizados');
      },
      async disconnect({ id }) {
        const answer = await askInSheet({
          label: 'Agenda Google',
          title: 'Desconectar esta conta?',
          text: 'Os compromissos dela saem do aurora. Nada muda na sua agenda.',
          options: [
            { value: 'yes', title: 'Desconectar', kind: 'primary' },
            { value: '', title: 'Voltar' },
          ],
        });
        if (answer) run(() => calendars.disconnect(id), 'Conta desconectada');
      },
    },
  };
}
