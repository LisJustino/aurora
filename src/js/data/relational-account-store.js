import { collectFinanceExtras, withFinanceExtras } from '../features/finance/extras.js';
import { normalizeAccountType } from '../features/finance/accounts.js';
import { isValidHabit } from '../features/habits/model.js';
import { isTaskIconKey, taskIconKey } from '../features/planning/task-icons.js';
import { collectTaskExtras, collectTaskPlan, taskExtrasFor, taskPlanFor } from '../features/planning/task-extras.js';
import { normalizeRemind } from '../features/planning/reminders.js';
import { settleTrash } from '../features/trash/settle-trash.js';
import { inNameOrder, isDeletedInStore } from './list-rows.js';

const TABLES = [
  'profiles',
  'user_settings',
  'task_lists',
  'tags',
  'tasks',
  'subtasks',
  'task_tag_assignments',
  'weekly_reflections',
  'daily_checkins',
  'diary_entries',
  'habits',
  'habit_logs',
  'water_logs',
  'gym_templates',
  'gym_template_exercises',
  'gym_logs',
  'finance_accounts',
  'finance_recurrences',
  'finance_transactions',
  'finance_budgets',
  'finance_goals',
  'cycle_periods',
  'cycle_days',
  'weight_logs',
  'trash_records',
];
const MANAGED_TABLES = [...TABLES];
// Tabelas novas que o banco pode ainda não ter (a migração é aplicada à mão com `npx supabase db push`).
// Enquanto o banco não as devolve na leitura, o app não as manda na gravação, para não travar o resto.
const OPTIONAL_TABLES = new Set(['diary_entries']);
const VERSION_CONFIRMATION_ERROR =
  'O Supabase não confirmou as versões salvas. Verifique se a migration 20261030100000_relational_version_conflict.sql foi aplicada no projeto correto e se apply_relational_changes(jsonb) retorna jsonb. A gravação pode ter sido concluída; recarregue os dados da conta antes de tentar novamente.';
const versionId = (table, row) => (table === 'profiles' || table === 'user_settings' ? row.user_id : row.id);
let snapshotFallbackWarned = false;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const uuidLike = (value) => typeof value === 'string' && UUID.test(value);
const localDate = (timestamp) => {
  const date = new Date(timestamp);
  const pad = (part) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
const toIso = (value) => (value == null ? null : new Date(value).toISOString());
const fromIso = (value) => (value == null ? null : Date.parse(value));
const sortObject = (value) => {
  if (Array.isArray(value)) return value.map((item) => sortObject(item));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, sortObject(item)]),
    );
  }
  return value;
};
const rowSignature = (row) => {
  const data = { ...(row || {}) };
  delete data.updated_at;
  delete data.expected_updated_at;
  return JSON.stringify(sortObject(data));
};
const includeActive = (row) => !row.deleted_at;
const dateMonth = (month) => `${month}-01`;
const timeOnly = (time) => (time ? String(time).slice(0, 5) : '');
const monthFromDate = (value) => (value ? String(value).slice(0, 7) : '');
const numeric = (value) => {
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new Error('O banco retornou um valor numérico fora do limite seguro.');
  return number;
};

function getIdMap() {
  return new Map(TABLES.map((table) => [table, new Map()]));
}

function idFor(idMap, table, sourceId) {
  const key = String(sourceId);
  if (uuidLike(key)) return key;
  const map = idMap.get(table);
  if (map.has(key)) return map.get(key);
  const id = crypto.randomUUID();
  map.set(key, id);
  return id;
}

function sourceId(idMap, table, databaseId) {
  const map = idMap.get(table);
  for (const [source, id] of map) {
    if (id === databaseId) return source;
  }
  return databaseId;
}

function rowId(idMap, table, userId, sourceIdValue, extra = {}) {
  const source = String(sourceIdValue);
  return {
    id: idFor(idMap, table, source),
    user_id: userId,
    legacy_id: uuidLike(source) ? null : source,
    updated_at: toIso(Date.now()),
    ...extra,
  };
}

function diffTableRows(previousRows = [], nextRows = []) {
  const previousMap = new Map((previousRows || []).map((row) => [row.id, row]));
  const nextMap = new Map((nextRows || []).map((row) => [row.id, row]));
  const changed = [];

  for (const row of nextRows) {
    const previous = previousMap.get(row.id);
    if (!previous || rowSignature(previous) !== rowSignature(row)) {
      changed.push(row);
    }
  }

  for (const [id, row] of previousMap) {
    if (!nextMap.has(id)) {
      changed.push({ ...row, updated_at: toIso(Date.now()), deleted_at: toIso(Date.now()) });
    }
  }

  return changed;
}

function databaseId(idMap, table, appId) {
  return appId == null || appId === '' ? null : idFor(idMap, table, appId);
}

function queryError(table, error) {
  console.error(`Aurora: a leitura relacional de ${table} falhou.`, error);
  throw new Error(
    'Não foi possível carregar todos os dados da conta. Tente novamente quando a conexão estiver estável.',
  );
}

async function legacyLoad(client, includeCycle) {
  const result = await Promise.all(
    TABLES.map(async (table) => {
      if (!includeCycle && ['cycle_periods', 'cycle_days'].includes(table)) return [table, []];
      if (OPTIONAL_TABLES.has(table)) {
        try {
          return [table, await selectAll(client, table, { excludeCycleTrash: !includeCycle })];
        } catch {
          return [table, null];
        }
      }
      return [table, await selectAll(client, table, { excludeCycleTrash: !includeCycle })];
    }),
  );
  return Object.fromEntries(result);
}

async function loadTables(client, includeCycle, prefetchedAccountLoad = null) {
  if (typeof client.rpc !== 'function') return legacyLoad(client, includeCycle);

  let rpcResult = null;
  if (prefetchedAccountLoad && prefetchedAccountLoad.includeCycle === includeCycle && prefetchedAccountLoad.promise) {
    rpcResult = await prefetchedAccountLoad.promise;
  }
  const { data, error } =
    rpcResult && typeof rpcResult === 'object'
      ? rpcResult
      : await client.rpc('load_relational_account', {
          p_include_cycle: includeCycle,
        });
  if (error) {
    if (error.code !== 'PGRST202') {
      console.error('Aurora: a leitura relacional agrupada falhou.', error);
      throw new Error(
        'Não foi possível carregar todos os dados da conta. Tente novamente quando a conexão estiver estável.',
      );
    }
    if (!snapshotFallbackWarned) {
      snapshotFallbackWarned = true;
      console.warn('Aurora: a leitura agrupada ainda não está disponível; usando consultas compatíveis.', error);
    }
    return legacyLoad(client, includeCycle);
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    console.error('Aurora: a leitura relacional agrupada retornou um formato inválido.');
    throw new Error(
      'Não foi possível carregar todos os dados da conta. Tente novamente quando a conexão estiver estável.',
    );
  }
  const tables = {};
  for (const table of TABLES) {
    if (OPTIONAL_TABLES.has(table) && !Array.isArray(data[table])) {
      tables[table] = null;
      continue;
    }
    if (!Array.isArray(data[table])) {
      console.error(`Aurora: a leitura relacional agrupada não retornou a tabela ${table}.`);
      throw new Error(
        'Não foi possível carregar todos os dados da conta. Tente novamente quando a conexão estiver estável.',
      );
    }
    tables[table] = data[table];
  }
  return tables;
}

