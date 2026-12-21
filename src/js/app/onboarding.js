import { h, raw } from '../utils/dom.js';
import { exportTablesWithData, hasCycleData } from '../features/export/bundle.js';
import { RESTORE_AREAS, restoreAreasIn } from '../features/backup/restore-plan.js';
import { icon } from '../utils/icons.js';
import { hexOk, PALETTES } from '../features/appearance/palettes.js';
import { CAT_ICONS, categoryLeafName, LIST_COLORS, norm } from './core.js';
import {
  closeBtn,
  dlgActionConfirm,
  dlgCapture,
  dlgTomorrowPick,
  dlgHomeArrange,
  dlgHomeMood,
  dlgDiaryList,
  dlgHabitsPause,
  dlgConfirmation,
  dlgCycleLog,
  dlgCyclePeriod,
  dlgCycleReport,
  dlgHabitBulk,
  dlgHabitEdit,
  dlgReleaseNotes,
  dlgSearch,
  dlgTask,
  dlgTaskBulk,
  dlgWipe,
  dlgWipeComplete,
  dlgWrap,
} from './dialogs.js';
import { dlgRoutine } from './dialogs-my-day.js';
import { dlgTx } from './finance-dialogs.js';
import { dlgBodyWeight, dlgHabitDetail, dlgHabitOtherDay } from './habit-other-day.js';
import { dlgListInvite, dlgListShare } from './shared-lists.js';
import { recList } from './finance-extras.js';
import { commit } from './persistence.js';
import { toast } from './samples-backup.js';
import { dlgNavMenu } from './nav-menu.js';
import { areaAvailable, dlgAppMenu } from './shell.js';
import { S, ui } from './state.js';
import { SIGNUP_TRACKING_OPTIONS } from '../features/onboarding/signup-tracking.js';

