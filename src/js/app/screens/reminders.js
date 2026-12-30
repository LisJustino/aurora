// Avisos e agenda: os lembretes deste aparelho e a Agenda Google.
import { isAreaOn } from '../../features/cycle/access.js';
import {
  BILLS_TIMES,
  HABITS_TIMES,
  hourLabel,
  normalizeReminders,
  SUMMARY_TIMES,
  TASKS_BEFORE,
} from '../../features/reminders/plan.js';
import { selectRow, switchRow } from '../../ui/controls.js';
import { block } from '../../ui/lists.js';
import { h } from '../../utils/dom.js';
import { NOTICE_PROBLEMS, noticeHint } from '../sheets/notice.js';
import { googleAgenda } from './google-agenda.js';
import { settingsPage, toggleRow } from './settings-page.js';

const beforeLabel = (minutes) => (minutes === 0 ? 'Na hora' : minutes === 60 ? '1 hora antes' : `${minutes} min antes`);

// Cada aviso na cor que a coisa já tem nas telas.
const HUES = { summary: 'yellow', bills: 'purple', tasks: 'orange', habits: 'teal', cycle: 'red' };

/** @param {import('../app.js').App} app */
export function remindersScreen(app) {
  const agenda = googleAgenda(app);
  const chosen = () => normalizeReminders(app.account.settings.prefs.reminders);
  const isReady = () => !app.reminders || app.reminders.state() === 'on';

  function save(change) {
    app.change(({ settings: { prefs } }) => {
      prefs.reminders = { ...normalizeReminders(prefs.reminders), ...change };
    });
    app.draw();
  }

  async function turn(isOn) {
    if (isOn) {
      const result = app.reminders ? await app.reminders.turnOn() : 'on';
      if (result === 'on') return save({ on: true });
      app.say(NOTICE_PROBLEMS[result]);
      return app.draw();
    }
    // Os outros aparelhos da conta continuam avisando.
    try {
      await app.reminders?.stop();
      if (!app.reminders) save({ on: false });
    } catch (error) {
      console.error('aurora: os lembretes deste aparelho não foram desligados.', error);
      app.say('Não deu para desligar agora. Tente de novo.');
    }
    app.draw();
  }

  const pick = (label, key, options, current, nameOf) =>
    h`<div class="setting-options">${selectRow({
      label,
      hideLabel: true,
      selected: current,
      options: options.map((value) => [value, nameOf(value)]),
      pick: 'pick',
      data: { setting: key },
    })}</div>`;

  function kinds(reminders, { areas, profile }) {
    const row = (key, title, note, icon, options) =>
      h`${toggleRow({ title, note, icon, hue: HUES[key], key, checked: reminders[key] })}${reminders[key] && options}`;
    return h`${row(
      'summary',
      'Resumo da manhã',
      `Às ${hourLabel(reminders.summaryAt)}, só se houver algo no dia`,
      'sunrise',
      pick('Hora do resumo da manhã', 'summaryAt', SUMMARY_TIMES, reminders.summaryAt, hourLabel),
    )}${
      areas.finances &&
      row(
        'bills',
        'Contas a vencer',
        `Um dia antes, às ${hourLabel(reminders.billsAt)}`,
        'file-earmark-text',
        pick('Hora do aviso de contas', 'billsAt', BILLS_TIMES, reminders.billsAt, hourLabel),
      )
    }${row(
      'tasks',
      'Tarefas com hora',
      beforeLabel(reminders.tasksBefore),
      'clipboard-check',
      pick('Quando avisar das tarefas', 'tasksBefore', TASKS_BEFORE, reminders.tasksBefore, beforeLabel),
    )}${
      areas.habits &&
      row(
        'habits',
        'Hábitos do dia',
        `Às ${hourLabel(reminders.habitsAt)}, só se faltar algum`,
        'heart',
        pick('Hora do aviso de hábitos', 'habitsAt', HABITS_TIMES, reminders.habitsAt, hourLabel),
      )
    }${isAreaOn(areas, 'cycle', profile) && row('cycle', 'Ciclo', 'Um dia antes da previsão', 'droplet')}`;
  }

  return {
    onShow: agenda.onShow,
    draw() {
      const reminders = chosen();
      const isOn = reminders.on && isReady();
      return settingsPage(
        'Avisos e agenda',
        h`${switchRow({
          title: 'Lembretes neste aparelho',
          note: isOn ? 'Ligados' : 'Desligados',
          icon: 'bell',
          checked: isOn,
          data: { action: 'turn' },
        })}${
          isOn
            ? h`<div class="settings-group">${block('O que avisar', kinds(reminders, app.account.settings))}${block(
                'Silêncio',
                h`${toggleRow({ title: 'Não avisar à noite', note: 'Das 22h às 7h', icon: 'moon-stars', key: 'quiet', checked: reminders.quiet })}
                  ${toggleRow({ title: 'Esconder detalhes', note: 'Sem nomes nem valores na tela bloqueada', icon: 'eye-slash', key: 'hide', checked: reminders.hide })}`,
              )}</div>`
            : h`<p class="muted settings-note">${noticeHint(app)}</p>`
        }<div class="settings-group">${block('Agenda Google', agenda.content())}</div>`,
      );
    },
    actions: {
      ...agenda.actions,
      turn: (_data, input) => void turn(/** @type {HTMLInputElement} */ (input).checked),
      toggle: ({ value }) => save({ [value]: !chosen()[value] }),
      pick: ({ setting, value }) => save({ [setting]: setting === 'tasksBefore' ? Number(value) : value }),
    },
  };
}