async function selectAll(client, table, { excludeCycleTrash = false } = {}) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    let query = client.from(table).select('*');
    if (excludeCycleTrash && table === 'trash_records') {
      query = query.not('collection', 'in', '("cycle","cycleLog")');
    }
    const { data, error } = await query.range(from, from + 999);
    if (error) queryError(table, error);
    rows.push(...(data || []));
    if (!data || data.length < 1000) return rows;
  }
}

function pushRow(target, table, row) {
  if (!target.has(table)) target.set(table, []);
  target.get(table).push(row);
}

function recordsForTrash(settings) {
  return Array.isArray(settings?.prefs?.trash) ? settings.prefs.trash : [];
}

function activeTrashRows(settings, userId, idMap, lookupEntityId) {
  const rows = [];
  recordsForTrash(settings).forEach((entry) => {
    if (!entry || !Array.isArray(entry.records)) return;
    entry.records.forEach((record, index) => {
      const entity = trashEntity(record);
      if (!entity) return;
      const id = lookupEntityId(entity.table, entity.sourceId);
      rows.push(
        rowId(idMap, 'trash_records', userId, `${entry.id}|${index}|${record.collection}|${record.key}`, {
          entry_legacy_id: entry.id,
          collection: record.collection,
          record_key: String(record.key),
          record_index: index,
          label: String(entry.label || 'Registro removido').slice(0, 160),
          entity_table: entity.table,
          entity_id: id,
          removed_at: toIso(entry.deletedAt),
          is_test_data: false,
          deleted_at: null,
        }),
      );
    });
  });
  return rows;
}

function trashEntity(record) {
  const mapping = {
    tasks: ['tasks', record?.value?.id],
    habits: ['habits', record?.value?.id],
    water: ['water_logs', record?.value?.id],
    cycleLog: ['cycle_days', record?.key],
    cycle: ['cycle_periods', record?.key],
    'finance.accounts': ['finance_accounts', record?.value?.id],
    'finance.tx': ['finance_transactions', record?.value?.id],
    'finance.budgets': ['finance_budgets', record?.key],
    'finance.goals': ['finance_goals', record?.value?.id],
    'finance.recurring': ['finance_recurrences', record?.value?.id],
  }[record?.collection];
  return mapping && mapping[1] != null ? { table: mapping[0], sourceId: mapping[1] } : null;
}

function deletedAtFor(settings, collection, sourceIdValue) {
  for (const entry of recordsForTrash(settings)) {
    for (const record of entry.records || []) {
      if (record.collection === collection && String(record.key) === String(sourceIdValue)) {
        return toIso(entry.deletedAt);
      }
    }
  }
  return null;
}

function indexForTrash(settings, collection) {
  const map = new Map();
  recordsForTrash(settings).forEach((entry) => {
    for (const record of entry.records || []) {
      if (record.collection === collection) map.set(String(record.key), record);
    }
  });
  return map;
}

