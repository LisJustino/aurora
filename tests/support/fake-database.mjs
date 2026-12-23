// Banco de mentira com as regras do Supabase que o app percebe: o perfil nasce com a conta, a gravação é tudo ou
// nada, cada linha tem versão, existe um registro só por hábito e dia, um nome antigo só por conta e nenhum item fica
// numa lista que não existe.
const TABLES =
  `profiles user_settings task_lists tags tasks subtasks task_tag_assignments weekly_reflections daily_checkins
  diary_entries habits habit_logs water_logs gym_templates gym_template_exercises gym_logs finance_accounts
  finance_recurrences finance_transactions finance_budgets finance_goals cycle_periods cycle_days weight_logs
  trash_records`.split(/\s+/);
/** O que o banco preenche sozinho em quem grava sem passar pelo app. */
const DEFAULTS = {
  tasks: { is_completed: false, priority: 'normal', repeat_rule: 'none', focus_seconds: 0, sort_order: 0 },
  task_lists: { color: '#c97994', sort_order: 0 },
};
const keyOf = (table, row) => (['profiles', 'user_settings'].includes(table) ? row.user_id : row.id);
const refuse = (code, message) => ({ data: null, error: { code, message } });
const repeats = (constraint) => refuse('23505', `duplicate key value violates unique constraint "${constraint}"`);

/** @param {{ userId: string, name?: string }} owner */
export function fakeDatabase({ userId, name = '' }) {
  let tables = new Map(TABLES.map((table) => [table, new Map()]));
  let clock = Date.parse('2026-12-22T12:00:00Z');
  let lastSaved = [];
  let reminders = [];
  tables.get('profiles').set(userId, {
    id: 'perfil',
    user_id: userId,
    display_name: name,
    preferred_name: name,
    updated_at: new Date(clock).toISOString(),
  });

  function load({ p_include_cycle: includeCycle }) {
    const rows = [...tables].map(([table, saved]) => [
      table,
      !includeCycle && table.startsWith('cycle_') ? [] : structuredClone([...saved.values()]),
    ]);
    return { data: Object.fromEntries(rows), error: null };
  }

  function apply({ p_changes: changes }) {
    const next = new Map([...tables].map(([table, saved]) => [table, new Map(saved)]));
    const result = [];
    for (const { table, rows } of changes) {
      const saved = next.get(table);
      if (rows.some((row) => (saved.get(keyOf(table, row))?.updated_at ?? null) !== row.expected_updated_at))
        return refuse('P0001', 'version_conflict: A linha foi atualizada em outro dispositivo.');
      const stored = [];
      for (const { expected_updated_at: _expected, ...row } of rows) {
        const key = keyOf(table, row);
        if (stored.some((other) => keyOf(table, other) === key))
          return refuse('21000', 'ON CONFLICT DO UPDATE command cannot affect row a second time');
        const others = [...saved.values()].filter((other) => other.id !== row.id);
        if (
          table === 'habit_logs' &&
          others.some((other) => other.habit_id === row.habit_id && other.log_date === row.log_date)
        )
          return repeats('habit_logs_habit_id_log_date_key');
        if (row.legacy_id && others.some((other) => other.legacy_id === row.legacy_id))
          return repeats(`${table}_legacy_id_unique`);
        if (table === 'tasks' && row.list_id && !next.get('task_lists').has(row.list_id))
          return refuse('23503', 'insert or update on table "tasks" violates foreign key constraint');
        clock += 1000;
        stored.push({ ...row, updated_at: new Date(clock).toISOString() });
        saved.set(key, stored.at(-1));
      }
      result.push({ table, rows: stored });
    }
    tables = next;
    lastSaved = changes.flatMap(({ table, rows }) => rows.map(() => table));
    return { data: result, error: null };
  }

  /** "Apagar dados e manter a conta": o perfil e as configurações voltam ao começo, o resto some. */
  function clear() {
    clock += 1000;
    const updated = { updated_at: new Date(clock).toISOString() };
    const [profile] = tables.get('profiles').values();
    const [settings] = tables.get('user_settings').values();
    const { id, user_id, created_at } = profile;
    tables = new Map(TABLES.map((table) => [table, new Map()]));
    tables.get('profiles').set(userId, { id, user_id, created_at, display_name: '', preferred_name: '', ...updated });
    if (settings)
      tables.get('user_settings').set(userId, { ...settings, preferences: {}, enabled_areas: {}, ...updated });
    return { data: null, error: null };
  }

  return {
    /** Mesma assinatura do `rpc` do Supabase. */
    async rpc(name, args) {
      if (name === 'load_relational_account') return load(args);
      if (name === 'apply_relational_changes') return apply(args);
      if (name === 'clear_relational_data') return clear();
      if (name === 'purge_cycle_data') ['cycle_days', 'cycle_periods'].forEach((table) => tables.get(table).clear());
      if (name === 'sync_reminders') reminders = args.p_items;
      return { data: null, error: null };
    },
    /** Grava direto numa tabela, como fazem as funções do banco que mexem na conta de outra pessoa. */
    write(table, row) {
      clock += 1000;
      const now = new Date(clock).toISOString();
      const added = { is_test_data: false, deleted_at: null, created_at: now, ...DEFAULTS[table] };
      const key = keyOf(table, row);
      const saved = tables.get(table);
      saved.set(key, { ...(saved.has(key) ? null : { ...added, user_id: userId }), ...row, updated_at: now });
    },
    /** Tabela de cada linha da última gravação. */
    saved: () => lastSaved,
    rows: (table) => [...tables.get(table).values()],
    /** A última agenda de lembretes recebida. */
    reminders: () => reminders,
  };
}
