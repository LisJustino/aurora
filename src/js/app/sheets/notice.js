// O aviso pedido numa tarefa. Ligar por aqui liga só ele: os outros lembretes são escolhidos em Ajustes.
import { hourLabel, relativeDay } from '../../features/day/labels.js';
import { setNotice } from '../../features/planning/edit-task.js';
import { NO_NOTICE, noticeAt } from '../../features/reminders/notices.js';
import { normalizeReminders } from '../../features/reminders/plan.js';
import { dk } from '../../utils/dates.js';

const HINTS = {
  off: 'Na primeira vez, o celular pede permissão.',
  install:
    'No iPhone, o aviso só chega com o aurora na Tela de Início. No Safari, toque em Compartilhar e em Adicionar à Tela de Início.',
  blocked: 'Os avisos do aurora estão bloqueados neste aparelho. Dá para liberar nas configurações dele.',
  unsupported: 'Este navegador não mostra avisos. No celular funciona.',
};
export const NOTICE_PROBLEMS = {
  dismissed: 'O aviso continua desligado',
  blocked: 'Os avisos estão bloqueados neste aparelho',
  install: 'Primeiro, coloque o aurora na Tela de Início',
  unsupported: 'Este navegador não mostra avisos',
  failed: 'Não deu para ligar o aviso. Tente de novo.',
};
const ONLY_THIS = { on: true, summary: false, bills: false, tasks: false, habits: false, cycle: false };
const FIRST_NOTICE = '10';

/** @param {import('../app.js').App} app */
export const noticeHint = ({ reminders }) => HINTS[reminders ? reminders.state() : 'off'] || '';

/**
 * Pede a permissão, se faltar. Chamar direto do toque: depois de uma espera, o iPhone não mostra o pedido.
 * @param {import('../app.js').App} app
 * @param {string} value
 * @returns {Promise<object | null>} o que muda nas preferências, ou nulo quando o aviso não pode ser ligado
 */
export async function chooseNotice(app, value) {
  const reminders = normalizeReminders(app.account.settings.prefs.reminders);
  const isReady = !app.reminders || app.reminders.state() === 'on';
  if (value === NO_NOTICE || (reminders.on && isReady)) return {};
  const result = app.reminders ? await app.reminders.turnOn() : 'on';
  if (reminders.on) return {};
  if (result === 'on') return { reminders: { ...reminders, ...ONLY_THIS } };
  app.say(NOTICE_PROBLEMS[result]);
  return null;
}

/**
 * Pergunta uma vez só, para quem acabou de escrever a primeira tarefa com hora.
 * @param {import('../app.js').App} app
 * @param {string} taskId
 * @param {string} message o que aconteceu com o que foi escrito
 * @returns {boolean} se a pergunta apareceu
 */
export function offerNotice(app, taskId, message) {
  const { prefs } = app.account.settings;
  const task = app.account.tasks.find(({ id }) => id === taskId);
  if (!task?.time || prefs.noticeOffered || prefs.reminders?.on) return false;
  const at = noticeAt(task, FIRST_NOTICE);
  if (at <= app.context().now || !['on', 'off'].includes(app.reminders?.state() ?? 'on')) return false;
  app.change((draft) => {
    draft.settings.prefs.noticeOffered = true;
  });
  app.offer(`${message}. Avisar 10 min antes?`, 'Avisar', async () => {
    const settings = await chooseNotice(app, FIRST_NOTICE);
    if (!settings) return;
    const undo = app.change((draft) => {
      const asked = draft.tasks.find(({ id }) => id === taskId);
      Object.assign(draft.settings.prefs, settings);
      if (asked) setNotice(asked, FIRST_NOTICE);
    });
    app.draw();
    app.say(`Aviso ${relativeDay(dk(at), app.today)} às ${hourLabel(at.getHours() + at.getMinutes() / 60)}`, undo);
  });
  return true;
}