function buildRows(userId, state, idMap) {
  const rows = new Map();
  const settings = state.settings;
  const habits = [...(state.habits || [])];
  indexForTrash(settings, 'habits').forEach((record) => {
    if (!habits.some((item) => item.id === record.value.id)) habits.push(record.value);
  });
  const trashedTaskRecords = [...indexForTrash(settings, 'tasks').values()];
  const allTasks = [...(state.tasks || []), ...trashedTaskRecords.map((record) => record.value)];
  const listIds = new Map();
  const pushList = ({ id, name, color, folder }, deletedAt = null) => {
    if (id) idMap.get('task_lists').set(name, id);
    const listId = id || idFor(idMap, 'task_lists', name);
    const isNew = ![...listIds.values()].includes(listId);
    listIds.set(name, listId);
    if (!isNew) return;
    pushRow(rows, 'task_lists', {
      ...rowId(idMap, 'task_lists', userId, name, {
        name,
        color: color || '#c97994',
        folder: folder || null,
        sort_order: listIds.size - 1,
        is_test_data: false,
        deleted_at: deletedAt,
      }),
      id: listId,
    });
  };
  (settings.lists || []).forEach((list) => pushList(list));
  for (const { list } of state.tasks || []) if (list && !listIds.has(list)) pushList({ name: list });
  // A lista que só existe na lixeira continua apagada. Os itens apagados ainda apontam para ela.
  for (const { key, value } of trashedTaskRecords)
    if (value.list && !listIds.has(value.list)) pushList({ name: value.list }, deletedAtFor(settings, 'tasks', key));

  const profile = settings.profile || {};
  pushRow(rows, 'profiles', {
    id: userId,
    user_id: userId,
    display_name: profile.name || '',
    preferred_name: profile.preferredName || '',
    sex: profile.sex || '',
    age: profile.age ?? null,
    weight_kg: profile.weightKg ?? null,
    height_cm: profile.heightCm ?? null,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo',
    theme: settings.theme || 'rose',
    appearance: settings.look || {},
  });
  const prefs = { ...(settings.prefs || {}) };
  delete prefs.trash;
  delete prefs.weeklyReflection;
  const habitWaterGoals = { ...(prefs.habitWaterGoals || {}) };
  // Tipo, meta, momento do dia, pausa com volta, quantidades e registros escritos ficam nas preferências,
  // como a meta de água por hábito (sem coluna nova na tabela de hábitos).
  const habitExtras = {};
  for (const habit of habits) {
    const extra = {};
    for (const key of ['kind', 'target', 'unit', 'moment', 'pausedUntil', 'entryType']) {
      if (habit[key] !== undefined && habit[key] !== '') extra[key] = habit[key];
    }
    if (extra.kind === 'do') delete extra.kind;
    if (extra.entryType === 'check') delete extra.entryType;
    if (Array.isArray(habit.entryOptions) && habit.entryOptions.length) extra.entryOptions = habit.entryOptions;
    if (Array.isArray(habit.entries) && habit.entries.length) extra.entries = habit.entries.slice(-400);
    if (habit.amounts && Object.keys(habit.amounts).length) extra.amounts = habit.amounts;
    // Horas de aviso, anotação do dia, desafio com fim e dias sem: também nas preferências, senão somem ao recarregar o app.
    if (Array.isArray(habit.reminders) && habit.reminders.length) extra.reminders = habit.reminders;
    if (Array.isArray(habit.notes) && habit.notes.length) extra.notes = habit.notes;
    if (habit.challenge) extra.challenge = habit.challenge;
    if (Array.isArray(habit.slips) && habit.slips.length) extra.slips = habit.slips;
    if (Object.keys(extra).length) habitExtras[habit.id] = extra;
  }
  for (const habit of habits) {
    if (Number.isInteger(habit.waterGoalMl) && habit.waterGoalMl >= 500 && habit.waterGoalMl <= 10000) {
      habitWaterGoals[habit.id] = habit.waterGoalMl;
    }
  }
  pushRow(rows, 'user_settings', {
    id: userId,
    user_id: userId,
    preferences: {
      ...prefs,
      habitWaterGoals,
      habitExtras,
      taskExtras: collectTaskExtras(allTasks),
      taskPlan: collectTaskPlan(allTasks),
      financeExtras: collectFinanceExtras({
        tx: [...(state.finance?.tx || []), ...[...indexForTrash(settings, 'finance.tx').values()].map((r) => r.value)],
        recurring: [
          ...(state.finance?.recurring || []),
          ...[...indexForTrash(settings, 'finance.recurring').values()].map((r) => r.value),
        ],
        accounts: [
          ...(state.finance?.accounts || []),
          ...[...indexForTrash(settings, 'finance.accounts').values()].map((r) => r.value),
        ],
      }),
      cats: settings.cats || { out: [], in: [] },
      weightTracking: settings.weightTracking === true,
      onboardingComplete: settings.onboardingComplete === true,
      introSeen: settings.introSeen === true,
    },
    enabled_areas: settings.areas || {},
    account_types: ['checking', 'savings', 'investment'],
  });
  if (settings.prefs?.weeklyReflection?.weekOf) {
    const reflection = settings.prefs.weeklyReflection;
    pushRow(
      rows,
      'weekly_reflections',
      rowId(idMap, 'weekly_reflections', userId, reflection.weekOf, {
        week_of: reflection.weekOf,
        reflection: reflection.text || '',
        is_test_data: false,
        deleted_at: null,
      }),
    );
  }
  for (const checkin of state.checkins || []) {
    pushRow(
      rows,
      'daily_checkins',
      rowId(idMap, 'daily_checkins', userId, checkin.date, {
        checkin_date: checkin.date,
        energy: checkin.energy || null,
        available_time: checkin.time || null,
        dismissed: checkin.dismissed === true,
        deferred_task_ids: Array.isArray(checkin.deferred) ? checkin.deferred : [],
        is_test_data: checkin.sample === true,
        deleted_at: null,
      }),
    );
  }

  for (const entry of state.diary || []) {
    pushRow(
      rows,
      'diary_entries',
      rowId(idMap, 'diary_entries', userId, entry.date, {
        entry_date: entry.date,
        body: typeof entry.text === 'string' ? entry.text.slice(0, 20000) : '',
        mood: Number.isInteger(entry.mood) && entry.mood >= 1 && entry.mood <= 5 ? entry.mood : null,
        photo_path: typeof entry.photo === 'string' && entry.photo ? entry.photo.slice(0, 500) : null,
        is_test_data: entry.sample === true,
        deleted_at: null,
      }),
    );
  }

  const tasks = [...(state.tasks || [])];
  const trashedTasks = indexForTrash(settings, 'tasks');
  trashedTasks.forEach((record) => {
    if (!tasks.some((task) => task.id === record.value.id)) tasks.push(record.value);
  });
  const taskTags = new Set();
  tasks.forEach((task) => (task.tags || []).forEach((tag) => taskTags.add(tag)));
  const tagIds = new Map();
  for (const tag of taskTags) {
    const id = idFor(idMap, 'tags', tag);
    tagIds.set(tag, id);
    pushRow(
      rows,
      'tags',
      rowId(idMap, 'tags', userId, tag, {
        name: tag,
        is_test_data: false,
        deleted_at: null,
      }),
    );
  }
  for (const task of tasks) {
    if (task.icon != null && !isTaskIconKey(task.icon)) {
      throw new Error('Uma tarefa contém um ícone desconhecido; a conta foi bloqueada para evitar perda de dados.');
    }
    const removedAt = deletedAtFor(settings, 'tasks', task.id);
    const taskId = idFor(idMap, 'tasks', task.id);
    pushRow(
      rows,
      'tasks',
      rowId(idMap, 'tasks', userId, task.id, {
        title: task.title,
        is_completed: task.done === true,
        tag: task.tag || null,
        list_id: task.list ? listIds.get(task.list) || null : null,
        group_key: task.groupId || null,
        group_title: task.groupTitle || null,
        due_date: task.dueDate || null,
        priority: task.priority || 'normal',
        task_created_at: Number.isFinite(task.createdAt) ? toIso(task.createdAt) : null,
        completed_at: task.doneAt || null,
        planned_time: task.time || null,
        repeat_rule: task.repeat || 'none',
        remind_minutes: normalizeRemind(task.remind),
        notes: task.notes || null,
        sort_order: Number.isFinite(task.order) ? task.order : 0,
        focus_seconds: Number.isSafeInteger(task.focusSeconds) ? task.focusSeconds : 0,
        icon_key: taskIconKey(task.icon) || null,
        is_test_data: task.sample === true,
        deleted_at: removedAt,
      }),
    );
    (task.subtasks || []).forEach((subtask, index) => {
      const subId = subtask.id || `${task.id}:subtask:${index}`;
      pushRow(
        rows,
        'subtasks',
        rowId(idMap, 'subtasks', userId, subId, {
          task_id: taskId,
          title: subtask.title,
          is_completed: subtask.done === true,
          sort_order: index,
          is_test_data: task.sample === true,
          deleted_at: removedAt,
        }),
      );
    });
    (task.tags || []).forEach((tag) => {
      const key = `${task.id}|${tag}`;
      pushRow(
        rows,
        'task_tag_assignments',
        rowId(idMap, 'task_tag_assignments', userId, key, {
          task_id: taskId,
          tag_id: tagIds.get(tag),
          is_test_data: task.sample === true,
          deleted_at: removedAt,
        }),
      );
    });
  }

  for (const habit of habits) {
    const removedAt = deletedAtFor(settings, 'habits', habit.id);
    const habitId = idFor(idMap, 'habits', habit.id);
    pushRow(
      rows,
      'habits',
      rowId(idMap, 'habits', userId, habit.id, {
        name: habit.name,
        scheduled_days: habit.days,
        status: habit.status || 'active',
        skipped_dates: habit.skipped || [],
        paused_from: habit.pausedFrom || null,
        paused_days: habit.pausedDays || null,
        tracking: habit.tracking || null,
        icon: habit.icon || null,
        color: habit.color || null,
        weekly_goal: habit.weeklyGoal || null,
        is_test_data: habit.sample === true,
        deleted_at: removedAt,
        ...(Number.isFinite(habit.createdAt) ? { created_at: toIso(habit.createdAt) } : {}),
      }),
    );
    const seenDays = new Set();
    for (const [status, days] of [
      ['completed', habit.completions || []],
      ['skipped', habit.skipped || []],
    ]) {
      days.forEach((day) => {
        if (seenDays.has(day)) return;
        seenDays.add(day);
        pushRow(
          rows,
          'habit_logs',
          rowId(idMap, 'habit_logs', userId, `${habit.id}|${day}`, {
            habit_id: habitId,
            log_date: day,
            status,
            note: null,
            is_test_data: habit.sample === true,
            deleted_at: removedAt,
          }),
        );
      });
    }
  }

  const water = [...(state.water || [])];
  indexForTrash(settings, 'water').forEach((record) => {
    if (!water.some((item) => item.id === record.value.id)) water.push(record.value);
  });
  for (const entry of water) {
    pushRow(
      rows,
      'water_logs',
      rowId(idMap, 'water_logs', userId, entry.id, {
        log_date: localDate(entry.at),
        recorded_at: entry.at,
        amount_ml: Math.round(entry.ml),
        is_test_data: entry.sample === true,
        deleted_at: deletedAtFor(settings, 'water', entry.id),
      }),
    );
  }

  const templates = state.gym?.templates || [];
  for (const template of templates) {
    const templateId = idFor(idMap, 'gym_templates', template.id);
    pushRow(
      rows,
      'gym_templates',
      rowId(idMap, 'gym_templates', userId, template.id, {
        name: template.name,
        is_test_data: template.sample === true,
        deleted_at: null,
      }),
    );
    (template.exercises || []).forEach((name, index) =>
      pushRow(
        rows,
        'gym_template_exercises',
        rowId(idMap, 'gym_template_exercises', userId, `${template.id}|${index}|${name}`, {
          template_id: templateId,
          name,
          sort_order: index,
          is_test_data: template.sample === true,
          deleted_at: null,
        }),
      ),
    );
  }
  for (const log of state.gym?.logs || []) {
    pushRow(
      rows,
      'gym_logs',
      rowId(idMap, 'gym_logs', userId, log.id, {
        log_date: log.date,
        name: log.name || null,
        minutes: log.minutes ?? null,
        notes: log.notes || null,
        is_test_data: log.sample === true,
        deleted_at: null,
      }),
    );
  }

  const accounts = [...(state.finance?.accounts || [])];
  const tx = [...(state.finance?.tx || [])];
  const goals = [...(state.finance?.goals || [])];
  const recurring = [...(state.finance?.recurring || [])];
  indexForTrash(settings, 'finance.accounts').forEach((record) => {
    if (!accounts.some((item) => item.id === record.value.id)) accounts.push(record.value);
  });
  indexForTrash(settings, 'finance.tx').forEach((record) => {
    if (!tx.some((item) => item.id === record.value.id)) tx.push(record.value);
  });
  indexForTrash(settings, 'finance.goals').forEach((record) => {
    if (!goals.some((item) => item.id === record.value.id)) goals.push(record.value);
  });
  indexForTrash(settings, 'finance.recurring').forEach((record) => {
    if (!recurring.some((item) => item.id === record.value.id)) recurring.push(record.value);
  });
  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  for (const account of accounts) {
    const linkedAccount = accountsById.get(account.linkedAccountId);
    const linkedAccountId =
      account.type === 'credit' && linkedAccount && normalizeAccountType(linkedAccount.type) !== 'credit'
        ? databaseId(idMap, 'finance_accounts', linkedAccount.id)
        : null;
    pushRow(
      rows,
      'finance_accounts',
      rowId(idMap, 'finance_accounts', userId, account.id, {
        name: account.name,
        account_type: normalizeAccountType(account.type),
        initial_cents: account.initialCents,
        bank: account.bank || null,
        linked_account_id: linkedAccountId,
        limit_cents: account.limitCents ?? null,
        closing_day: account.closingDay ?? null,
        due_day: account.dueDay ?? null,
        is_test_data: account.sample === true,
        deleted_at: deletedAtFor(settings, 'finance.accounts', account.id),
      }),
    );
  }
  for (const recurrence of recurring) {
    pushRow(
      rows,
      'finance_recurrences',
      rowId(idMap, 'finance_recurrences', userId, recurrence.id, {
        transaction_type: recurrence.type,
        account_id: databaseId(idMap, 'finance_accounts', recurrence.accountId),
        category: recurrence.category,
        amount_cents: recurrence.cents,
        day_of_month: recurrence.day,
        start_month: dateMonth(recurrence.startYM),
        last_month: recurrence.lastYM ? dateMonth(recurrence.lastYM) : null,
        description: recurrence.desc || null,
        first_paid: recurrence.firstPaid === true,
        is_paused: recurrence.paused === true,
        is_test_data: recurrence.sample === true,
        deleted_at: deletedAtFor(settings, 'finance.recurring', recurrence.id),
      }),
    );
  }
  for (const transaction of tx) {
    pushRow(
      rows,
      'finance_transactions',
      rowId(idMap, 'finance_transactions', userId, transaction.id, {
        transaction_type: transaction.type,
        account_id: databaseId(idMap, 'finance_accounts', transaction.accountId),
        to_account_id: databaseId(idMap, 'finance_accounts', transaction.toAccountId),
        amount_cents: transaction.cents,
        transaction_date: transaction.date,
        settled_date: transaction.settledDate || null,
        interest_cents: transaction.interestCents ?? null,
        anticipated_date: transaction.anticipatedDate || null,
        invoice_installment: transaction.invoiceInstallment === true,
        entered_at: Number.isFinite(transaction.createdAt) ? toIso(transaction.createdAt) : null,
        category: transaction.category || null,
        description: transaction.desc || null,
        is_paid: transaction.paid === true,
        group_key: transaction.groupId || null,
        recurrence_id: databaseId(idMap, 'finance_recurrences', transaction.recId),
        is_test_data: transaction.sample === true,
        deleted_at: deletedAtFor(settings, 'finance.tx', transaction.id),
      }),
    );
  }
  Object.entries(state.finance?.budgets || {}).forEach(([category, budget]) => {
    pushRow(
      rows,
      'finance_budgets',
      rowId(idMap, 'finance_budgets', userId, category, {
        category,
        amount_cents: budget.cents,
        is_test_data: budget.sample === true,
        deleted_at: deletedAtFor(settings, 'finance.budgets', category),
      }),
    );
  });
  indexForTrash(settings, 'finance.budgets').forEach((record, category) => {
    if (Object.hasOwn(state.finance?.budgets || {}, category)) return;
    pushRow(
      rows,
      'finance_budgets',
      rowId(idMap, 'finance_budgets', userId, category, {
        category,
        amount_cents: record.value.cents,
        is_test_data: record.value.sample === true,
        deleted_at: deletedAtFor(settings, 'finance.budgets', category),
      }),
    );
  });
  for (const record of [...goals, ...indexForTrash(settings, 'finance.goals').values()].map(
    (item) => item.value || item,
  )) {
    if (rows.get('finance_goals')?.some((row) => row.id === idFor(idMap, 'finance_goals', record.id))) continue;
    pushRow(
      rows,
      'finance_goals',
      rowId(idMap, 'finance_goals', userId, record.id, {
        name: record.name,
        target_cents: record.targetCents,
        saved_cents: record.savedCents,
        deadline: record.deadline || null,
        linked_account_id: record.linkedAccountId
          ? databaseId(idMap, 'finance_accounts', record.linkedAccountId)
          : null,
        is_test_data: record.sample === true,
        deleted_at: deletedAtFor(settings, 'finance.goals', record.id),
      }),
    );
  }

  const activePeriods = [...(state.cycle || [])];
  const activePeriodKeys = new Set(activePeriods.map((period) => `${period.start}|${period.end || ''}`));
  const trashedPeriods = [...indexForTrash(settings, 'cycle').entries()].filter(([key]) => !activePeriodKeys.has(key));
  for (const period of activePeriods) {
    const key = `${period.start}|${period.end || ''}`;
    pushRow(
      rows,
      'cycle_periods',
      rowId(idMap, 'cycle_periods', userId, key, {
        start_date: period.start,
        end_date: period.end || null,
        is_test_data: period.sample === true,
        deleted_at: null,
      }),
    );
  }
  for (const [key, record] of trashedPeriods) {
    const period = record.value;
    pushRow(
      rows,
      'cycle_periods',
      rowId(idMap, 'cycle_periods', userId, key, {
        start_date: period.start,
        end_date: period.end || null,
        is_test_data: period.sample === true,
        deleted_at: deletedAtFor(settings, 'cycle', key),
      }),
    );
  }
  const cycleDays = { ...(state.cycleLog || {}) };
  indexForTrash(settings, 'cycleLog').forEach((record) => {
    if (!Object.hasOwn(cycleDays, record.key)) cycleDays[record.key] = record.value;
  });
  Object.entries(cycleDays).forEach(([day, log]) =>
    pushRow(
      rows,
      'cycle_days',
      rowId(idMap, 'cycle_days', userId, day, {
        log_date: day,
        flow: log.flow || null,
        flow_color: log.color || null,
        clots: log.clots || null,
        energy: log.energy || null,
        sleep: log.sleep || null,
        discharge: log.discharge || null,
        note: log.note || null,
        pain: log.pain || [],
        mood: log.mood || [],
        social: log.social || [],
        weight_kg: log.weightKg ?? null,
        ovulation_test_result: log.ovulationTestResult || null,
        pregnancy_test_result: log.pregnancyTestResult || null,
        medication_taken: log.medicationTaken ?? null,
        digestion: log.digestion || [],
        skin: log.skin || [],
        sexual_activity: log.sexualActivity ?? null,
        contraception_methods: log.contraceptionMethods || [],
        masturbation_activity: log.masturbationActivity ?? null,
        sex_toys_used: log.sexToysUsed ?? null,
        libido_level: log.libido || null,
        orgasm_occurred: log.orgasmOccurred ?? null,
        orgasm_count: log.orgasmCount ?? null,
        is_test_data: log.sample === true,
        deleted_at: deletedAtFor(settings, 'cycleLog', day),
      }),
    ),
  );
  for (const item of state.weight || []) {
    pushRow(
      rows,
      'weight_logs',
      rowId(idMap, 'weight_logs', userId, item.id, {
        log_date: item.date,
        weight_kg: item.kg,
        is_test_data: item.sample === true,
        deleted_at: null,
      }),
    );
  }

  activeTrashRows(settings, userId, idMap, (table, source) => databaseId(idMap, table, source)).forEach((row) =>
    pushRow(rows, 'trash_records', row),
  );
  return rows;
}

