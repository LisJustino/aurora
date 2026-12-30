// Lixeira: o que saiu nos últimos 30 dias.
import { plural } from '../../features/day/labels.js';
import { deleteForever, emptyTrash, restoreFromTrash, restorePlan, trashItems } from '../../features/trash/restore.js';
import { emptyState, list } from '../../ui/lists.js';
import { h } from '../../utils/dom.js';
import { askInSheet } from '../sheet.js';
import { settingRow, settingsPage, smallButton } from './settings-page.js';

const ICONS = {
  tasks: 'clipboard-check',
  habits: 'heart',
  water: 'droplet',
  cycle: 'droplet',
  cycleLog: 'droplet',
  diary: 'chat-square-text',
};
const iconFor = (collection) => ICONS[collection] || 'cash-coin';
const HUES = { tasks: 'orange', habits: 'teal', water: 'blue', cycle: 'red', cycleLog: 'red', diary: 'yellow' };

/** @param {import('../app.js').App} app */
export function trashScreen(app) {
  const items = () => trashItems(app.account, { now: new Date(), hasCycle: app.hasCycle });

  return {
    draw() {
      const kept = items();
      return settingsPage(
        'Lixeira',
        kept.length
          ? h`${list(
              kept.map(({ id, title, kind, collection, daysLeft }) =>
                settingRow({
                  title,
                  note: `${kind}, some em ${plural(daysLeft, 'dia', 'dias')}`,
                  icon: iconFor(collection),
                  hue: HUES[collection] || 'purple',
                  trail: smallButton('Restaurar', { action: 'restore', value: id }),
                }),
              ),
            )}<div class="actions block-actions"><button class="btn btn-light" type="button" data-action="empty">Esvaziar a lixeira</button></div>`
          : emptyState({ icon: 'trash3', title: 'Lixeira vazia', text: 'Nada apagado nos últimos 30 dias.' }),
      );
    },
    actions: {
      restore({ value }) {
        const { accounts, problem } = restorePlan(app.account, value);
        if (problem)
          return app.offer(problem, 'Apagar este', () => {
            app.change((draft) => deleteForever(draft, value));
            app.draw();
          });
        const undo = app.change((draft) => restoreFromTrash(draft, value));
        app.draw();
        app.say(accounts.length ? `De volta, junto com ${accounts.join(' e ')}` : 'De volta no lugar', undo);
      },
      async empty() {
        const answer = await askInSheet({
          label: 'Lixeira',
          title: 'Apagar tudo de vez?',
          text: `${plural(items().length, 'item sai', 'itens saem')} da sua conta e não ${items().length === 1 ? 'volta' : 'voltam'}.`,
          options: [
            { value: 'yes', title: 'Apagar de vez', kind: 'danger' },
            { value: '', title: 'Voltar' },
          ],
        });
        if (!answer) return;
        app.change((draft) => emptyTrash(draft, app.hasCycle));
        app.draw();
        app.say('Lixeira vazia');
      },
    },
  };
}
