import { $, h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { isoDay, shortDate } from '../utils/dates.js';
import { hasCurrentCycleDataConsent } from '../services/cycle-consent.js';
import {
  filterTrashEntries,
  isTrashExpired,
  sortTrashEntriesByExpiry,
  TRASH_CATEGORIES,
  trashDaysRemaining,
  trashEntryCategory,
  trashEntryDisplay,
} from '../features/trash/model.js';
import { plural } from './core.js';
import { confirmInDialog } from './dialogs.js';
import { Persist } from './persistence.js';
import { render } from './render.js';
import { toast } from './samples-backup.js';
import { areaAvailable, areaEmpty, expenseTitle } from './shell.js';
import { categoryEntries } from './state-categories.js';
import {
  accountSession,
  defaults,
  normalizeSlice,
  S,
  sameJsonValue,
  setS,
  settingsDraftDirty,
  SLICES,
  syncState,
  ui,
} from './state.js';

// Ajustes: dados, importação antiga, lixeira e apagar dados
function setLegacyImportError(message) {
  ui.legacyImport.error = message;
  ui.legacyImport.busy = false;
  render();
}
let legacyImportModulesPromise;
function loadLegacyImportModules() {
  if (!legacyImportModulesPromise) {
    legacyImportModulesPromise = Promise.all([
      import('../data/legacy-import.js'),
      import('../data/legacy-import-model.js'),
    ])
      .then(([importer, model]) => ({ ...importer, ...model }))
      .catch((error) => {
        legacyImportModulesPromise = null;
        throw error;
      });
  }
  return legacyImportModulesPromise;
}
async function prepareLegacyImportPreview(migration, sources, vaultCount) {
  const { prepareLegacyImport } = await loadLegacyImportModules();
  const browserData = migration.browserData;
  const sourceCounts = {
    browser: Object.keys(browserData.plain).length,
    encryptedBrowser: Object.keys(browserData.encrypted).length,
    vault: vaultCount,
  };
  const currentState = JSON.parse(JSON.stringify(S));
  const plan = prepareLegacyImport({
    currentState,
    sources,
    defaults: defaults(),
    normalizeSlice,
  });
  migration.preview = {
    browserData,
    currentState,
    plan,
    sourceCounts,
  };
  browserData.plain = {};
  browserData.encrypted = {};
  migration.browserData = null;
  migration.discovery = null;
  migration.step = plan.slices.length ? 'review' : 'empty';
}
export async function discoverLegacyImport() {
  if (!accountSession || !Persist.store || ui.legacyImport.busy) return;
  ui.legacyImport = {
    step: 'start',
    browserData: null,
    discovery: null,
    preview: null,
    error: '',
    busy: true,
    completed: false,
    cleanup: null,
    cleanupConfirmed: false,
  };
  render();
  try {
    const { inspectLegacySources, scanLegacyBrowserStorage } = await loadLegacyImportModules();
    const browserData = scanLegacyBrowserStorage(window.localStorage, accountSession.user.id);
    const discovery = await inspectLegacySources({
      client: accountSession.client,
      userId: accountSession.user.id,
      browserData,
    });
    const migration = ui.legacyImport;
    migration.browserData = browserData;
    migration.discovery = discovery;
    if (discovery.requiresUnlock) {
      migration.step = 'unlock';
    } else {
      await prepareLegacyImportPreview(migration, discovery.sources, discovery.vaultCount);
    }
  } catch (error) {
    console.error('Aurora: a busca por dados antigos não foi concluída.', error);
    ui.legacyImport.error =
      error instanceof Error ? error.message : 'Não foi possível localizar os dados antigos. Eles foram preservados.';
  } finally {
    ui.legacyImport.busy = false;
    render();
  }
}
export async function unlockLegacyImport() {
  const migration = ui.legacyImport;
  if (!accountSession || !migration.discovery?.requiresUnlock || migration.busy) return;
  const passwordInput = $('#legacy-vault-password');
  const password = passwordInput?.value || '';
  if (passwordInput) passwordInput.value = '';
  migration.busy = true;
  migration.error = '';
  render();
  try {
    const { unlockLegacySources } = await loadLegacyImportModules();
    const { sources, vaultCount } = await unlockLegacySources({
      discovery: migration.discovery,
      userId: accountSession.user.id,
      password,
    });
    await prepareLegacyImportPreview(migration, sources, vaultCount);
  } catch (error) {
    console.error('Aurora: o cofre antigo não pôde ser desbloqueado para importação.', error);
    migration.error =
      error instanceof Error ? error.message : 'Não foi possível ler o cofre antigo. Os dados continuam preservados.';
  } finally {
    migration.busy = false;
    render();
  }
}
export async function applyLegacyImport() {
  const migration = ui.legacyImport;
  const preview = migration.preview;
  if (!accountSession || !Persist.store || !preview || migration.busy || migration.completed) return;
  if (!sameJsonValue(S, preview.currentState)) {
    migration.preview = null;
    migration.browserData = null;
    migration.discovery = null;
    migration.step = 'start';
    migration.error =
      'Os dados da conta mudaram desde a análise. Analise novamente; nenhuma cópia antiga foi alterada.';
    render();
    return;
  }
  if (settingsDraftDirty() || ui.profileDraft || ui.dlg) {
    setLegacyImportError('Salve ou feche as alterações abertas antes de importar. Nenhuma origem antiga foi alterada.');
    return;
  }
  let hasAllExpectedRecords;
  try {
    ({ hasAllExpectedRecords } = await loadLegacyImportModules());
  } catch (error) {
    console.error('Aurora: não foi possível carregar o verificador da importação antiga.', error);
    setLegacyImportError(
      'Não foi possível carregar a verificação de dados antigos. As cópias foram preservadas; tente novamente.',
    );
    return;
  }
  const addedTotal = Object.values(preview.plan.added).reduce((sum, count) => sum + count, 0);
  if (!hasCurrentCycleDataConsent(accountSession?.user)) {
    setLegacyImportError(
      'Antes de importar dados antigos, registre o consentimento específico de Ciclo. A importação substitui tabelas da conta e precisa preservar os dados de saúde que possam existir.',
    );
    return;
  }
  if (
    !(await confirmInDialog(
      `Importar os dados antigos para esta conta? A prévia encontrou ${addedTotal} novo(s) registro(s), além de configurações que possam ser recuperadas. Dados atuais desta conta serão mantidos e não haverá duplicação por ID. Os dados antigos só serão apagados depois de nova confirmação.`,
    ))
  )
    return;
  if (ui.persistBlocked.size || Object.keys(ui.integrityIssues).length) {
    setLegacyImportError(
      'A conta atual tem dados bloqueados para gravação. Resolva a integridade dos dados antes de importar; nenhuma origem antiga foi alterada.',
    );
    return;
  }
  if (!(await Persist.flush())) {
    setLegacyImportError('Há alterações da conta ainda não confirmadas. Salve ou resolva os erros antes de importar.');
    return;
  }
  if (!sameJsonValue(S, preview.currentState) || settingsDraftDirty() || ui.profileDraft || ui.dlg) {
    migration.preview = null;
    migration.browserData = null;
    migration.discovery = null;
    migration.step = 'start';
    migration.error =
      'Os dados da conta mudaram desde a análise. Analise novamente; nenhuma cópia antiga foi alterada.';
    render();
    return;
  }
  if (navigator.onLine === false) {
    setLegacyImportError('Sem conexão: a importação não foi gravada. Os dados antigos continuam preservados.');
    return;
  }

  migration.busy = true;
  migration.error = '';
  Persist.replacing = true;
  render();
  try {
    if (!sameJsonValue(S, preview.plan.state)) {
      await Persist.store.save(preview.plan.state);
    }
    const loaded = await Persist.store.load();
    const confirmed = {};
    for (const slice of SLICES) {
      const normalized = normalizeSlice(slice, loaded[slice] ?? defaults()[slice]);
      if (normalized.invalidCount) {
        throw new Error(
          `A conferência encontrou dados incompatíveis em ${slice}. A importação não foi confirmada; mantenha as cópias antigas.`,
        );
      }
      confirmed[slice] = normalized.value;
    }
    const missing = hasAllExpectedRecords(preview.plan.state, confirmed);
    if (missing) {
      throw new Error(
        `A conferência não encontrou todos os registros esperados em ${missing}. A importação não foi confirmada; mantenha as cópias antigas.`,
      );
    }
    setS(confirmed);
    Persist.rawTables = Persist.store.rawTables;
    Persist.confirmedState = JSON.parse(JSON.stringify(confirmed));
    Persist.pendingSnapshot = null;
    ui.persistFailed.clear();
    ui.persistBlocked.clear();
    syncState.pending.clear();
    syncState.failed.clear();
    syncState.conflicts.clear();
    ui.settingsDraft = null;
    ui.settingsDraftBase = null;
    preview.plan.state = null;
    preview.currentState = null;
    preview.browserData.plain = {};
    preview.browserData.encrypted = {};
    migration.browserData = null;
    migration.discovery = null;
    migration.completed = true;
    migration.step = 'verified';
    migration.cleanupConfirmed = false;
    toast('Importação gravada e conferida na conta.', 'info');
  } catch (error) {
    console.error('Aurora: a importação relacional dos dados antigos não foi confirmada.', error);
    migration.error =
      error instanceof Error
        ? error.message
        : 'Não foi possível confirmar a importação. Os dados antigos foram preservados; você pode analisar e tentar novamente.';
  } finally {
    Persist.replacing = false;
    migration.busy = false;
    render();
  }
}
export async function clearLegacyBrowserData() {
  const migration = ui.legacyImport;
  const preview = migration.preview;
  const snapshot = preview?.browserData?.snapshot;
  if (!migration.completed || !snapshot || !Object.keys(snapshot).length || migration.busy) return;
  if (!migration.cleanupConfirmed) {
    migration.error = 'Confirme que revisou os dados importados antes de remover as cópias deste navegador.';
    render();
    return;
  }
  migration.cleanupConfirmed = false;
  let result;
  try {
    const { clearImportedBrowserStorage } = await loadLegacyImportModules();
    result = clearImportedBrowserStorage(window.localStorage, snapshot);
  } catch (error) {
    console.error('Aurora: não foi possível preparar a limpeza das cópias antigas.', error);
    setLegacyImportError(
      error instanceof Error ? error.message : 'Não foi possível limpar as cópias antigas; elas continuam preservadas.',
    );
    return;
  }
  result.removed.forEach((key) => {
    delete snapshot[key];
  });
  if (result.changed.length) {
    migration.preview = null;
    migration.completed = false;
    migration.step = 'start';
    migration.error = `${result.removed.length} chave(s) foram apagadas, mas ${result.changed.length} mudaram depois da análise. Analise novamente antes de continuar; essas cópias não foram removidas.`;
  } else if (result.failed.length) {
    preview.cleanup = {
      failed: result.failed.length,
      changed: 0,
      message: `${result.removed.length} chave(s) apagadas. Não foi possível apagar ${result.failed.length}; você pode tentar novamente.`,
    };
  } else {
    preview.cleanup = {
      failed: 0,
      changed: 0,
      message: `${result.removed.length} chave(s) antiga(s) apagadas deste navegador. O cofre antigo e os dados da sua conta continuam preservados.`,
    };
  }
  render();
}
export function trashResultsHtml(p) {
  const activeEntries = sortTrashEntriesByExpiry(p.trash.filter((entry) => !isTrashExpired(entry)));
  if (!activeEntries.length) {
    return areaEmpty(
      'A lixeira está vazia.',
      'Quando você apagar uma tarefa, um gasto, um dia do Diário ou outro item, ele fica aqui por 30 dias para você trazer de volta.',
      null,
      'trash',
      'h3',
      'settings-trash-empty',
    );
  }
  const filtered = filterTrashEntries(activeEntries, { category: ui.trashFilter, query: ui.trashQuery });
  if (!filtered.length) {
    return h`<div class="settings-trash-no-match" role="status">
      <p>Nenhum item encontrado com esse filtro.</p>
      <button type="button" class="btn sm" data-action="trash-search-clear">Limpar filtros</button>
    </div>`;
  }
  return h`<ul class="list trash-list">${filtered.map((entry) => {
    const days = trashDaysRemaining(entry);
    const info = trashEntryDisplay(entry);
    return h`<li class="settings-trash-entry">
      <span class="settings-trash-icon" data-tone="${info.tone}" aria-hidden="true">${icon(info.icon, 18)}</span>
      <div class="grow">
        <div class="settings-trash-title-row">
          <div class="ttl">${info.title}</div>
          <span class="settings-trash-badge" data-tone="${info.tone}">${info.badgeLabel}</span>
          ${info.recordCount > 1 ? h`<span class="settings-trash-extra">${info.recordCount} registros</span>` : ''}
        </div>
        <div class="settings-trash-meta">
          <span class="small muted">Excluído em ${shortDate(isoDay(entry.deletedAt))}</span>
          <span class="settings-trash-expiry${days <= 7 ? ' is-urgent' : ''}">${days} ${plural(days, 'dia restante', 'dias restantes')}</span>
        </div>
      </div>
      <div class="settings-trash-actions">
        <button type="button" class="btn sm" data-action="trash-restore" data-id="${entry.id}"
          aria-label="Restaurar ${info.title}">${icon('undo', 14)}Restaurar</button>
        <button type="button" class="ibtn settings-trash-delete" data-action="trash-delete-permanent"
          data-id="${entry.id}" aria-label="Excluir ${info.title} permanentemente"
          title="Excluir permanentemente">${icon('trash', 16)}</button>
      </div>
    </li>`;
  })}</ul>`;
}
export function dataSettings(p) {
  const integritySlices = Object.keys(ui.integrityIssues);
  const trashEntries = sortTrashEntriesByExpiry(p.trash.filter((entry) => !isTrashExpired(entry)));
  const categoryCounts = new Map();
  trashEntries.forEach((entry) => {
    const category = trashEntryCategory(entry);
    categoryCounts.set(category, (categoryCounts.get(category) || 0) + 1);
  });
  const activeFilter =
    ui.trashFilter !== 'all' && !categoryCounts.get(ui.trashFilter) ? 'all' : ui.trashFilter || 'all';
  if (activeFilter !== ui.trashFilter) ui.trashFilter = activeFilter;
  const visibleCategories = TRASH_CATEGORIES.filter(
    (category) => category.id === 'all' || (categoryCounts.get(category.id) || 0) > 0,
  );
  const filteredEntries = filterTrashEntries(trashEntries, { category: activeFilter, query: ui.trashQuery });
  const isFiltered = activeFilter !== 'all' || Boolean(ui.trashQuery.trim());
  const summaryStats = [
    ['Tarefas', S.tasks.length, 'calendarCheck', 'planning'],
    ['Hábitos', S.habits.length, 'check', 'habits'],
    ['Lançamentos', S.finance.tx.length, 'wallet', 'finances'],
    // Escondido para quem não tem Ciclo, a menos que ainda haja registros guardados.
    ...(areaAvailable('cycle') || S.cycle.length ? [['Ciclo', S.cycle.length, 'heart', 'cycle']] : []),
    ['Na lixeira', trashEntries.length, 'trash', 'neutral'],
  ];
  return h`<section class="card settings-section-card settings-data-overview"
    aria-labelledby="settings-data-overview-title">
    <div class="settings-section-heading"><div><h2
      id="settings-data-overview-title">Gerenciar seus dados</h2><p>Veja o resumo dos registros da sua conta, recupere itens excluídos ou limpe os dados quando precisar.</p></div></div>
    <ul class="settings-data-summary" aria-label="Resumo dos registros na conta">${summaryStats.map(
      ([label, count, ic, tone]) =>
        h`<li class="settings-data-stat" data-tone="${tone}"><span class="settings-data-stat-icon" aria-hidden="true">${icon(ic, 16)}</span><div><b>${count}</b><span>${label}</span></div></li>`,
    )}</ul>
    ${
      integritySlices.length
        ? h`<div class="notice warn"
      role="alert"><span>Há dados com formato inválido em ${integritySlices.join(', ')}. Os dados originais foram preservados e não serão sobrescritos. Baixe uma cópia de recuperação antes de buscar ajuda.</span><button
      type="button" class="btn sm"
      data-action="recovery-export">${icon('download', 18)}Baixar cópia de recuperação</button></div>`
        : ''
    }
  </section>
    <section class="card settings-section-card settings-data-trash" aria-labelledby="trash-title">
      <div class="settings-section-heading settings-trash-header">
        <div><h2 id="trash-title" tabindex="-1">Lixeira <span
          class="settings-data-count">${trashEntries.length}</span></h2><p>Itens excluídos podem ser restaurados por até 30 dias. Os que vencem primeiro aparecem no topo.</p></div>
        ${
          trashEntries.length
            ? h`<div class="settings-trash-bulk">
              <button type="button" class="btn sm" data-action="trash-restore-all" ${filteredEntries.length ? '' : raw('disabled')}>${icon('undo', 15)}${isFiltered ? 'Restaurar os filtrados' : 'Restaurar tudo'}</button>
              <button type="button" class="btn sm danger-outline" data-action="trash-empty" ${filteredEntries.length ? '' : raw('disabled')}>${icon('trash', 15)}${isFiltered ? 'Apagar os filtrados' : 'Esvaziar a lixeira'}</button>
            </div>`
            : ''
        }
      </div>
      ${
        trashEntries.length
          ? h`<div class="settings-trash-toolbar">
            ${
              visibleCategories.length > 1
                ? h`<div class="settings-trash-filters" role="group" aria-label="Filtrar lixeira por área">${visibleCategories.map(
                    (category) => {
                      const count = category.id === 'all' ? trashEntries.length : categoryCounts.get(category.id) || 0;
                      return h`<button type="button" class="chip trash-filter-pill" data-action="trash-filter"
                        data-trash-category="${category.id}" aria-pressed="${String(activeFilter === category.id)}">${category.label} <span
                        class="trash-filter-count">${count}</span></button>`;
                    },
                  )}</div>`
                : ''
            }
            <div class="settings-trash-search">
              <span class="settings-trash-search-icon" aria-hidden="true">${icon('search', 16)}</span>
              <input id="trash-search" type="search" data-input="trash-search" value="${ui.trashQuery}"
                placeholder="Buscar na lixeira…" aria-label="Buscar na lixeira" autocomplete="off">
              <button type="button" id="trash-search-clear" class="ibtn settings-trash-search-clear"
                data-action="trash-search-clear" aria-label="Limpar busca" ${ui.trashQuery.trim() ? '' : raw('hidden')}>${icon('close', 14)}</button>
            </div>
          </div>`
          : ''
      }
      <div id="trash-results">${trashResultsHtml(p)}</div>
    </section>
    ${
      ui.demo
        ? ''
        : h`<section class="card settings-section-card settings-data-care" aria-labelledby="settings-care-title">
      <div class="settings-section-heading"><div><h2
        id="settings-care-title">Limpar dados da conta</h2><p>Apaga seus registros e preferências no Aurora, mas mantém sua conta e seu acesso.</p></div></div>
      <div class="settings-data-care-actions">
        <section class="settings-data-action settings-data-danger" aria-labelledby="settings-delete-title">
          <h3 id="settings-delete-title">${icon('trash', 18)}O que será apagado</h3>
          ${relationalDataWipeScope()}
          <p class="small muted">Cópias antigas ainda não importadas serão preservadas.</p>
          <button type="button" class="btn danger" data-action="wipe-ask">Apagar dados e manter a conta</button>
        </section>
      </div>
    </section>`
    }`;
}
export function relationalDataWipeScope() {
  return h`<ul class="settings-data-scope" aria-label="Dados que serão apagados">
    <li>Tarefas, listas, etiquetas, registros diários e revisões semanais.</li>
    <li>Hábitos, registros de água e treinos.</li>
    <li>Finanças: contas, lançamentos, orçamentos, metas e recorrências.</li>
    <li>Registros do Ciclo, pesagens e itens da lixeira.</li>
    <li>Perfil, preferências e configuração de notificações.</li>
  </ul>`;
}

// Suas categorias (protótipo): as categorias de Finanças e de Tarefas, com o editor de categoria.
export function categoriesSettings() {
  const finRows = [
    ...categoryEntries('out').map((cat) => ({ ...cat, kind: 'out', kindLabel: 'Saída' })),
    ...categoryEntries('in').map((cat) => ({ ...cat, kind: 'in', kindLabel: 'Entrada' })),
  ];
  const groupCounts = new Map();
  S.tasks.forEach((task) => {
    if (!task.groupTitle) return;
    groupCounts.set(task.groupTitle, (groupCounts.get(task.groupTitle) || 0) + 1);
  });
  const taskGroups = [...groupCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  return h`<section class="card settings-section-card" aria-labelledby="settings-cats-title">
    <h3 id="settings-cats-title" class="aj-subhead">${icon('menuCashCoin', 16)} Finanças</h3>
    <ul class="ajustes-cat-list">
      ${finRows.map(
        (cat) =>
          h`<li class="ajustes-cat-row"><span class="dot sm" style="--bg:${cat.color}" aria-hidden="true">${icon(
            cat.icon || 'tag',
            14,
          )}</span><span class="ajustes-cat-name">${cat.kind === 'out' ? expenseTitle(cat.name) : cat.name}</span><span
            class="ajustes-cat-sub">${cat.kindLabel}${cat.subcategories?.length ? ` · ${cat.subcategories.length} subcategorias` : ''}</span><button
            type="button" class="ibtn ajustes-cat-edit" data-action="category-edit" data-kind="${cat.kind}"
            data-name="${cat.name}" aria-label="Personalizar categoria ${cat.name}">${icon('pencil', 15)}</button></li>`,
      )}
    </ul>
    <h3 class="aj-subhead" style="margin-top:16px">${icon('menuListCheck', 16)} Tarefas</h3>
    <ul class="ajustes-cat-list">
      ${
        taskGroups.length
          ? taskGroups.map(
              (group) =>
                h`<li class="ajustes-cat-row"><span class="dot sm" style="--bg:var(--terracota)" aria-hidden="true">${icon(
                  'list',
                  14,
                )}</span><span class="ajustes-cat-name">${group.name}</span><span class="ajustes-cat-sub">${group.count} ${plural(group.count, 'tarefa', 'tarefas')}</span></li>`,
            )
          : h`<li class="ajustes-cat-row"><span class="ajustes-cat-sub">Nenhum grupo de tarefas ainda. Grupos aparecem aqui quando você organiza tarefas.</span></li>`
      }
    </ul>
    <p class="aj-note">O Aurora não impõe categorias: esta é a sua lista. Para criar outra, use o “+ Nova” na folha de lançamento ou de tarefa; para ajustar nome, cor ou ícone, toque no lápis.</p>
  </section>`;
}