/** As partes que o registro tem. Na lixeira, só as que foram para lá junto com ele. */
const partsOf = (row, parts, column) =>
  parts.filter((part) => part[column] === row.id && (part.deleted_at ?? null) === (row.deleted_at ?? null));

function taskFromRow(row, tables, idMap) {
  const taskId = sourceId(idMap, 'tasks', row.id);
  const taskIcon = taskIconKey(row.icon_key);
  if (row.icon_key != null && !taskIcon) {
    throw new Error('Uma tarefa contém um ícone desconhecido; a conta foi bloqueada para evitar perda de dados.');
  }
  const list = tables.task_lists.find((item) => item.id === row.list_id)?.name;
  const createdAt = fromIso(row.task_created_at);
  const plannedTime = timeOnly(row.planned_time);
  const tags = partsOf(row, tables.task_tag_assignments, 'task_id')
    .map((assignment) => tables.tags.find((tag) => tag.id === assignment.tag_id)?.name)
    .filter(Boolean);
  const subtasks = partsOf(row, tables.subtasks, 'task_id')
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((subtask) => ({
      id: sourceId(idMap, 'subtasks', subtask.id),
      title: subtask.title,
      done: subtask.is_completed,
    }));
  return {
    id: taskId,
    title: row.title,
    done: row.is_completed,
    ...(row.tag ? { tag: row.tag } : {}),
    ...(list ? { list } : {}),
    ...(row.group_key ? { groupId: row.group_key } : {}),
    ...(row.group_title ? { groupTitle: row.group_title } : {}),
    dueDate: row.due_date,
    priority: row.priority,
    ...(createdAt ? { createdAt } : {}),
    ...(row.completed_at ? { doneAt: row.completed_at } : {}),
    ...(plannedTime ? { time: plannedTime } : {}),
    ...(row.repeat_rule && row.repeat_rule !== 'none' ? { repeat: row.repeat_rule } : {}),
    ...(normalizeRemind(row.remind_minutes) !== null ? { remind: normalizeRemind(row.remind_minutes) } : {}),
    ...taskExtrasFor(tables.user_settings?.[0]?.preferences?.taskExtras?.[taskId], row),
    ...taskPlanFor(tables.user_settings?.[0]?.preferences?.taskPlan?.[taskId]),
    ...(row.notes ? { notes: row.notes } : {}),
    order: Number(row.sort_order) || 0,
    focusSeconds: row.focus_seconds,
    ...(taskIcon ? { icon: taskIcon } : {}),
    ...(tags.length ? { tags } : {}),
    ...(subtasks.length ? { subtasks } : {}),
    ...(row.is_test_data ? { sample: true } : {}),
  };
}

