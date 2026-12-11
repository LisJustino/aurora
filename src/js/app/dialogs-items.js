import { $, h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { DIAS, isDay, pk, today } from '../utils/dates.js';
import { TASK_ICONS, taskIconKey } from '../features/planning/task-icons.js';
import {
  DEFAULT_HABIT_COLOR,
  DEFAULT_HABIT_ICON,
  HABIT_COLORS,
  HABIT_ICONS,
  habitEntryForDay,
  habitEntryOptions,
  habitEntryType,
  isWaterHabit,
  isWeightHabit,
} from '../features/habits/model.js';
import { estimateWaterGoal, parseWaterWeightKg, waterGoalForHabit } from '../features/habits/water-goal.js';
import { REPEATS } from '../features/planning/recurrence.js';
import { plural } from './core.js';
import { hasAnyLog } from './cycle.js';
import { HABIT_COLOR_NAMES } from './habits.js';
import { saveSlicesWithRollback, snapshotSlices } from './persistence.js';
import { prioOptions, render } from './render.js';
import { toast } from './samples-backup.js';
import { allTags, currentProfileAge, cycleDialogViews, isValidCycleLog, S, ui } from './state.js';
import { dlgField, dlgWrap, closeBtn } from './dialogs.js';

// Diálogos de tarefa, ciclo e hábito
export function dlgTask() {
  const d = ui.dlg.d,
    subs = d.subs || [],
    creating = d.create === true;
  return dlgWrap(
    h`<div class="head task-dialog-head"><div><h2
      id="dt">${creating ? 'Nova tarefa' : 'Editar tarefa'}</h2></div>${closeBtn}</div>
    <form id="dlgform" class="form task-form" data-form="dlg-task" novalidate>${dlgField(
      'Título',
      h`<input id="f0"
      type="text" data-dlg="title" value="${d.title}" maxlength="120" required
      placeholder="O que você precisa fazer?">`,
      'full task-title-field',
    )}
      <details class="habit-icon-disclosure task-icon-disclosure full"><summary class="habit-icon-summary"><span class="habit-icon-summary-main"><span class="habit-icon-preview" aria-hidden="true">${icon(taskIconKey(d.icon) || 'sparkles', 18)}</span><span>Ícone <span>(opcional)</span></span></span><span class="habit-icon-summary-action">Trocar ${icon('chevDown', 16)}</span></summary><fieldset class="task-icon-field full"><legend class="sr">Ícone (opcional)</legend><div
        class="task-icon-picker">
        <label title="Sem ícone"><input type="radio" name="task-icon" value=""
          data-dlg="icon" ${!taskIconKey(d.icon) ? raw('checked') : ''}><span>${icon('close', 18)}<i
          class="sr">Sem ícone</i></span></label>
        ${TASK_ICONS.map(
          ([key, label]) => h`<label title="${label}"><input type="radio" name="task-icon" value="${key}"
          data-dlg="icon"
          aria-label="${label}" ${taskIconKey(d.icon) === key ? raw('checked') : ''}><span>${icon(key, 20)}<i
          class="sr">${label}</i></span></label>`,
        )}
      </div></fieldset></details>
      ${dlgField('Prazo', h`<input type="date" data-dlg="due" value="${d.due}">`)}${dlgField(
        'Hora',
        h`<input
        class="task-time-input" type="time" data-dlg="time" value="${d.time || ''}">`,
      )}
      ${dlgField(
        'Repetir',
        h`<select data-dlg="repeat">${Object.entries(REPEATS).map(
          ([k, v]) => h`<option
        value="${k}" ${k === (d.repeat || 'none') ? raw('selected') : ''}>${v}</option>`,
        )}</select>`,
      )}
      ${dlgField('Prioridade', h`<select data-dlg="priority">${prioOptions(d.priority)}</select>`)}
      <details class="task-notes full" ${d.notes ? raw('open') : ''}><summary><span>Adicionar notas</span><span>opcional</span><span
        class="task-notes-disclosure" aria-hidden="true">${icon('chevDown', 16)}</span></summary><textarea
        data-dlg="notes" rows="3" maxlength="2000"
        placeholder="Detalhes, links, o que lembrar…">${d.notes || ''}</textarea></details></form>
    <div class="f"><span class="lbl">Etiquetas</span>
      ${
        (d.tags || []).length
          ? h`<div class="chips">${d.tags.map(
              (g, i) => h`<span class="chip on tgchip">#${g}<button
        type="button" class="ibtn" data-action="tg-del" data-i="${i}"
        aria-label="Remover etiqueta ${g}">${icon('close', 14)}</button></span>`,
            )}</div>`
          : ''
      }
      <form class="aibar" data-form="tg-add"><label class="sr" for="tgn">Nova etiqueta</label><input type="text"
        id="tgn" name="tg" maxlength="24" placeholder="Adicionar etiqueta" autocomplete="off"><button class="btn sm"
        type="submit">${icon('plus', 16)}Adicionar</button></form>
      ${
        allTags().filter((g) => !(d.tags || []).includes(g)).length
          ? h`<div class="chips">${allTags()
              .filter((g) => !(d.tags || []).includes(g))
              .slice(0, 8)
              .map(
                (g) => h`<button type="button" class="chip" data-action="tg-pick" data-v="${g}">#${g}</button>`,
              )}</div>`
          : ''
      }</div>
    <div class="f"><span
      class="lbl">Subtarefas${subs.length ? ` (${subs.filter((x) => x.done).length}/${subs.length})` : ''}</span>
      ${
        subs.length
          ? h`<ul class="list tight subl">${subs.map(
              (x, i) => h`<li><button type="button" class="chk"
        role="checkbox" aria-checked="${!!x.done}" aria-label="${x.done ? 'Reabrir' : 'Concluir'}: ${x.title}"
        data-action="st-toggle" data-i="${i}"><span>${icon('check', 15)}</span></button><span
        class="grow ${x.done ? 'st-done' : ''}">${x.title}</span><button type="button" class="ibtn" data-action="st-del"
        data-i="${i}" aria-label="Remover ${x.title}">${icon('close', 18)}</button></li>`,
            )}</ul>`
          : ''
      }
      <form class="aibar" data-form="st-add"><label class="sr" for="stn">Nova subtarefa</label><input type="text"
        id="stn" name="st" maxlength="100" placeholder="Adicionar subtarefa" autocomplete="off"><button class="btn sm"
        type="submit">${icon('plus', 16)}Adicionar</button></form></div>`,
    creating
      ? h`<button type="button" class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary"
        type="submit" form="dlgform">Adicionar tarefa</button>`
      : h`<button type="button" class="btn danger back" data-action="del-task-dlg"
        aria-label="Excluir tarefa">${icon('trash', 18)}Excluir</button><button type="button" class="btn back"
        data-action="dlg-close">Cancelar</button><button class="btn primary" type="submit"
        form="dlgform">Salvar</button>`,
    'task-dialog',
  );
}
export function saveCycleLogDay(day, log) {
  if (!isDay(day) || day > today() || !isValidCycleLog(log))
    return (toast('Não foi possível salvar este registro.', 'info'), false);
  const snapshot = snapshotSlices(['cycleLog']);
  if (hasAnyLog(log)) S.cycleLog[day] = log;
  else delete S.cycleLog[day];
  if (!saveSlicesWithRollback(['cycleLog'], snapshot, false, 'registro do ciclo')) return false;
  ui.cycDay = day;
  render();
  return true;
}
export function dlgCycleLog() {
  return cycleDialogViews.log();
}
export function dlgCyclePeriod() {
  return cycleDialogViews.period();
}
export function dlgCycleReport() {
  const d = ui.dlg.d;
  return dlgWrap(
    h`<div class="head head-nowrap"><h2 id="dt">Resumo para consulta</h2>${closeBtn}</div>
    <div class="cycle-report-options" role="group" aria-label="Campos opcionais do resumo">
      <button type="button" class="chip" data-action="cyc-report-option" data-k="includeMedication"
        aria-pressed="${String(Boolean(d.includeMedication))}">Incluir medicação</button>
      <button type="button" class="chip" data-action="cyc-report-option" data-k="includeNotes"
        aria-pressed="${String(Boolean(d.includeNotes))}">Incluir anotações (90 dias)</button>
    </div>
    ${raw(d.html)}`,
    h`<button class="btn back" data-action="dlg-close">Fechar</button><button class="btn primary"
      data-action="cyc-report-print">${icon('list', 16)}Imprimir ou salvar PDF</button>`,
    'cycle-report-body',
  );
}
export function dlgHabitEdit() {
  const d = ui.dlg.d,
    edit = Boolean(d.id),
    habit = edit ? S.habits.find((item) => item.id === d.id) : null;
  const waterHabit = Boolean(d.waterSuggestion || d.tracking === 'water' || isWaterHabit(habit));
  const weightHabit = Boolean(d.weightEntry || d.tracking === 'weight' || isWeightHabit(habit));
  const entryType = d.entryType || habitEntryType(habit) || 'check';
  const entryOptions = d.entryOptions || habitEntryOptions(habit);
  const entryValue = d.entryValue || habitEntryForDay(habit, today()) || '';
  const waterGoal =
    d.waterGoalMl ?? (habit ? waterGoalForHabit(habit, S.settings.prefs.waterGoalMl) : S.settings.prefs.waterGoalMl);
  return dlgWrap(
    h`<div class="head head-nowrap"><div><h2
      id="dt">${d.recordWaterAfterSave ? 'Criar acompanhamento de água' : edit ? 'Editar hábito' : 'Novo hábito'}</h2><p
      class="small muted">${d.recordWaterAfterSave ? 'Ao criar o hábito, 250 mL serão registrados.' : edit ? 'Ajuste os dias deste hábito.' : 'Escolha um nome e os dias em que quer acompanhar.'}</p></div>${closeBtn}</div>
    ${d.enableHabits ? h`<p class="fine">A área Hábitos será ativada para mostrar seu acompanhamento.</p>` : ''}
    ${d.suggestionDescription ? h`<p class="habit-idea-detail fine">${d.suggestionDescription}</p>` : ''}
    <form id="dlgform" class="form" data-form="habit-edit" novalidate>
      <label class="f full">Nome<input id="f0" name="name" type="text" data-dlg="name" value="${d.name}" maxlength="60"
        required autocomplete="off" placeholder="Ex.: Ler por 10 minutos"></label>
      ${
        waterHabit
          ? h`${
              d.waterSuggestion || d.waterWeightPersistent
                ? h`<label class="f full">Peso para estimativa
        <span class="water-weight-input"><input id="water-weight-kg" name="waterWeightKg" type="text"
          data-dlg="waterWeightKg" inputmode="decimal" autocomplete="off" maxlength="6" value="${d.waterWeightKg || ''}"
          aria-describedby="water-weight-help" placeholder="Ex.: 65,5"><span aria-hidden="true">kg</span></span>
        <span class="profile-field-help"
          id="water-weight-help">${d.waterWeightPersistent ? 'De 20 a 400 kg. Esse peso atualiza o perfil e recalcula automaticamente a meta de água.' : 'De 20 a 400 kg. Esse peso será usado somente para calcular uma sugestão e não será salvo no perfil.'}</span></label>
        <p class="fine full" id="water-goal-preview"
          aria-live="polite">${waterSuggestionPreview(d.waterWeightKg || '')}</p>`
                : ''
            }
        <label class="f full" for="water-goal-ml">Meta diária de água (mL)<input id="water-goal-ml" name="waterGoalMl"
          type="number" data-dlg="waterGoalMl" min="500" max="10000" step="50" value="${waterGoal}" required
          aria-describedby="water-goal-help"><span class="profile-field-help"
          id="water-goal-help">É uma referência ajustável, não uma recomendação médica. Registre os volumes para acompanhar o dia.</span></label>
        ${
          d.waterSuggestion
            ? h`<p
          class="fine full">A estimativa considera a idade informada em Ajustes (ou uma referência adulta) e o peso informado acima. Você pode ajustar a meta. Ao atingir o volume, o check-in do dia é concluído.</p>`
            : ''
        }`
          : ''
      }
      ${
        weightHabit
          ? h`<label class="f full">Peso de hoje
        <span class="water-weight-input"><input id="weight-kg" name="weightKg" type="text" data-dlg="weightKg"
          inputmode="decimal" autocomplete="off" maxlength="6" value="${d.weightKg || ''}"
          aria-describedby="weight-help" placeholder="Ex.: 65,5"><span aria-hidden="true">kg</span></span>
        <span class="profile-field-help"
          id="weight-help">De 20 a 400 kg. A medição será comparada com a última registrada.</span></label>`
          : ''
      }
      ${
        d.entryPrompt
          ? h`<label class="f full">${d.entryPrompt}
        ${
          entryType === 'select'
            ? h`<select name="entryValue" data-dlg="entryValue"><option
              value="">Escolha uma opção</option>${entryOptions.map(
                (option) => h`<option
              value="${option}" ${entryValue === option ? raw('selected') : ''}>${option}</option>`,
              )}</select>`
            : h`<textarea name="entryValue" data-dlg="entryValue" rows="3" maxlength="500"
              placeholder="Escreva o registro de hoje">${entryValue}</textarea>`
        }
      </label>`
          : ''
      }
      ${
        !waterHabit && !weightHabit
          ? h`<fieldset class="habit-look full"><legend>Como registrar?</legend>
        <label class="f"><select name="entryType" data-dlg="entryType">
          <option value="check" ${entryType === 'check' ? raw('selected') : ''}>Só marcar concluído</option>
          <option value="text" ${entryType === 'text' ? raw('selected') : ''}>Escrever uma anotação</option>
          <option value="select" ${entryType === 'select' ? raw('selected') : ''}>Escolher uma opção</option>
        </select></label>
        ${
          entryType === 'select'
            ? h`<label class="f">Opções (uma por linha)<textarea name="entryOptions"
          data-dlg="entryOptions" rows="4" maxlength="1200"
          placeholder="Ex.: Fácil&#10;Moderado&#10;Difícil">${entryOptions.join('\n')}</textarea></label>`
            : ''
        }
      </fieldset>`
          : ''
      }
      <fieldset class="habit-schedule full"><legend>Em quais dias?</legend><div
        class="habit-weekday-picker">${DIAS.map(
          (day, index) => h`<label
        class="${index === pk(today()).getDay() ? 'is-today' : ''}"><input type="checkbox" name="days"
        value="${index}" ${d.days.includes(index) ? raw('checked') : ''}><span>${day}</span></label>`,
        )}</div></fieldset>
      <label class="f full">Meta na semana (opcional)<select name="weeklyGoal"><option
        value="" ${d.weeklyGoal ? '' : raw('selected')}>Todos os dias marcados</option>${[1, 2, 3, 4, 5, 6, 7].map(
          (n) => h`<option
        value="${n}" ${Number(d.weeklyGoal) === n ? raw('selected') : ''}>${n} ${plural(n, 'vez', 'vezes')} por semana</option>`,
        )}</select><span
        class="small muted">Com meta, a semana conta como cumprida ao atingir esse número de dias, mesmo sem marcar todos.</span></label>
      <details class="habit-icon-disclosure full"><summary class="habit-icon-summary"><span class="habit-icon-summary-main"><span class="habit-icon-preview" aria-hidden="true">${icon(d.icon || DEFAULT_HABIT_ICON, 18)}</span><span>Ícone do hábito</span></span><span class="habit-icon-summary-action">Trocar ${icon('chevDown', 16)}</span></summary><fieldset class="habit-look full"><legend class="sr">Ícone</legend><div
        class="habit-icon-picker">${HABIT_ICONS.map(
          ([key, label]) => h`<label title="${label}"><input type="radio"
        name="icon" value="${key}"
        data-dlg="icon" ${(d.icon || DEFAULT_HABIT_ICON) === key ? raw('checked') : ''}><span>${icon(key, 20)}<i
        class="sr">${label}</i></span></label>`,
        )}</div></fieldset></details>
      <fieldset class="habit-look full"><legend>Cor</legend><div
        class="habit-color-picker">${HABIT_COLORS.map(
          (color, index) => h`<label
        title="${HABIT_COLOR_NAMES[index]}"><input type="radio" name="color" value="${color}"
        data-dlg="color" ${(d.color || DEFAULT_HABIT_COLOR).toLowerCase() === color ? raw('checked') : ''}><span
        style="--c:${color}"><i
        class="sr">${HABIT_COLOR_NAMES[index]}</i>${icon('check', 16)}</span></label>`,
        )}</div></fieldset>
    </form>`,
    h`${
      edit
        ? h`<button type="button" class="btn danger back"
      data-action="habit-delete-dialog">${icon('trash', 18)}Excluir</button><button type="button" class="btn back"
      data-action="${habit?.status === 'archived' ? 'habit-restore' : 'habit-archive'}"
      data-id="${d.id}">${habit?.status === 'archived' ? 'Voltar a acompanhar' : 'Encerrar'}</button>`
        : h`<button
      class="btn back" data-action="dlg-close">Cancelar</button>`
    }<button class="btn primary" type="submit"
      form="dlgform">${d.recordWaterAfterSave ? 'Criar e registrar 250 mL' : edit ? 'Salvar alterações' : 'Adicionar hábito'}</button>`,
  );
}
function waterSuggestionPreview(weightInput) {
  const text = String(weightInput ?? '').trim();
  if (!text) return 'Informe seu peso para calcular uma meta de referência.';
  const weightKg = parseWaterWeightKg(text);
  if (weightKg === null) return 'Informe um peso entre 20 e 400 kg para calcular a meta.';
  const age = currentProfileAge(S.settings);
  const goal = estimateWaterGoal({ weightKg, age });
  const ageText = age == null ? 'a referência adulta (idade não informada)' : `a idade de ${age} anos`;
  return `Estimativa: ${goal.ml.toLocaleString('pt-BR')} mL, considerando ${ageText} e ${weightKg.toLocaleString('pt-BR')} kg. Você pode ajustar a meta abaixo.`;
}
export function updateWaterSuggestionWeight(weightInput) {
  const draft = ui.dlg?.d;
  if (!draft?.waterSuggestion) return;
  const weightKg = parseWaterWeightKg(weightInput);
  const goal = weightKg === null ? null : estimateWaterGoal({ weightKg, age: currentProfileAge(S.settings) });
  if (!draft.waterGoalEdited && goal) draft.waterGoalMl = goal.ml;
  const preview = $('#water-goal-preview');
  if (preview) preview.textContent = waterSuggestionPreview(weightInput);
  const goalInput = $('#water-goal-ml');
  if (goalInput && !draft.waterGoalEdited && goal) goalInput.value = String(goal.ml);
}
