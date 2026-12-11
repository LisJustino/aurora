import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { DIAS, shortDate, today } from '../utils/dates.js';
import { newId } from '../utils/ids.js';
import { MAX_BULK_HABITS, parseBulkHabits } from '../features/habits/bulk-habits.js';
import { HABIT_COLORS, isWaterHabit } from '../features/habits/model.js';
import { MAX_BULK_TASKS, parseBulkTasks } from '../features/planning/bulk-tasks.js';
import { plural } from './core.js';
import { homeFirstTaskSlices } from './home.js';
import { commit, saveSlices } from './persistence.js';
import { render } from './render.js';
import { mkTask, toast } from './samples-backup.js';
import { fieldError } from './shell.js';
import { S, ui } from './state.js';
import { dlgField, dlgWrap, closeBtn } from './dialogs.js';

// Diálogos de cadastro em lote (tarefas e hábitos)
const TASK_BULK_EXAMPLES = [
  'Pagar condomínio 28/11',
  'Ligar para o dentista amanhã 14h30 #saúde',
  'Comprar presente #família',
];
export function dlgTaskBulk() {
  const d = ui.dlg.d;
  if (d.step === 'review') {
    const valid = d.rows.filter((row) => !row.error),
      invalid = d.rows.length - valid.length;
    const chosen = valid.filter((row) => row.on);
    return dlgWrap(
      h`<div class="head head-nowrap"><h2 id="dt">Confira antes de criar</h2>${closeBtn}</div>
      <p class="small muted" role="status"
        aria-live="polite">${valid.length} ${plural(valid.length, 'tarefa entendida', 'tarefas entendidas')}${invalid ? h` · <b>${invalid} ${plural(invalid, 'precisa', 'precisam')} de ajuste</b>` : ''}. Marcadas: ${chosen.length}.</p>
      <ul class="list imp bulk-entry-list">${d.rows.map((row, index) =>
        row.error
          ? h`<li class="bulk-entry-error"><span class="grow"><b class="ellip user-value">${row.source}</b><span
            class="small bulk-entry-error-text">${icon('alert', 14)} Linha ${row.line}: ${row.error}</span></span></li>`
          : h`<li><label class="row import-row-label"><input type="checkbox"
            data-dlg="rows.${index}.on" ${row.on ? raw('checked') : ''} aria-label="Criar ${row.title}"><span
            class="grow"><b class="ellip user-value">${row.title}</b><span
            class="small muted">${row.dueDate ? `${shortDate(row.dueDate)}${row.time ? ` · ${row.time}` : ''}` : 'Algum dia'}${row.tags.length ? ` · ${row.tags.map((tag) => `#${tag}`).join(' ')}` : ''}${row.duplicate ? ' · já existe (desmarcada)' : ''}</span></span></label></li>`,
      )}</ul>`,
      h`<button type="button" class="btn back" data-action="taskbulk-back">Voltar e editar</button><button type="button"
        class="btn primary"
        data-action="taskbulk-apply" ${chosen.length ? '' : raw('disabled')}>Criar ${chosen.length ? `(${chosen.length})` : ''}</button>`,
    );
  }
  return dlgWrap(
    h`<div class="head head-nowrap"><h2 id="dt">Criar várias tarefas</h2>${closeBtn}</div>
    <p class="small muted">Escreva uma tarefa por linha. Depois, confira antes de criar.</p>
    <form id="dlgform" class="form" data-form="dlg-taskbulk" novalidate>
      ${dlgField(
        'Tarefas',
        h`<textarea id="f0" class="bulk-entry-text" data-dlg="text" rows="9" spellcheck="true"
        autocomplete="off" autocapitalize="sentences">${d.text || ''}</textarea>`,
        'full',
      )}
    </form>
    <section class="bulk-entry-examples" aria-label="Exemplos">
      <p class="fine"><b>Exemplos:</b></p>
      ${TASK_BULK_EXAMPLES.map(
        (example) => h`<div class="bulk-entry-example"><code
        class="bulk-entry-example-text user-value">${example}</code></div>`,
      )}
    </section>
    <details class="bulk-entry-help">
      <summary>Como montar cada linha</summary>
      <ul class="fine">
        <li><b>Prazo:</b> escreva hoje, amanhã, um dia da semana ou uma data como 20/11. Sem data, a tarefa vai para Algum dia, no fim do Planejar.</li>
        <li><b>Horário:</b> acrescente 14h ou 14h30 junto com o prazo.</li>
        <li><b>Etiquetas:</b> use #saúde, #casa e assim por diante.</li>
        <li><b>Marcadores:</b> pode colar listas com "-", "•" ou números; eles são ignorados.</li>
      </ul>
      <p class="fine muted">Você pode criar até ${MAX_BULK_TASKS} tarefas por vez. Tarefas iguais a uma já aberta vêm desmarcadas.</p>
    </details>`,
    h`<button type="button" class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary"
      type="submit" form="dlgform">Revisar</button>`,
  );
}
export function reviewBulkTasks() {
  const d = ui.dlg.d;
  const rows = parseBulkTasks(d.text, today(), S.tasks);
  if (!rows.length) return fieldError('Escreva ao menos uma tarefa.', '[data-dlg="text"]');
  d.rows = rows;
  d.step = 'review';
  render();
}
export function applyBulkTasks() {
  const d = ui.dlg?.type === 'taskbulk' ? ui.dlg.d : null;
  const chosen = (d?.rows || []).filter((row) => !row.error && row.on);
  if (!chosen.length) return toast('Marque ao menos uma tarefa.', 'info');
  const slices = homeFirstTaskSlices();
  const base = Date.now();
  const created = chosen.map((row, index) =>
    mkTask({
      title: row.title,
      dueDate: row.dueDate,
      createdAt: base + index,
      ...(row.time ? { time: row.time } : {}),
      ...(row.tags.length ? { tags: [...row.tags] } : {}),
    }),
  );
  S.tasks.push(...created);
  ui.dlg = null;
  const saved = saveSlices(...slices);
  render();
  if (!saved) return;
  const ids = new Set(created.map((task) => task.id));
  toast(`${created.length} ${plural(created.length, 'tarefa criada', 'tarefas criadas')}.`, 'action', () => {
    S.tasks = S.tasks.filter((task) => !ids.has(task.id));
    commit('tasks');
  });
}
const HABIT_BULK_EXAMPLES = [
  'Ler 10 páginas - seg a sex',
  'Treinar - seg, qua, sex',
  'Correr - 3x por semana',
  'Alongar',
];
export function dlgHabitBulk() {
  const d = ui.dlg.d;
  if (d.step === 'review') {
    const valid = d.rows.filter((row) => !row.error),
      invalid = d.rows.length - valid.length;
    const chosen = valid.filter((row) => row.on);
    return dlgWrap(
      h`<div class="head head-nowrap"><h2 id="dt">Confira antes de criar</h2>${closeBtn}</div>
      <p class="small muted" role="status"
        aria-live="polite">${valid.length} ${plural(valid.length, 'hábito entendido', 'hábitos entendidos')}${invalid ? h` · <b>${invalid} ${plural(invalid, 'precisa', 'precisam')} de ajuste</b>` : ''}. Marcados: ${chosen.length}.</p>
      <ul class="list imp bulk-entry-list">${d.rows.map((row, index) =>
        row.error
          ? h`<li class="bulk-entry-error"><span class="grow"><b class="ellip user-value">${row.source}</b><span
            class="small bulk-entry-error-text">${icon('alert', 14)} Linha ${row.line}: ${row.error}</span></span></li>`
          : h`<li><label class="row import-row-label"><input type="checkbox"
            data-dlg="rows.${index}.on" ${row.on ? raw('checked') : ''} aria-label="Criar ${row.name}"><span
            class="grow"><b class="ellip user-value">${row.name}</b><span
            class="small muted">${row.days.length === 7 ? 'Todos os dias' : row.days.map((day) => DIAS[day]).join(', ')}${row.weeklyGoal ? ` · meta ${row.weeklyGoal}x por semana` : ''}${row.duplicate ? ' · já existe (desmarcado)' : ''}</span></span></label></li>`,
      )}</ul>`,
      h`<button type="button" class="btn back" data-action="habitbulk-back">Voltar e editar</button><button
        type="button" class="btn primary"
        data-action="habitbulk-apply" ${chosen.length ? '' : raw('disabled')}>Criar ${chosen.length ? `(${chosen.length})` : ''}</button>`,
    );
  }
  return dlgWrap(
    h`<div class="head head-nowrap"><h2 id="dt">Criar vários hábitos</h2>${closeBtn}</div>
    <p class="small muted">Escreva um hábito por linha. Depois, confira antes de criar.</p>
    <form id="dlgform" class="form" data-form="dlg-habitbulk" novalidate>
      ${dlgField(
        'Hábitos',
        h`<textarea id="f0" class="bulk-entry-text" data-dlg="text" rows="9" spellcheck="true"
        autocomplete="off" autocapitalize="sentences">${d.text || ''}</textarea>`,
        'full',
      )}
    </form>
    <section class="bulk-entry-examples" aria-label="Exemplos">
      <p class="fine"><b>Exemplos:</b></p>
      ${HABIT_BULK_EXAMPLES.map(
        (example) => h`<div class="bulk-entry-example"><code
        class="bulk-entry-example-text user-value">${example}</code></div>`,
      )}
    </section>
    <details class="bulk-entry-help">
      <summary>Como montar cada linha</summary>
      <ul class="fine">
        <li><b>Nome e dias:</b> escreva o nome, um hífen e os dias. Sem dias, o hábito vale para todos.</li>
        <li><b>Dias:</b> seg, ter, qua…, "seg a sex", "dias úteis", "fim de semana" ou "todos os dias".</li>
        <li><b>Meta semanal:</b> acrescente 3x por semana (ou 3x) para definir uma meta.</li>
        <li><b>Marcadores:</b> pode colar listas com "-", "•" ou números; eles são ignorados.</li>
      </ul>
      <p class="fine muted">Você pode criar até ${MAX_BULK_HABITS} hábitos por vez. Nomes que você já usa vêm desmarcados. Ícone e cor podem ser ajustados depois.</p>
    </details>`,
    h`<button type="button" class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary"
      type="submit" form="dlgform">Revisar</button>`,
  );
}
export function reviewBulkHabits() {
  const d = ui.dlg.d;
  const rows = parseBulkHabits(d.text, S.habits);
  if (!rows.length) return fieldError('Escreva ao menos um hábito.', '[data-dlg="text"]');
  d.rows = rows;
  d.step = 'review';
  render();
}
export function applyBulkHabits() {
  const d = ui.dlg?.type === 'habitbulk' ? ui.dlg.d : null;
  const chosen = (d?.rows || []).filter((row) => !row.error && row.on);
  if (!chosen.length) return toast('Marque ao menos um hábito.', 'info');
  let hasWaterHabit = S.habits.some(isWaterHabit);
  const base = Date.now(),
    start = S.habits.length;
  const created = [];
  chosen.forEach((row, index) => {
    const water = isWaterHabit({ name: row.name });
    if (water && hasWaterHabit) return;
    if (water) hasWaterHabit = true;
    created.push({
      id: newId(),
      name: row.name.slice(0, 60),
      days: [...row.days],
      completions: [],
      createdAt: base + index,
      status: 'active',
      color: HABIT_COLORS[(start + created.length) % HABIT_COLORS.length],
      ...(water ? { tracking: 'water', icon: 'droplet', waterGoalMl: S.settings.prefs.waterGoalMl } : {}),
      ...(row.weeklyGoal ? { weeklyGoal: row.weeklyGoal } : {}),
    });
  });
  if (!created.length) {
    return toast('Você já tem um hábito de água cadastrado.', 'info');
  }
  S.habits.push(...created);
  ui.dlg = null;
  const saved = saveSlices('habits');
  render();
  if (!saved) return;
  const ids = new Set(created.map((habit) => habit.id));
  toast(`${created.length} ${plural(created.length, 'hábito criado', 'hábitos criados')}.`, 'action', () => {
    S.habits = S.habits.filter((habit) => !ids.has(habit.id));
    commit('habits');
  });
}