function financeRecordFromRow(row, table, idMap, extras = null) {
  const record = financeRecordBase(row, table, idMap);
  const kind = { finance_transactions: 'tx', finance_recurrences: 'recurring', finance_accounts: 'accounts' }[table];
  return kind ? withFinanceExtras(record, kind, extras) : record;
}

function financeRecordBase(row, table, idMap) {
  const id = sourceId(idMap, table, row.id);
  if (table === 'finance_accounts')
    return {
      id,
      name: row.name,
      type: normalizeAccountType(row.account_type),
      initialCents: numeric(row.initial_cents),
      ...(row.bank ? { bank: row.bank } : {}),
      ...(row.linked_account_id ? { linkedAccountId: sourceId(idMap, 'finance_accounts', row.linked_account_id) } : {}),
      ...(row.limit_cents == null ? {} : { limitCents: numeric(row.limit_cents) }),
      ...(row.closing_day == null ? {} : { closingDay: row.closing_day }),
      ...(row.due_day == null ? {} : { dueDay: row.due_day }),
      sample: row.is_test_data || undefined,
    };
  if (table === 'finance_transactions')
    return {
      id,
      type: row.transaction_type,
      accountId: sourceId(idMap, 'finance_accounts', row.account_id),
      ...(row.to_account_id ? { toAccountId: sourceId(idMap, 'finance_accounts', row.to_account_id) } : {}),
      cents: numeric(row.amount_cents),
      date: row.transaction_date,
      ...(row.settled_date ? { settledDate: row.settled_date } : {}),
      ...(row.interest_cents != null ? { interestCents: numeric(row.interest_cents) } : {}),
      ...(row.anticipated_date ? { anticipatedDate: row.anticipated_date } : {}),
      ...(row.invoice_installment ? { invoiceInstallment: true } : {}),
      ...(row.category ? { category: row.category } : {}),
      ...(row.description ? { desc: row.description } : {}),
      paid: row.is_paid,
      ...(row.entered_at ? { createdAt: fromIso(row.entered_at) } : {}),
      ...(row.group_key ? { groupId: row.group_key } : {}),
      ...(row.recurrence_id ? { recId: sourceId(idMap, 'finance_recurrences', row.recurrence_id) } : {}),
      sample: row.is_test_data || undefined,
    };
  if (table === 'finance_goals')
    return {
      id,
      name: row.name,
      targetCents: numeric(row.target_cents),
      savedCents: numeric(row.saved_cents),
      deadline: row.deadline,
      ...(row.linked_account_id ? { linkedAccountId: sourceId(idMap, 'finance_accounts', row.linked_account_id) } : {}),
      sample: row.is_test_data || undefined,
    };
  if (table === 'finance_recurrences')
    return {
      id,
      type: row.transaction_type,
      accountId: sourceId(idMap, 'finance_accounts', row.account_id),
      category: row.category,
      cents: numeric(row.amount_cents),
      day: row.day_of_month,
      startYM: monthFromDate(row.start_month),
      lastYM: monthFromDate(row.last_month),
      desc: row.description || undefined,
      firstPaid: row.first_paid,
      paused: row.is_paused,
      sample: row.is_test_data || undefined,
    };
  return { cents: numeric(row.amount_cents), sample: row.is_test_data || undefined };
}

