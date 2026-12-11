// Diálogo da rotina: nome, passos (um por linha), dias da semana e horário opcional.
import { h } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { ROUTINE_LIMITS } from '../features/planning/routines.js';
import { closeBtn, dlgField, dlgWrap } from './dialogs.js';
import { ui } from './state.js';

const WEEK = [
  [1, 'Seg', 'segunda'],
  [2, 'Ter', 'terça'],
  [3, 'Qua', 'quarta'],
  [4, 'Qui', 'quinta'],
  [5, 'Sex', 'sexta'],
  [6, 'Sáb', 'sábado'],
  [0, 'Dom', 'domingo'],
];

export function dlgRoutine() {
  const d = ui.dlg.d;
  const editing = Boolean(d.id);
  return dlgWrap(
    h`<div class="head"><h2 id="dt">${editing ? 'Editar rotina' : 'Nova rotina'}</h2>${closeBtn}</div>
    <form id="dlgform" class="form routine-form" data-form="dlg-routine" novalidate>${dlgField(
      'Nome',
      h`<input id="routine-name" type="text" value="${d.name}" maxlength="${ROUTINE_LIMITS.name}" required
        placeholder="Ex.: Rotina da manhã" autocomplete="off">`,
    )}${dlgField(
      'Passos, um por linha',
      h`<textarea id="routine-steps" rows="6" maxlength="${ROUTINE_LIMITS.steps * (ROUTINE_LIMITS.step + 1)}"
        placeholder="Beber água&#10;Arrumar a cama&#10;Tomar café">${d.stepsText}</textarea>`,
    )}<fieldset class="routine-days"><legend>Dias da semana</legend><div class="weekday-picker">${WEEK.map(
      ([day, short, long]) => h`<button type="button" class="chip" data-action="routine-day" data-day="${day}"
        aria-pressed="${String(d.days.includes(day))}" aria-label="${long}">${short}</button>`,
    )}</div></fieldset>${dlgField(
      'Horário (opcional)',
      h`<input id="routine-time" type="time" value="${d.time}">`,
    )}</form>`,
    h`${
      editing
        ? h`<button type="button" class="btn danger back" data-action="routine-delete" data-routine="${d.id}">${icon(
            'trash',
            18,
          )}Apagar</button>`
        : ''
    }<button type="button" class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary"
      type="submit" form="dlgform">${editing ? 'Salvar' : 'Criar rotina'}</button>`,
  );
}