// Primeiro acesso: no máximo dois passos curtos. As opções são as mesmas do cadastro por e-mail
// ("O que você quer acompanhar?"); quem já respondeu lá vê só a escolha da cor.
export const ONBOARDING_AREAS = SIGNUP_TRACKING_OPTIONS;
function dlgOnboard() {
  const d = ui.dlg.d;
  const single = Boolean(d.single);
  const total = single ? 1 : 2;
  const st = single ? 1 : Math.min(1, Math.max(0, Number(d.step) || 0));
  const position = single ? 1 : st + 1;
  const onboardingAreas = ONBOARDING_AREAS.filter((area) => areaAvailable(area.id));
  const dots =
    total > 1
      ? h`<div class="steps" aria-label="Passo ${position} de ${total}">${Array.from(
          { length: total },
          (_, i) => h`<i class="${i < position ? 'on' : ''}"></i>`,
        )}</div>`
      : '';
  let body, foot;
  if (st === 0) {
    body = h`${dots}<div class="wiz-h"><span class="onboard-kicker">Boas-vindas ao Aurora</span><h2
      id="dt">O que você quer acompanhar?</h2></div>
      <div class="onboard-areas" role="group" aria-labelledby="dt">${onboardingAreas.map(
        (area) => h`<button type="button"
        class="opt onboard-area" data-area="${area.id}" aria-pressed="${!!d.areas[area.id]}" data-action="ob-area"
        data-v="${area.id}"><span class="tx"><b>${area.title}</b><span>${area.description}</span></span><span
        class="tick">${icon('check', 15)}</span></button>`,
      )}</div>
      <p class="onboard-note">Tarefas e o seu dia já vêm junto. Dá para mudar depois em Ajustes.</p>`;
    foot = h`<button class="btn back" data-action="ob-skip">Pular</button><button class="btn primary"
      data-action="ob-next">Continuar</button>`;
  } else {
    body = h`${dots}<div class="wiz-h">${
      single ? h`<span class="onboard-kicker">Sua conta está pronta</span>` : ''
    }<h2 id="dt">Escolha a cor do seu Aurora</h2><p>Dá para trocar quando quiser em Ajustes.</p></div>
      <div class="onboard-theme"><div class="swatches" role="group" aria-labelledby="dt">${Object.entries(PALETTES).map(
        ([key, [name, color]]) => h`<button type="button" class="swatch"
        aria-pressed="${d.theme === key}" data-action="ob-theme" data-v="${key}"><i
        style="background:${color}"></i>${name}</button>`,
      )}</div></div>`;
    foot = single
      ? h`<button class="btn back" data-action="ob-skip">Pular</button><button class="btn primary"
      data-action="ob-finish">Começar</button>`
      : h`<button class="btn back" data-action="ob-back">Voltar</button><button class="btn primary"
      data-action="ob-finish">Começar</button>`;
  }
  return dlgWrap(body, foot, 'onboard-dialog');
}
function dlgExport() {
  if (Object.keys(ui.integrityIssues).length) {
    return dlgWrap(
      h`<div class="head head-nowrap"><h2 id="dt">Backup indisponível</h2>${closeBtn}</div><p class="notice warn"
        role="alert">Alguns dados estão num formato que o Aurora não reconhece, então o backup ficaria incompleto. Baixe a cópia de recuperação, que guarda tudo como está.</p>`,
      h`<button class="btn" data-action="recovery-export">Baixar cópia de recuperação</button><button class="btn back"
        data-action="dlg-close">Fechar</button>`,
    );
  }
  return dlgWrap(
    h`<div class="head head-nowrap"><h2
      id="dt">${ui.dlg.d.kind === 'csv' ? 'Seus lançamentos' : 'Seu backup'}</h2>${closeBtn}</div>
    <p class="small muted">${ui.dlg.d.kind === 'csv' ? 'O download direto não está disponível aqui. Copie o texto e salve em um arquivo .csv.' : 'O download direto não está disponível aqui. Copie o conteúdo e salve num arquivo .json para restaurar depois.'}</p>
    <textarea id="exp" class="finance-export-json" readonly rows="8">${ui.dlg.d.json}</textarea>`,
    h`<button class="btn back" data-action="dlg-close">Fechar</button><button class="btn primary"
      data-action="copy-export">Copiar</button>`,
  );
}
// Baixar meus dados: uma linha por formato. Os arquivos são montados aqui no aparelho.
function dlgDataExport() {
  const tables = exportTablesWithData(S);
  const integrity = Object.keys(ui.integrityIssues).length > 0;
  const cycle = hasCycleData(S);
  const blocked = integrity ? raw('disabled') : '';
  return dlgWrap(
    h`<div class="head head-nowrap"><div><h2 id="dt">Baixar meus dados</h2><p
      class="small muted">Os arquivos são montados aqui no aparelho e não ficam guardados no Aurora. Eles não têm senha, então guarde num lugar privado.</p></div>${closeBtn}</div>
    ${
      integrity
        ? h`<div class="notice warn" role="alert"><span>Há dados com formato inválido. Baixe a cópia de recuperação antes de baixar tudo.</span><button
          type="button" class="btn sm" data-action="recovery-export">${icon('download', 16)}Baixar cópia de recuperação</button></div>`
        : ''
    }
    <ul class="data-export-options">
      <li class="data-export-option">
        <span class="data-export-mark" aria-hidden="true">${icon('archive', 18)}</span>
        <div><h3>Tudo em um arquivo</h3><p>Planilhas de cada área, ${cycle ? 'o resumo do ciclo em PDF ' : ''}e um backup para restaurar no Aurora, num .zip.</p></div>
        <button type="button" class="btn primary sm" data-action="data-export-zip" ${blocked}>${icon('download', 16)}Baixar .zip</button>
      </li>
      <li class="data-export-option">
        <span class="data-export-mark" aria-hidden="true">${icon('list', 18)}</span>
        <div><h3>Planilha de uma área</h3><p>${
          tables.length
            ? 'Arquivo .csv, que abre no Excel, Numbers ou Google Planilhas.'
            : 'Ainda não há registros para virar planilha.'
        }</p></div>
        ${
          tables.length
            ? h`<div class="data-export-tables" role="group" aria-label="Escolher a planilha">${tables.map(
                (table) => h`<button type="button" class="chip" data-action="data-export-csv"
                  data-k="${table.id}">${table.label}<span class="data-export-count">${table.rows.length}</span></button>`,
              )}</div>`
            : ''
        }
      </li>
      ${
        cycle
          ? h`<li class="data-export-option">
        <span class="data-export-mark" aria-hidden="true">${icon('heart', 18)}</span>
        <div><h3>Resumo do ciclo</h3><p>PDF para levar à consulta, com ciclos, período e sintomas. Não inclui intimidade nem fertilidade.</p></div>
        <button type="button" class="btn sm" data-action="data-export-cycle-pdf">${icon('download', 16)}Baixar PDF</button>
      </li>`
          : ''
      }
      <li class="data-export-option">
        <span class="data-export-mark" aria-hidden="true">${icon('upload', 18)}</span>
        <div><h3>Só o backup</h3><p>O arquivo .json para restaurar seus dados no Aurora, se um dia precisar. Com senha, só abre com ela.</p></div>
        <div class="data-export-actions"><button type="button" class="btn sm" data-action="export" ${blocked}>${icon('download', 16)}Sem senha</button><button
          type="button" class="btn sm" data-action="export-locked-open" ${blocked}>${icon('lock', 16)}Com senha</button></div>
      </li>
      <li class="data-export-option">
        <span class="data-export-mark" aria-hidden="true">${icon('refresh', 18)}</span>
        <div><h3>Restaurar um backup</h3><p>Escolha um arquivo .json do Aurora. Antes de mudar qualquer coisa, você vê o que tem nele.</p></div>
        <label class="btn sm restore-file">${icon('upload', 16)}Escolher arquivo<input type="file" class="sr"
          accept=".json,application/json" data-change="import"></label>
      </li>
    </ul>`,
    h`<button type="button" class="btn back" data-action="dlg-close">Fechar</button>`,
    'data-export-body',
  );
}
// Backup com senha: criar (duas vezes a senha) ou abrir um arquivo com senha. A senha não fica guardada.
function dlgBackupPassword() {
  const unlock = ui.dlg.d.mode === 'unlock';
  return dlgWrap(
    h`<div class="head"><div><h2 id="dt">${unlock ? 'Abrir backup com senha' : 'Backup com senha'}</h2><p class="small muted">${
      unlock
        ? 'Digite a senha que você escolheu ao baixar este backup.'
        : 'Escolha uma senha com pelo menos 8 caracteres. Ela não fica guardada no Aurora: sem ela, o arquivo não abre.'
    }</p></div>${closeBtn}</div>
    <form id="backup-password-form" data-form="backup-password" class="backup-password-form" autocomplete="off">
      <label class="f"><span class="f-label">Senha</span><input type="password" name="password" minlength="8" maxlength="200"
        autocomplete="${unlock ? 'current-password' : 'new-password'}" required></label>
      ${
        unlock
          ? ''
          : h`<label class="f"><span class="f-label">Repita a senha</span><input type="password" name="repeat" minlength="8"
        maxlength="200" autocomplete="new-password" required></label>`
      }
      <p id="backup-password-error" class="field-error" role="alert"></p>
    </form>`,
    h`<button type="button" class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary"
      type="submit" form="backup-password-form">${unlock ? 'Abrir' : 'Baixar com senha'}</button>`,
  );
}
// Restaurar backup: o que o arquivo tem, quais áreas entram e se junta ou troca.
function dlgImport() {
  const p = ui.dlg.d.parsed;
  const available = restoreAreasIn(p);
  const chosen = new Set(ui.dlg.d.areas || available);
  const mode = ui.dlg.d.mode || 'merge';
  const counts = {
    tasks: `${p.tasks.length}`,
    habits: `${p.habits.length} · ${p.water.length} de água`,
    finance: `${p.finance.tx.length} lançamentos · ${p.finance.accounts.length} contas`,
    cycle: `${p.cycle.length} períodos · ${Object.keys(p.cycleLog).length} dias`,
    diary: p.diary ? `${p.diary.length} dias · ${(p.checkins || []).length} check-ins` : 'Não vem neste backup',
    body: `${(p.gym?.logs || []).length} treinos · ${p.weight.length} pesos`,
    settings: 'Tema, listas, categorias e perfil',
  };
  return dlgWrap(
    h`<div class="head"><div><h2 id="dt">Restaurar este backup?</h2><p
      class="small muted">Escolha o que entra e como. Nada muda até você confirmar.</p></div>${closeBtn}</div>
    <fieldset class="restore-mode"><legend>Como restaurar</legend>${[
      ['merge', 'Juntar com o que já tenho', 'Entra só o que falta. Nada da sua conta é apagado.'],
      ['replace', 'Trocar pelo backup', 'As áreas escolhidas ficam iguais ao arquivo.'],
    ].map(
      ([value, label, hint]) =>
        h`<label class="restore-option"><input type="radio" name="restore-mode" data-action="import-mode" value="${value}"
          data-v="${value}" ${mode === value ? raw('checked') : ''}><span><b>${label}</b><small>${hint}</small></span></label>`,
    )}</fieldset>
    <fieldset class="restore-areas"><legend>O que restaurar</legend><ul class="backup-preview">${RESTORE_AREAS.map(
      (area) => {
        const has = available.includes(area.id);
        return h`<li><label class="restore-area${has ? '' : ' is-missing'}"><input type="checkbox" data-action="import-area"
          data-v="${area.id}" ${has && chosen.has(area.id) ? raw('checked') : ''} ${has ? '' : raw('disabled')}><span>${area.label}</span></label><b>${counts[area.id]}</b></li>`;
      },
    )}</ul></fieldset>
    ${
      mode === 'replace'
        ? h`<div class="notice warn" role="alert">${icon('alert', 18)}<span>Trocar apaga o que está hoje nas áreas marcadas e coloca o que está no backup. Para guardar o que você tem hoje, baixe um backup antes.</span></div>`
        : ''
    }`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary"
      data-action="import-apply" ${chosen.size ? '' : raw('disabled')}>${mode === 'replace' ? 'Trocar pelo backup' : 'Juntar ao que tenho'}</button>`,
  );
}
export function listArr(g) {
  return S.settings.cats[g];
}
export function findCategory(g, name, parentName = '') {
  const categories = listArr(g);
  if (parentName) {
    const parent = categories.find((category) => norm(category.name) === norm(parentName));
    return parent?.subcategories?.find((category) => norm(categoryLeafName(category)) === norm(name)) || null;
  }
  return categories.find((category) => norm(category.name) === norm(name)) || null;
}
export function addItem(g, name, parentName = '', color = '', iconName = '') {
  const arr = listArr(g),
    value = String(name || '')
      .trim()
      .slice(0, 30);
  if (!value) return '';
  const parent = String(parentName || '').trim();
  if (parent) {
    const parentEntry = arr.find((category) => norm(category.name) === norm(parent));
    if (parentEntry) {
      const subcategories = Array.isArray(parentEntry.subcategories) ? parentEntry.subcategories : [];
      const existing = subcategories.find((category) => norm(categoryLeafName(category)) === norm(value));
      if (existing) return `${parentEntry.name} > ${categoryLeafName(existing)}`;
      parentEntry.subcategories = [
        ...subcategories,
        {
          name: value,
          color: hexOk(color) ? color : parentEntry.color,
          icon: CAT_ICONS.includes(iconName) ? iconName : parentEntry.icon,
          subcategories: [],
        },
      ];
      return `${parentEntry.name} > ${value}`;
    }
  }
  const ex = arr.find((category) => norm(category.name) === norm(value));
  if (ex) return ex.name;
  arr.push({
    name: value,
    color: hexOk(color) ? color : LIST_COLORS[arr.length % LIST_COLORS.length],
    icon: CAT_ICONS.includes(iconName) ? iconName : 'tag',
    subcategories: [],
  });
  return value;
}
export function replaceCategoryReferences(oldPath, newPath) {
  if (oldPath === newPath) return false;
  if (Object.hasOwn(S.finance.budgets, oldPath) && Object.hasOwn(S.finance.budgets, newPath)) return null;
  let changed = false;
  [S.finance.tx, recList()].forEach((records) =>
    records.forEach((record) => {
      if (record.category === oldPath) {
        record.category = newPath;
        changed = true;
      }
    }),
  );
  S.settings.prefs.financeCategoryRules.forEach((rule) => {
    if (rule.category === oldPath) {
      rule.category = newPath;
      changed = true;
    }
  });
  if (Object.hasOwn(S.finance.budgets, oldPath)) {
    Object.defineProperty(S.finance.budgets, newPath, {
      value: S.finance.budgets[oldPath],
      enumerable: true,
      writable: true,
      configurable: true,
    });
    delete S.finance.budgets[oldPath];
    changed = true;
  }
  const budgetSettings = S.settings.prefs.financeBudgetSettings;
  if (Object.hasOwn(budgetSettings, oldPath)) {
    Object.defineProperty(budgetSettings, newPath, {
      value: budgetSettings[oldPath],
      enumerable: true,
      writable: true,
      configurable: true,
    });
    delete budgetSettings[oldPath];
    changed = true;
  }
  return changed;
}
export function resolveNew(g, d, key) {
  if (d[key] !== '__new') return true;
  const n = String(d.newName || '')
    .trim()
    .slice(0, 30);
  if (!n) {
    toast('Dê um nome para a nova opção.', 'info');
    return false;
  }
  const parentName = String(d.newParent || '').trim();
  d[key] = addItem(g, n, parentName, d.newColor, d.newIcon);
  d.newName = '';
  d.newParent = '';
  d.newColor = '';
  d.newIcon = '';
  commit('settings');
  return true;
}
export const DLG = {
  task: dlgTask,
  taskbulk: dlgTaskBulk,
  habitbulk: dlgHabitBulk,
  'habit-other-day': dlgHabitOtherDay,
  tx: dlgTx,
  'cycle-log': dlgCycleLog,
  'cycle-period': dlgCyclePeriod,
  'cycle-report': dlgCycleReport,
  'habit-edit': dlgHabitEdit,
  search: dlgSearch,
  capture: dlgCapture,
  'tomorrow-pick': dlgTomorrowPick,
  routine: dlgRoutine,
  'home-arrange': dlgHomeArrange,
  'home-mood': dlgHomeMood,
  'diary-list': dlgDiaryList,
  'habits-pause': dlgHabitsPause,
  'habit-detail': dlgHabitDetail,
  'body-weight': dlgBodyWeight,
  'list-share': dlgListShare,
  'list-invite': dlgListInvite,
  'action-confirm': dlgActionConfirm,
  confirmation: dlgConfirmation,
  'release-notes': dlgReleaseNotes,
  wipe: dlgWipe,
  'wipe-complete': dlgWipeComplete,
  onboard: dlgOnboard,
  export: dlgExport,
  'data-export': dlgDataExport,
  import: dlgImport,
  'backup-password': dlgBackupPassword,
  'app-menu': dlgAppMenu,
  'nav-menu': dlgNavMenu,
};
DLG.discard = () =>
  dlgWrap(
    h`<div class="head"><div><h2 id="dt">Descartar alterações?</h2><p
      class="small muted">Há alterações que ainda não foram salvas. Se sair agora, elas serão perdidas.</p></div></div>`,
    h`<button type="button" class="btn" data-action="dlg-keep">Continuar editando</button><button type="button"
      class="btn danger" data-action="dlg-discard">Descartar alterações</button>`,
  );