const FINANCE_TABLES = {
  'finance.accounts': 'finance_accounts',
  'finance.tx': 'finance_transactions',
  'finance.budgets': 'finance_budgets',
  'finance.goals': 'finance_goals',
  'finance.recurring': 'finance_recurrences',
};

/** O registro como ele era na conta, a partir da linha que ficou no banco. */
function trashedValue({ collection }, row, tables, idMap) {
  const table = FINANCE_TABLES[collection];
  if (table) return financeRecordFromRow(row, table, idMap, tables.user_settings?.[0]?.preferences?.financeExtras);
  if (collection === 'tasks') return taskFromRow(row, tables, idMap);
  if (collection === 'habits') return habitFromRow(row, tables, idMap);
  if (collection === 'cycleLog') return cycleLogFromRow(row);
  if (collection === 'cycle')
    return { start: row.start_date, end: row.end_date, sample: row.is_test_data || undefined };
  if (collection === 'water')
    return { id: sourceId(idMap, 'water_logs', row.id), ml: row.amount_ml, at: row.recorded_at };
}

function loadTrash(tables, idMap) {
  const groups = new Map();
  const entityRows = {
    tasks: tables.tasks,
    habits: tables.habits,
    water_logs: tables.water_logs,
    cycle_days: tables.cycle_days,
    cycle_periods: tables.cycle_periods,
    finance_accounts: tables.finance_accounts,
    finance_transactions: tables.finance_transactions,
    finance_budgets: tables.finance_budgets,
    finance_goals: tables.finance_goals,
    finance_recurrences: tables.finance_recurrences,
  };
  for (const stored of tables.trash_records.filter(includeActive)) {
    const row = (entityRows[stored.entity_table] || []).find((item) => item.id === stored.entity_id);
    // Já saiu de vez do banco: não há o que devolver, e a conta abre sem ele.
    if (!row) continue;
    if (!groups.has(stored.entry_legacy_id)) {
      groups.set(stored.entry_legacy_id, {
        id: stored.entry_legacy_id,
        deletedAt: fromIso(stored.removed_at),
        label: stored.label,
        records: [],
      });
    }
    const value = trashedValue(stored, row, tables, idMap);
    groups.get(stored.entry_legacy_id).records.push({
      collection: stored.collection,
      key: stored.record_key,
      index: stored.record_index,
      value,
      ...(row.list_id ? { listId: row.list_id } : {}),
    });
  }
  return [...groups.values()].map((entry) => ({
    ...entry,
    records: entry.records.sort((a, b) => a.index - b.index),
  }));
}

// Cada campo extra só entra se o hábito continuar válido; um valor estragado não derruba o hábito inteiro.
function withHabitExtras(habit, extras) {
  for (const [key, value] of Object.entries(extras)) {
    if (Object.hasOwn(habit, key) && habit[key] !== undefined) continue;
    const next = { ...habit, [key]: value };
    if (isValidHabit(next)) habit[key] = value;
  }
  return habit;
}

function habitFromRow(row, tables, idMap) {
  const habitId = sourceId(idMap, 'habits', row.id);
  const habitWaterGoals = tables.user_settings?.[0]?.preferences?.habitWaterGoals;
  const waterGoalMl = habitWaterGoals?.[habitId];
  const extra = tables.user_settings?.[0]?.preferences?.habitExtras?.[habitId];
  const extras = extra && typeof extra === 'object' && !Array.isArray(extra) ? extra : {};
  const createdAt = fromIso(row.created_at);
  const logs = partsOf(row, tables.habit_logs, 'habit_id');
  const completions = logs.filter((log) => log.status === 'completed').map((log) => log.log_date);
  const skipped = logs.filter((log) => log.status === 'skipped').map((log) => log.log_date);
  return withHabitExtras(
    {
      id: habitId,
      name: row.name,
      days: row.scheduled_days,
      completions,
      status: row.status,
      skipped: skipped.length ? skipped : undefined,
      pausedFrom: row.paused_from || undefined,
      pausedDays: row.paused_days || undefined,
      tracking: row.tracking || undefined,
      icon: row.icon || undefined,
      color: row.color || undefined,
      weeklyGoal: row.weekly_goal || undefined,
      ...(Number.isFinite(createdAt) ? { createdAt } : {}),
      ...(Number.isInteger(waterGoalMl) && waterGoalMl >= 500 && waterGoalMl <= 10000 ? { waterGoalMl } : {}),
      sample: row.is_test_data || undefined,
    },
    extras,
  );
}

function cycleLogFromRow(row) {
  return {
    ...(row.flow ? { flow: row.flow } : {}),
    ...(row.flow_color ? { color: row.flow_color } : {}),
    ...(row.clots ? { clots: row.clots } : {}),
    ...(row.energy ? { energy: row.energy } : {}),
    ...(row.sleep ? { sleep: row.sleep } : {}),
    ...(row.discharge ? { discharge: row.discharge } : {}),
    ...(row.note ? { note: row.note } : {}),
    ...(row.pain?.length ? { pain: row.pain } : {}),
    ...(row.mood?.length ? { mood: row.mood } : {}),
    ...(row.social?.length ? { social: row.social } : {}),
    ...(row.weight_kg != null ? { weightKg: Number(row.weight_kg) } : {}),
    ...(row.ovulation_test_result ? { ovulationTestResult: row.ovulation_test_result } : {}),
    ...(row.pregnancy_test_result ? { pregnancyTestResult: row.pregnancy_test_result } : {}),
    ...(row.medication_taken != null ? { medicationTaken: row.medication_taken } : {}),
    ...(row.digestion?.length ? { digestion: row.digestion } : {}),
    ...(row.skin?.length ? { skin: row.skin } : {}),
    ...(row.sexual_activity !== null ? { sexualActivity: row.sexual_activity } : {}),
    ...(row.contraception_methods?.length ? { contraceptionMethods: row.contraception_methods } : {}),
    ...(row.masturbation_activity != null ? { masturbationActivity: row.masturbation_activity } : {}),
    ...(row.sex_toys_used != null ? { sexToysUsed: row.sex_toys_used } : {}),
    ...(row.libido_level ? { libido: row.libido_level } : {}),
    ...(row.orgasm_occurred != null ? { orgasmOccurred: row.orgasm_occurred } : {}),
    ...(row.orgasm_count != null ? { orgasmCount: row.orgasm_count } : {}),
    sample: row.is_test_data || undefined,
  };
}

/**
 * As contas que valem. A apagada que já saiu até da lixeira ainda vale se algo a usa: outro aparelho lançou nela sem
 * saber.
 */
function accountRows(tables) {
  const active = (table) => tables[table].filter(includeActive);
  const used = new Set(
    ['finance_transactions', 'finance_recurrences', 'finance_goals']
      .flatMap(active)
      .flatMap((row) => [row.account_id, row.to_account_id, row.linked_account_id]),
  );
  for (const { entity_id: id } of active('trash_records')) used.delete(id);
  return tables.finance_accounts.filter((row) => includeActive(row) || used.has(row.id));
}

function buildState(tables, idMap) {
  const profile = tables.profiles[0] || {};
  const userSettings = tables.user_settings[0] || {};
  const preferences = userSettings.preferences || {};
  const active = (table) => tables[table].filter(includeActive);
  const taskRows = active('tasks');
  const settings = {
    profile: {
      name: profile.display_name || '',
      preferredName: profile.preferred_name || '',
      sex: profile.sex || '',
      age: profile.age ?? null,
      weightKg: profile.weight_kg == null ? null : Number(profile.weight_kg),
      heightCm: profile.height_cm ?? null,
    },
    areas: userSettings.enabled_areas || {},
    theme: profile.theme || 'rose',
    look: profile.appearance || {},
    lists: active('task_lists')
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((row) => ({
        id: row.id,
        name: row.name,
        color: row.color,
        ...(row.folder ? { folder: row.folder } : {}),
      })),
    cats: preferences.cats || { out: [], in: [] },
    weightTracking: preferences.weightTracking === true,
    onboardingComplete: preferences.onboardingComplete === true,
    introSeen: preferences.introSeen === true,
    prefs: {
      ...preferences,
      weeklyReflection:
        active('weekly_reflections')
          .sort((a, b) => b.week_of.localeCompare(a.week_of))
          .map((row) => ({ weekOf: row.week_of, text: row.reflection }))[0] || null,
      trash: loadTrash(tables, idMap),
    },
  };
  delete settings.prefs.cats;
  delete settings.prefs.weightTracking;
  delete settings.prefs.onboardingComplete;
  delete settings.prefs.introSeen;
  delete settings.prefs.financeExtras;
  delete settings.prefs.taskExtras;
  delete settings.prefs.taskPlan;

  const financeExtras = preferences.financeExtras;
  const financeAccounts = accountRows(tables).map((row) =>
    financeRecordFromRow(row, 'finance_accounts', idMap, financeExtras),
  );
  const financeRecurring = active('finance_recurrences').map((row) =>
    financeRecordFromRow(row, 'finance_recurrences', idMap, financeExtras),
  );
  const finance = {
    accounts: financeAccounts,
    tx: active('finance_transactions').map((row) =>
      financeRecordFromRow(row, 'finance_transactions', idMap, financeExtras),
    ),
    budgets: Object.fromEntries(
      active('finance_budgets').map((row) => [row.category, financeRecordFromRow(row, 'finance_budgets', idMap)]),
    ),
    goals: active('finance_goals').map((row) => financeRecordFromRow(row, 'finance_goals', idMap)),
    recurring: financeRecurring,
  };

  return {
    settings,
    tasks: taskRows.map((row) => taskFromRow(row, tables, idMap)),
    checkins: active('daily_checkins')
      .sort((a, b) => a.checkin_date.localeCompare(b.checkin_date))
      .map((row) => ({
        date: String(row.checkin_date).slice(0, 10),
        energy: row.energy || null,
        time: row.available_time || null,
        dismissed: row.dismissed === true,
        deferred: Array.isArray(row.deferred_task_ids) ? row.deferred_task_ids : [],
        ...(row.is_test_data ? { sample: true } : {}),
      })),
    diary: active('diary_entries')
      .sort((a, b) => String(a.entry_date).localeCompare(String(b.entry_date)))
      .map((row) => ({
        date: String(row.entry_date).slice(0, 10),
        text: typeof row.body === 'string' ? row.body : '',
        mood: Number.isInteger(row.mood) ? row.mood : null,
        ...(row.photo_path ? { photo: row.photo_path } : {}),
        ...(row.is_test_data ? { sample: true } : {}),
      })),
    habits: active('habits').map((row) => habitFromRow(row, tables, idMap)),
    water: active('water_logs').map((row) => ({
      id: sourceId(idMap, 'water_logs', row.id),
      ml: row.amount_ml,
      at: row.recorded_at,
      sample: row.is_test_data || undefined,
    })),
    gym: {
      templates: active('gym_templates').map((row) => ({
        id: sourceId(idMap, 'gym_templates', row.id),
        name: row.name,
        exercises: active('gym_template_exercises')
          .filter((exercise) => exercise.template_id === row.id)
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((exercise) => exercise.name),
        sample: row.is_test_data || undefined,
      })),
      logs: active('gym_logs').map((row) => ({
        id: sourceId(idMap, 'gym_logs', row.id),
        date: row.log_date,
        ...(row.name ? { name: row.name } : {}),
        ...(row.minutes == null ? {} : { minutes: row.minutes }),
        ...(row.notes ? { notes: row.notes } : {}),
        sample: row.is_test_data || undefined,
      })),
    },
    finance,
    cycle: active('cycle_periods').map((row) => ({
      start: row.start_date,
      end: row.end_date,
      sample: row.is_test_data || undefined,
    })),
    cycleLog: Object.fromEntries(active('cycle_days').map((row) => [row.log_date, cycleLogFromRow(row)])),
    weight: active('weight_logs').map((row) => ({
      id: sourceId(idMap, 'weight_logs', row.id),
      date: row.log_date,
      kg: Number(row.weight_kg),
      sample: row.is_test_data || undefined,
    })),
  };
}

export class RelationalAccountStore {
  constructor(client, userId, { prefetchedAccountLoad = null } = {}) {
    if (!client || !userId) throw new Error('Uma sessão autenticada é necessária para acessar os dados.');
    this.client = client;
    this.userId = userId;
    this.prefetchedAccountLoad = prefetchedAccountLoad;
    this.idMap = getIdMap();
    this.rowVersions = new Map(TABLES.map((table) => [table, new Map()]));
    this.listRows = new Map();
  }

  async load({ includeCycle = true } = {}) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('Sem conexão com a internet. Os dados da conta não foram carregados.');
    }
    const prefetched = this.prefetchedAccountLoad;
    this.prefetchedAccountLoad = null;
    const loaded = await loadTables(this.client, includeCycle, prefetched);
    // Tabela opcional que o banco ainda não tem vira lista vazia e fica fora das gravações.
    this.missingTables = new Set(TABLES.filter((table) => !Array.isArray(loaded[table])));
    const tables = Object.fromEntries(TABLES.map((table) => [table, loaded[table] || []]));
    this.rawTables = tables;
    // O item diz o nome da lista. A apagada que cedeu o nome a outra ainda é achada por ele, se ninguém mais o usa.
    this.idMap.set('task_lists', new Map(tables.task_lists.map((row) => [row.name, row.id])));
    for (const table of TABLES) {
      this.rowVersions.get(table).clear();
      for (const row of tables[table]) {
        if (row.legacy_id) this.idMap.get(table).set(row.legacy_id, row.id);
        if (table === 'habit_logs' && row.habit_id && row.log_date) {
          const habitSource = sourceId(this.idMap, 'habits', row.habit_id);
          this.idMap.get('habit_logs').set(`${habitSource}|${row.log_date}`, row.id);
        }
        if (row.updated_at) this.rowVersions.get(table).set(versionId(table, row), row.updated_at);
      }
    }
    this.listRows = new Map(tables.task_lists.map((row) => [row.id, row]));
    return settleTrash(buildState(tables, this.idMap));
  }

  /** O que mudou numa tabela. As listas vão na ordem em que os nomes ficam livres. */
  changedRows(table, previous, next) {
    if (table !== 'task_lists') return diffTableRows(previous, next);
    const known = previous.filter((row) => !isDeletedInStore(row, this.listRows));
    return inNameOrder(diffTableRows(known, next), this.listRows);
  }

  async save(state, previousState = null, { signal } = {}) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('Sem conexão com a internet. A alteração não foi gravada; conecte-se e tente novamente.');
    }
    if (signal?.aborted) {
      throw new Error('A nuvem não respondeu a tempo. Verifique sua conexão e tente novamente.');
    }
    // A versão de antes vem primeiro: a lista nova com o nome de uma apagada troca a identidade que esse nome tem.
    const previousRows = previousState ? buildRows(this.userId, settleTrash(previousState), this.idMap) : null;
    const rows = buildRows(this.userId, settleTrash(state), this.idMap);
    const changes = MANAGED_TABLES.filter((table) => !this.missingTables?.has(table)).map((table) => {
      const replaceMissing = previousRows === null;
      const changed = this.changedRows(table, previousRows?.get(table) || [], rows.get(table) || []);
      const versions = this.rowVersions.get(table);
      return {
        table,
        replace_missing: replaceMissing,
        expected_versions: replaceMissing
          ? [...versions].map(([id, updatedAt]) => ({
              id,
              user_id: this.userId,
              expected_updated_at: updatedAt,
            }))
          : [],
        rows: changed.map((row) => ({
          ...row,
          expected_updated_at: versions.get(versionId(table, row)) ?? null,
        })),
      };
    });
    let rpcResult;
    try {
      let rpcRequest = this.client.rpc('apply_relational_changes', { p_changes: changes });
      if (signal && typeof rpcRequest?.abortSignal === 'function') {
        rpcRequest = rpcRequest.abortSignal(signal);
      }
      rpcResult = await rpcRequest;
    } catch (rpcError) {
      if (signal?.aborted) {
        throw new Error('A nuvem não respondeu a tempo. Verifique sua conexão e tente novamente.');
      }
      throw rpcError;
    }
    const { data, error } = rpcResult;
    if (signal?.aborted) {
      throw new Error('A nuvem não respondeu a tempo. Verifique sua conexão e tente novamente.');
    }
    if (error) {
      const conflictMessage = typeof error.message === 'string' ? error.message : '';
      // 23505: outro aparelho já criou o mesmo registro (o hábito daquele dia, por exemplo).
      // 23503: outro aparelho já apagou de vez o que este registro usa (a lista do item, por exemplo).
      const isVersionConflict =
        /version_conflict|recarregue os dados da conta|atualizada em outro dispositivo/i.test(conflictMessage) ||
        ['version_conflict', '23503', '23505'].includes(String(error.code || '').toLowerCase());
      if (isVersionConflict) {
        const friendlyMessage =
          conflictMessage ||
          'A linha foi atualizada em outro dispositivo. Recarregue os dados da conta e tente novamente.';
        const versionError = new Error(friendlyMessage);
        versionError.code = 'version_conflict';
        throw versionError;
      }
      console.error('Aurora: a gravação relacional da conta falhou.', error);
      const code = typeof error.code === 'string' && /^[\w-]{1,32}$/.test(error.code) ? `Código ${error.code}. ` : '';
      const message =
        typeof error.message === 'string'
          ? error.message
              .replace(/[\u0000-\u001f\u007f]/g, ' ')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 180)
          : '';
      throw new Error(`Não foi possível salvar as alterações na conta. ${code}${message}`.trim());
    }
    if (!Array.isArray(data)) {
      throw new Error(VERSION_CONFIRMATION_ERROR);
    }
    for (const change of changes) {
      const savedTable = data.find((result) => result?.table === change.table);
      if (!savedTable || !Array.isArray(savedTable.rows)) {
        throw new Error(VERSION_CONFIRMATION_ERROR);
      }
      for (const row of change.rows) {
        const key = versionId(change.table, row);
        if (
          !savedTable.rows.some(
            (saved) => versionId(change.table, saved) === key && typeof saved.updated_at === 'string',
          )
        ) {
          throw new Error(VERSION_CONFIRMATION_ERROR);
        }
      }
    }
    const savedLists = changes.find(({ table }) => table === 'task_lists')?.rows || [];
    savedLists.forEach((row) => this.listRows.set(row.id, row));
    for (const result of data) {
      if (!result || !Array.isArray(result.rows) || !this.rowVersions.has(result.table)) continue;
      const versions = this.rowVersions.get(result.table);
      for (const row of result.rows) {
        const key = versionId(result.table, row);
        if (typeof key === 'string' && typeof row.updated_at === 'string') {
          versions.set(key, row.updated_at);
        }
      }
    }
  }

  async clear() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('Sem conexão com a internet. Os dados não foram apagados.');
    }
    const { error } = await this.client.rpc('clear_relational_data');
    if (error) {
      console.error('Aurora: não foi possível apagar os dados relacionais da conta.', error);
      throw new Error('Não foi possível apagar os dados da conta; os dados restantes foram preservados.');
    }
    this.rawTables = null;
    this.rowVersions = new Map(TABLES.map((table) => [table, new Map()]));
    this.listRows = new Map();
  }
}
