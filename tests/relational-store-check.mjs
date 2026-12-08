import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { RelationalAccountStore } from '../src/js/data/relational-account-store.js';
import {
  isValidCycleSexualLog,
  isValidCycleSocialLog,
  isValidCycleTrackingLog,
} from '../src/js/features/cycle/log.js';

for (const migrationName of [
  '20261028190000_relational_persistence.sql',
  '20261029021000_relational_upsert_conflict_target.sql',
]) {
  const migration = await readFile(new URL(`../supabase/migrations/${migrationName}`, import.meta.url), 'utf8');
  assert.match(migration, /when table_name in \('profiles', 'user_settings'\) then 'user_id'/i);
  assert.match(migration, /else 'id'\s+end;/i);
  assert.match(migration, /on conflict \(%I\) do update set %s/i);
  assert.doesNotMatch(migration, /on conflict\s+do update/i);
}
const versionConflictMigration = await readFile(
  new URL('../supabase/migrations/20261030100000_relational_version_conflict.sql', import.meta.url),
  'utf8',
);
assert.match(versionConflictMigration, /returns jsonb/i);
assert.match(versionConflictMigration, /for update/i);
assert.match(versionConflictMigration, /version_conflict:/i);
assert.match(versionConflictMigration, /on conflict \(%I\) do update set %s/i);
assert.match(versionConflictMigration, /returning id, user_id, updated_at/i);
assert.match(versionConflictMigration, /replace_missing/i);
assert.match(versionConflictMigration, /greatest\(clock_timestamp\(\), old\.updated_at \+ interval '1 microsecond'\)/i);
assert.doesNotMatch(versionConflictMigration, /study_subjects|study_sessions/i);
assert.doesNotMatch(versionConflictMigration, /''raise exception/i);
const accountSnapshotMigration = await readFile(
  new URL('../supabase/migrations/20261121000000_relational_account_snapshot.sql', import.meta.url),
  'utf8',
);
assert.match(accountSnapshotMigration, /load_relational_account\(p_include_cycle boolean default true\)/i);
assert.match(accountSnapshotMigration, /security invoker/i);
assert.match(accountSnapshotMigration, /auth\.uid\(\)/i);
assert.match(accountSnapshotMigration, /grant execute on function public\.load_relational_account\(boolean\) to authenticated/i);
assert.doesNotMatch(accountSnapshotMigration, /security definer/i);
const settledDateMigration = await readFile(
  new URL('../supabase/migrations/20261029030000_finance_settled_date.sql', import.meta.url),
  'utf8',
);
assert.match(settledDateMigration, /add column if not exists settled_date date/i);
assert.doesNotMatch(settledDateMigration, /update\s+public\.finance_transactions/i);
const installmentFinanceMigration = await readFile(
  new URL('../supabase/migrations/20261104000000_finance_installment_interest_and_anticipation.sql', import.meta.url),
  'utf8',
);
assert.match(installmentFinanceMigration, /add column if not exists interest_cents bigint/i);
assert.match(installmentFinanceMigration, /add column if not exists anticipated_date date/i);
assert.match(installmentFinanceMigration, /add column if not exists invoice_installment boolean not null default false/i);
assert.match(installmentFinanceMigration, /interest_cents <= amount_cents/i);
assert.doesNotMatch(installmentFinanceMigration, /update\s+public\.finance_transactions/i);
const goalAccountMigration = await readFile(
  new URL('../supabase/migrations/20261110000000_finance_goal_account_link.sql', import.meta.url),
  'utf8',
);
assert.match(goalAccountMigration, /add column if not exists linked_account_id uuid/i);
assert.match(goalAccountMigration, /foreign key \(user_id, linked_account_id\)/i);
assert.match(goalAccountMigration, /references public\.finance_accounts \(user_id, id\)/i);
assert.match(goalAccountMigration, /on delete restrict/i);
assert.match(goalAccountMigration, /where linked_account_id is not null and deleted_at is null/i);
assert.doesNotMatch(goalAccountMigration, /update\s+public\.finance_goals/i);
const taskIconsMigration = await readFile(
  new URL('../supabase/migrations/20261104210000_task_icons.sql', import.meta.url),
  'utf8',
);
assert.match(taskIconsMigration, /add column if not exists icon_key text/i);
assert.doesNotMatch(taskIconsMigration, /update\s+public\.tasks/i);
const ownerEnforcementMigration = await readFile(
  new URL('../supabase/migrations/20261127000000_relational_owner_enforcement.sql', import.meta.url),
  'utf8',
);
assert.match(ownerEnforcementMigration, /create or replace function public\.enforce_authenticated_owner/i);
assert.match(ownerEnforcementMigration, /new\.user_id := \(select auth\.uid\(\)\)/i);
assert.match(ownerEnforcementMigration, /before insert or update of user_id/i);
assert.match(ownerEnforcementMigration, /for each row execute function public\.enforce_authenticated_owner/i);
assert.match(ownerEnforcementMigration, /Uma sessão autenticada é obrigatória/i);
const taskIntegrationKeysMigration = await readFile(
  new URL('../supabase/migrations/20261118000000_task_integration_keys.sql', import.meta.url),
  'utf8',
);
assert.match(taskIntegrationKeysMigration, /alter column group_key type text/i);
assert.match(taskIntegrationKeysMigration, /alter column group_title type text/i);
assert.doesNotMatch(taskIntegrationKeysMigration, /update\s+public\.tasks/i);
const legacyTaskMfaPolicyMigration = await readFile(
  new URL('../supabase/migrations/20261118010000_tasks_legacy_mfa_policy.sql', import.meta.url),
  'utf8',
);
assert.match(legacyTaskMfaPolicyMigration, /drop policy if exists "Owners with MFA access" on public\.tasks/i);
assert.match(legacyTaskMfaPolicyMigration, /for all to authenticated[\s\S]*auth\.uid\(\).*user_id[\s\S]*with check/i);
const checkinsMigration = await readFile(
  new URL('../supabase/migrations/20261105100000_daily_checkins.sql', import.meta.url),
  'utf8',
);
assert.match(checkinsMigration, /create table public\.daily_checkins/i);
assert.match(checkinsMigration, /unique \(user_id, checkin_date\)/i);
assert.match(checkinsMigration, /enable row level security/i);
assert.match(checkinsMigration, /'task_tag_assignments', 'weekly_reflections', 'daily_checkins'/i);
assert.match(checkinsMigration, /version_conflict:/i);
assert.match(checkinsMigration, /for update/i);
assert.match(checkinsMigration, /returns jsonb/i);
assert.match(checkinsMigration, /'daily_checkins', 'weekly_reflections', 'task_tag_assignments'/i);
assert.doesNotMatch(checkinsMigration, /study_subjects|study_sessions/i);
const financeAccountMigration = await readFile(
  new URL('../supabase/migrations/20261030110000_finance_account_types_and_card_link.sql', import.meta.url),
  'utf8',
);
assert.match(financeAccountMigration, /set account_type = 'checking'\s+where account_type = 'cash'/i);
assert.match(financeAccountMigration, /'checking', 'savings', 'investment', 'credit'/i);
assert.match(
  financeAccountMigration,
  /check \(account_types <@ array\['checking', 'savings', 'investment', 'cash'\]::text\[\]\)/i,
);
assert.match(financeAccountMigration, /linked_account_id uuid/i);
assert.match(financeAccountMigration, /foreign key \(user_id, linked_account_id\)/i);
assert.match(financeAccountMigration, /on delete set null \(linked_account_id\)/i);
assert.match(financeAccountMigration, /linked_account_id is null or account_type = 'credit'/i);
const cycleIntimacyMigration = await readFile(
  new URL('../supabase/migrations/20261102000000_cycle_intimacy_tracking.sql', import.meta.url),
  'utf8',
);
assert.match(cycleIntimacyMigration, /add column if not exists masturbation_activity boolean/i);
assert.match(cycleIntimacyMigration, /add column if not exists orgasm_count integer/i);
assert.match(cycleIntimacyMigration, /if not exists \([\s\S]*cycle_days_orgasm_count_check/i);
assert.match(cycleIntimacyMigration, /orgasm_count is null or orgasm_count between 0 and 99/i);
const cycleIntimacyOptionsMigration = await readFile(
  new URL('../supabase/migrations/20261111000000_cycle_intimacy_options.sql', import.meta.url),
  'utf8',
);
assert.match(cycleIntimacyOptionsMigration, /add column if not exists sex_toys_used boolean/i);
assert.match(cycleIntimacyOptionsMigration, /add column if not exists libido_level text/i);
assert.match(cycleIntimacyOptionsMigration, /add column if not exists orgasm_occurred boolean/i);
assert.match(cycleIntimacyOptionsMigration, /libido_level is null or libido_level in \('high', 'low'\)/i);
assert.doesNotMatch(cycleIntimacyOptionsMigration, /update\s+public\.cycle_days/i);
assert.equal(isValidCycleSexualLog({ sexualActivity: false }), true);
assert.equal(isValidCycleSexualLog({ libido: 'high', orgasmOccurred: false, sexToysUsed: true }), true);
assert.equal(isValidCycleSexualLog({ libido: 'medium' }), false);
assert.equal(isValidCycleSexualLog({ orgasmOccurred: 'no' }), false);
const cycleSocialMigration = await readFile(
  new URL('../supabase/migrations/20261111010000_cycle_social_tracking.sql', import.meta.url),
  'utf8',
);
assert.match(cycleSocialMigration, /add column if not exists social text\[\] not null default '\{\}'::text\[\]/i);
assert.match(cycleSocialMigration, /cycle_days_social_options_check/i);
assert.equal(isValidCycleSocialLog({ social: ['interaction', 'interaction-helped'] }), true);
assert.equal(isValidCycleSocialLog({ social: ['not-an-option'] }), false);
assert.equal(isValidCycleSocialLog({ social: ['interaction', 'interaction'] }), false);
assert.equal(isValidCycleTrackingLog({
  weightKg: 65.5,
  ovulationTestResult: 'positive',
  pregnancyTestResult: 'undisclosed',
  medicationTaken: false,
}), true);
assert.equal(isValidCycleTrackingLog({ weightKg: 401 }), false);
assert.equal(isValidCycleTrackingLog({ weightKg: 65.55 }), false);
assert.equal(isValidCycleTrackingLog({ ovulationTestResult: 'maybe' }), false);
assert.equal(isValidCycleTrackingLog({ medicationTaken: 'yes' }), false);
const cycleDailyTrackingMigration = await readFile(
  new URL('../supabase/migrations/20261111020000_cycle_daily_tracking.sql', import.meta.url),
  'utf8',
);
assert.match(cycleDailyTrackingMigration, /add column if not exists weight_kg numeric\(5, 2\)/i);
assert.match(cycleDailyTrackingMigration, /add column if not exists ovulation_test_result text/i);
assert.match(cycleDailyTrackingMigration, /add column if not exists pregnancy_test_result text/i);
assert.match(cycleDailyTrackingMigration, /add column if not exists medication_taken boolean/i);
assert.match(cycleDailyTrackingMigration, /weight_kg is null or weight_kg between 20 and 400/i);
assert.doesNotMatch(cycleDailyTrackingMigration, /update\s+public\.cycle_days/i);

const trashCollectionMigration = await readFile(
  new URL('../supabase/migrations/20261029040000_trash_cycle_collection.sql', import.meta.url),
  'utf8',
);
assert.match(trashCollectionMigration, /drop constraint if exists trash_records_collection_check/i);
assert.match(trashCollectionMigration, /'cycle', 'cycleLog'/i);
assert.match(trashCollectionMigration, /drop constraint if exists trash_records_entity_table_check/i);
assert.match(trashCollectionMigration, /'cycle_periods', 'cycle_days'/i);
assert.match(trashCollectionMigration, /validate constraint trash_records_collection_check/i);
assert.match(trashCollectionMigration, /validate constraint trash_records_entity_table_check/i);
assert.doesNotMatch(trashCollectionMigration, /invalid_collection_count/i);
assert.doesNotMatch(trashCollectionMigration, /invalid_entity_table_count/i);

const studyRemovalMigration = await readFile(
  new URL('../supabase/migrations/20261029050000_remove_studies.sql', import.meta.url),
  'utf8',
);
assert.match(studyRemovalMigration, /delete from public\.user_data where slice in \('subjects', 'sessions', 'timer'\)/i);
assert.match(studyRemovalMigration, /drop table if exists public\.study_sessions/i);
assert.match(studyRemovalMigration, /drop table if exists public\.study_subjects/i);
assert.match(studyRemovalMigration, /drop column if exists subject_id/i);
assert.match(studyRemovalMigration, /check \(timer_kind = 'pomodoro'\)/i);
const pomodoroRemovalMigration = await readFile(new URL('../supabase/migrations/20261123230000_remove_pomodoro_data.sql', import.meta.url), 'utf8');
for (const table of ['pomodoro_daily_stats', 'timer_state', 'push_subscriptions']) {
  assert.match(pomodoroRemovalMigration, new RegExp(`delete from public\\.${table};`));
}
assert.doesNotMatch(pomodoroRemovalMigration, /drop table/i);
assert.match(studyRemovalMigration, /slice_count <> 10/i);
const activeAllowlist = studyRemovalMigration.match(
  /table_allowlist constant text\[\] := array\[([\s\S]*?)\];/i,
);
assert.ok(activeAllowlist);
assert.doesNotMatch(activeAllowlist[1], /study_subjects|study_sessions/i);

const rlsIsolationTest = await readFile(
  new URL('../supabase/tests/rls_isolation.sql', import.meta.url),
  'utf8',
);
assert.match(rlsIsolationTest, /valid-trash-a/i);
assert.match(rlsIsolationTest, /when check_violation/i);
assert.match(rlsIsolationTest, /The owner trigger must assign the cross-user trash insert to the session user/i);
assert.match(rlsIsolationTest, /Anonymous users read user_keys/i);
assert.match(rlsIsolationTest, /Anonymous users read user_data/i);
assert.match(rlsIsolationTest, /User A read User B vault key/i);
assert.match(rlsIsolationTest, /User A read User B legacy data/i);
assert.match(rlsIsolationTest, /User A inserted User C vault key/i);
assert.match(rlsIsolationTest, /The owner trigger must assign the cross-user legacy insert to the session user/i);
assert.match(rlsIsolationTest, /masturbation_activity, sex_toys_used,[\s\S]*libido_level, orgasm_occurred, orgasm_count/i);
assert.match(rlsIsolationTest, /'2026-03-01', array\['concentration', 'memory'\], array\['interaction', 'interaction-helped'\],[\s\S]*true, true, true, 'high', true, 2/i);
assert.match(rlsIsolationTest, /The social options constraint accepted an unknown value/i);
assert.match(rlsIsolationTest, /'2026-03-02', true, true, true, 'high', true, 100/i);
assert.match(rlsIsolationTest, /The orgasm count constraint accepted 100/i);
assert.match(rlsIsolationTest, /public\.apply_relational_changes\(jsonb_build_array/i);
assert.match(rlsIsolationTest, /expected_versions/i);
assert.match(rlsIsolationTest, /version_conflict:/i);

const userId = 'c8f73ed5-b6d6-4f4a-9c4a-93cbcb7477ac';
const writes = [];
const versionStamp = '2026-10-30T12:00:00.000Z';
const client = {
  async rpc(name, args) {
    writes.push({ name, args });
    return {
      data: args.p_changes.map(({ table, rows }) => ({
        table,
        rows: rows.map((row) => ({
          id: table === 'profiles' || table === 'user_settings' ? `stored-${table}` : row.id,
          user_id: row.user_id,
          updated_at: versionStamp,
        })),
      })),
      error: null,
    };
  },
};
const state = {
  settings: {
    profile: { name: 'Pessoa', preferredName: 'Pessoa' },
    areas: { finances: true, gym: true },
    lists: [],
    cats: { out: [], in: [] },
    prefs: {
      releaseNotesSeen: 'release-123',
      financeValuesHidden: true,
      trash: [{
        id: 'trashed-cycle-period',
        deletedAt: Date.parse('2026-10-29T12:00:00Z'),
        label: 'Ciclo: período removido',
        records: [{
          collection: 'cycle',
          key: '2026-10-10|2026-10-12',
          index: 0,
          value: { start: '2026-10-10', end: '2026-10-12' },
        }],
      }],
      birthday: { month: 10, day: 29, ageAtReference: 26, referenceDate: '2026-10-29' },
      birthdayCorrectionUsed: false,
      firstStepsDismissed: true,
      firstStepsStarted: true,
      profileAppearance: {
        avatar: 'flower',
        avatarColor: 'sage',
        greeting: 'oi',
        avatarImage: 'data:image/jpeg;base64,/9j/AAAA',
      },
      weeklyReflection: { weekOf: '2026-11-02', text: 'Mais pausas' },
      annualPlans: {
        2027: {
          intention: 'Abrir espaço para o que importa.',
          goals: [{ id: 'annual-goal-1', title: 'Viajar', action: 'Pesquisar destinos', quarter: 'q2', done: false, taskId: 'legacy-task-id' }],
        },
      },
      homeLayout: { order: ['today', 'summary', 'quick', 'habits'], visible: ['summary', 'today'] },
      homeMode: 'focus',
      homeModes: {
        overview: { layout: { order: ['today', 'habits', 'summary', 'quick'], visible: ['today', 'summary'] }, shortcuts: ['task'] },
        focus: { layout: { order: ['quick', 'today', 'habits', 'summary'], visible: ['quick', 'today'] }, shortcuts: ['task', 'pomodoro'] },
        routine: { layout: { order: ['habits', 'today', 'summary', 'quick'], visible: ['habits', 'today'] }, shortcuts: ['habit'] },
      },
      homeShortcuts: ['task', 'pomodoro'],
      homeMessage: 'Um passo de cada vez.',
      areaColors: { planning: 'coral', habits: 'sage' },
    },
    onboardingComplete: true,
    introSeen: true,
  },
  tasks: [{ id: 'legacy-task-id', title: 'Tarefa', done: false, priority: 'normal', icon: 'book', subtasks: [], tags: [] }],
  habits: [{
    id: 'water-habit',
    name: 'Beber água',
    days: [0, 1, 2, 3, 4, 5, 6],
    completions: [],
    status: 'active',
    tracking: 'water',
    waterGoalMl: 2750,
  }],
  water: [{ id: 'water-log-1', ml: 250, at: '2026-10-29T12:00:00.000Z' }],
  checkins: [{ date: '2026-11-05', energy: 'low', time: '30m', dismissed: false, deferred: ['legacy-task-id'] }],
  gym: {
    templates: [{ id: 'legacy-template', name: 'Treino antigo', exercises: ['Alongamento'] }],
    logs: [{ id: 'legacy-workout', date: '2026-10-29', name: 'Treino antigo', minutes: 25, notes: 'Registro preservado' }],
  },
  finance: {
    accounts: [
      { id: 'account-1', name: 'Conta', type: 'checking', initialCents: 0 },
      { id: 'investment-1', name: 'Investimentos', type: 'investment', initialCents: 12000 },
      { id: 'card-1', name: 'Cartão', type: 'credit', initialCents: 0, linkedAccountId: 'investment-1' },
      { id: 'card-stale-link', name: 'Cartão sem vínculo válido', type: 'credit', initialCents: 0, linkedAccountId: 'missing-account' },
      { id: 'cash-legacy', name: 'Carteira antiga', type: 'cash', initialCents: 500 },
    ],
    tx: [
      { id: 'tx-1', type: 'out', accountId: 'account-1', cents: 1234, date: '2026-10-28', settledDate: '2026-10-29', interestCents: 34, anticipatedDate: '2026-10-30', invoiceInstallment: true, desc: 'Teste' },
      { id: 'tx-legacy', type: 'in', accountId: 'account-1', cents: 2500, date: '2026-10-27', desc: 'Antigo' },
      { id: 'tx-cash', type: 'in', accountId: 'cash-legacy', cents: 500, date: '2026-10-26', desc: 'Saldo preservado' },
      { id: 'tx-recurring', type: 'out', accountId: 'account-1', cents: 1800, date: '2026-10-25', desc: 'Aluguel', recId: 'rec-rent' },
    ],
    budgets: { Mercado: { cents: 5000 } },
    goals: [{
      id: 'goal-1',
      name: 'Reserva',
      targetCents: 50000,
      savedCents: 10000,
      deadline: null,
      linkedAccountId: 'investment-1',
    }],
    recurring: [{
      id: 'rec-rent',
      type: 'out',
      accountId: 'account-1',
      cents: 1800,
      day: 25,
      startYM: '2026-10',
      category: 'Moradia',
      desc: 'Aluguel',
    }],
  },
  cycle: [{ start: '2026-10-25', end: '2026-10-29' }],
  cycleLog: {
    '2026-10-28': {
      sexualActivity: true,
      contraceptionMethods: ['condom'],
      masturbationActivity: true,
      sexToysUsed: true,
      libido: 'high',
      orgasmOccurred: true,
      orgasmCount: 2,
      mood: ['concentration', 'memory'],
      social: ['interaction', 'interaction-helped'],
      weightKg: 65.5,
      ovulationTestResult: 'positive',
      pregnancyTestResult: 'negative',
      medicationTaken: true,
    },
    '2026-10-29': {
      sexualActivity: false,
      libido: 'low',
      orgasmOccurred: false,
    },
  },
  weight: [],
};

const store = new RelationalAccountStore(client, userId);
await store.save(state);
assert.equal(writes.length, 1);
assert.equal(writes[0].name, 'apply_relational_changes');
const changeByTable = new Map(writes[0].args.p_changes.map((change) => [change.table, change.rows]));
const orderedTables = writes[0].args.p_changes.map((change) => change.table);
const taskDatabaseId = changeByTable.get('tasks')[0].id;
assert.equal(changeByTable.get('tasks')[0].legacy_id, 'legacy-task-id');
assert.equal(changeByTable.get('tasks')[0].icon_key, 'book');
assert.equal(changeByTable.get('user_settings')[0].preferences.annualPlans[2027].goals[0].taskId, 'legacy-task-id');
assert.equal(changeByTable.get('weekly_reflections')[0].week_of, '2026-11-02');
assert.equal(changeByTable.get('weekly_reflections')[0].reflection, 'Mais pausas');
assert.equal(changeByTable.get('finance_transactions')[0].amount_cents, 1234);
assert.equal(changeByTable.get('finance_transactions')[0].settled_date, '2026-10-29');
assert.equal(changeByTable.get('finance_transactions')[1].settled_date, null);
assert.equal(changeByTable.get('finance_transactions')[0].user_id, userId);
const recurrenceRow = changeByTable.get('finance_recurrences')[0];
const recurringTransactionRow = changeByTable.get('finance_transactions').find((row) => row.legacy_id === 'tx-recurring');
assert.equal(recurringTransactionRow.recurrence_id, recurrenceRow.id);
assert.ok(orderedTables.indexOf('finance_recurrences') < orderedTables.indexOf('finance_transactions'));
const accountRowsByLegacyId = new Map(changeByTable.get('finance_accounts').map((row) => [row.legacy_id, row]));
assert.equal(accountRowsByLegacyId.get('investment-1').account_type, 'investment');
assert.equal(accountRowsByLegacyId.get('cash-legacy').account_type, 'checking');
assert.equal(accountRowsByLegacyId.get('card-1').linked_account_id, accountRowsByLegacyId.get('investment-1').id);
assert.equal(accountRowsByLegacyId.get('card-stale-link').linked_account_id, null);
const goalRow = changeByTable.get('finance_goals').find((row) => row.legacy_id === 'goal-1');
assert.equal(goalRow.linked_account_id, accountRowsByLegacyId.get('investment-1').id);
assert.equal(changeByTable.get('finance_transactions').find((row) => row.legacy_id === 'tx-cash').account_id, accountRowsByLegacyId.get('cash-legacy').id);
assert.deepEqual(changeByTable.get('user_settings')[0].account_types, ['checking', 'savings', 'investment']);
assert.equal(changeByTable.get('finance_budgets')[0].amount_cents, 5000);
assert.equal(changeByTable.get('cycle_periods')[0].start_date, '2026-10-25');
assert.equal(changeByTable.get('cycle_periods')[0].end_date, '2026-10-29');
const cycleDayRow = changeByTable.get('cycle_days')[0];
assert.equal(cycleDayRow.log_date, '2026-10-28');
assert.equal(cycleDayRow.sexual_activity, true);
assert.deepEqual(cycleDayRow.contraception_methods, ['condom']);
assert.equal(cycleDayRow.masturbation_activity, true);
assert.equal(cycleDayRow.sex_toys_used, true);
assert.equal(cycleDayRow.libido_level, 'high');
assert.equal(cycleDayRow.orgasm_occurred, true);
assert.equal(cycleDayRow.orgasm_count, 2);
assert.deepEqual(cycleDayRow.mood, ['concentration', 'memory']);
assert.deepEqual(cycleDayRow.social, ['interaction', 'interaction-helped']);
assert.equal(cycleDayRow.weight_kg, 65.5);
assert.equal(cycleDayRow.ovulation_test_result, 'positive');
assert.equal(cycleDayRow.pregnancy_test_result, 'negative');
assert.equal(cycleDayRow.medication_taken, true);
const explicitNoSexRow = changeByTable.get('cycle_days').find((row) => row.log_date === '2026-10-29');
assert.equal(explicitNoSexRow.sexual_activity, false);
assert.equal(explicitNoSexRow.libido_level, 'low');
assert.equal(explicitNoSexRow.orgasm_occurred, false);
assert.equal(changeByTable.get('water_logs')[0].amount_ml, 250);
assert.equal(changeByTable.get('water_logs')[0].recorded_at, '2026-10-29T12:00:00.000Z');
const checkinRow = changeByTable.get('daily_checkins')[0];
assert.equal(checkinRow.checkin_date, '2026-11-05');
assert.equal(checkinRow.legacy_id, '2026-11-05');
assert.equal(checkinRow.energy, 'low');
assert.equal(checkinRow.available_time, '30m');
assert.deepEqual(checkinRow.deferred_task_ids, ['legacy-task-id']);
assert.equal(checkinRow.expected_updated_at, null);
const trashedPeriod = changeByTable.get('cycle_periods').find((row) => row.start_date === '2026-10-10');
assert.ok(trashedPeriod?.deleted_at);
assert.equal(changeByTable.get('trash_records')[0].entity_table, 'cycle_periods');
assert.equal(changeByTable.get('trash_records')[0].record_key, '2026-10-10|2026-10-12');
assert.equal(changeByTable.get('profiles')[0].display_name, 'Pessoa');
assert.equal(changeByTable.get('user_settings')[0].preferences.onboardingComplete, true);
assert.equal(changeByTable.get('user_settings')[0].preferences.introSeen, true);
assert.equal(changeByTable.get('user_settings')[0].preferences.releaseNotesSeen, 'release-123');
assert.equal(changeByTable.get('user_settings')[0].preferences.financeValuesHidden, true);
assert.deepEqual(changeByTable.get('user_settings')[0].preferences.birthday, {
  month: 10, day: 29, ageAtReference: 26, referenceDate: '2026-10-29',
});
assert.equal(changeByTable.get('user_settings')[0].preferences.birthdayCorrectionUsed, false);
assert.equal(changeByTable.get('user_settings')[0].preferences.firstStepsDismissed, true);
assert.equal(changeByTable.get('user_settings')[0].preferences.firstStepsStarted, true);
assert.deepEqual(changeByTable.get('user_settings')[0].preferences.habitWaterGoals, { 'water-habit': 2750 });
assert.deepEqual(changeByTable.get('user_settings')[0].preferences.annualPlans, {
  2027: {
    intention: 'Abrir espaço para o que importa.',
    goals: [{ id: 'annual-goal-1', title: 'Viajar', action: 'Pesquisar destinos', quarter: 'q2', done: false, taskId: 'legacy-task-id' }],
  },
});
assert.deepEqual(changeByTable.get('user_settings')[0].preferences.profileAppearance, {
  avatar: 'flower',
  avatarColor: 'sage',
  greeting: 'oi',
  avatarImage: 'data:image/jpeg;base64,/9j/AAAA',
});
assert.deepEqual(changeByTable.get('user_settings')[0].preferences.homeLayout, {
  order: ['today', 'summary', 'quick', 'habits'],
  visible: ['summary', 'today'],
});
assert.equal(changeByTable.get('user_settings')[0].preferences.homeMode, 'focus');
assert.deepEqual(changeByTable.get('user_settings')[0].preferences.homeShortcuts, ['task', 'pomodoro']);
assert.equal(changeByTable.get('user_settings')[0].preferences.homeMessage, 'Um passo de cada vez.');
assert.deepEqual(changeByTable.get('user_settings')[0].preferences.areaColors, { planning: 'coral', habits: 'sage' });
assert.deepEqual(changeByTable.get('user_settings')[0].preferences.homeModes.focus, {
  layout: { order: ['quick', 'today', 'habits', 'summary'], visible: ['quick', 'today'] },
  shortcuts: ['task', 'pomodoro'],
});
assert.deepEqual(changeByTable.get('user_settings')[0].enabled_areas, { finances: true, gym: true });
assert.equal(changeByTable.has('push_subscriptions'), false);
assert.equal(changeByTable.has('study_subjects'), false);
assert.equal(changeByTable.has('study_sessions'), false);
assert.equal(changeByTable.has('timer_state'), false);
assert.equal(changeByTable.has('pomodoro_daily_stats'), false);
assert.equal(changeByTable.get('gym_templates')[0].name, 'Treino antigo');
assert.equal(changeByTable.get('gym_template_exercises')[0].name, 'Alongamento');
assert.equal(changeByTable.get('gym_logs')[0].notes, 'Registro preservado');
assert.equal(writes[0].args.p_changes[0].replace_missing, true);
assert.ok(changeByTable.get('tasks').every((row) => row.expected_updated_at === null));

await store.save(state);
const replaceChanges = new Map(writes[1].args.p_changes.map((change) => [change.table, change]));
assert.equal(replaceChanges.get('tasks').replace_missing, true);
assert.ok(replaceChanges.get('tasks').expected_versions.some((row) => row.id === taskDatabaseId && row.expected_updated_at === versionStamp));

await store.save(state, state);
assert.ok(writes[2].args.p_changes.every(({ rows, replace_missing }) => rows.length === 0 && !replace_missing));

const changedState = structuredClone(state);
changedState.tasks[0].title = 'Tarefa atualizada';
changedState.settings.profile.preferredName = 'Nome atualizado';
await store.save(changedState, state);
const changedRows = new Map(writes[3].args.p_changes.map(({ table, rows }) => [table, rows]));
assert.equal(changedRows.get('tasks').length, 1);
assert.equal(changedRows.get('tasks')[0].title, 'Tarefa atualizada');
assert.equal(changedRows.get('tasks')[0].expected_updated_at, versionStamp);
assert.equal(changedRows.get('profiles').length, 1);
assert.equal(changedRows.get('profiles')[0].expected_updated_at, versionStamp);
assert.ok(writes[3].args.p_changes.every(({ rows, replace_missing }) => rows.length === 0 || !replace_missing));

const deletedState = structuredClone(changedState);
deletedState.tasks = [];
await store.save(deletedState, changedState);
const deletedTask = writes[4].args.p_changes.find(({ table }) => table === 'tasks').rows[0];
assert.ok(deletedTask.deleted_at);
assert.equal(deletedTask.expected_updated_at, versionStamp);

const loadClient = {
  from(table) {
    return {
      select() {
        return this;
      },
      async range() {
        return { data: changeByTable.get(table) || [], error: null };
      },
    };
  },
};
const loadedState = await new RelationalAccountStore(loadClient, userId).load();
assert.equal(loadedState.settings.areas.gym, true);
assert.equal(loadedState.settings.prefs.annualPlans[2027].goals[0].taskId, 'legacy-task-id');
assert.deepEqual(loadedState.settings.prefs.weeklyReflection, { weekOf: '2026-11-02', text: 'Mais pausas' });
assert.equal(Object.hasOwn(loadedState, 'pomodoro'), false);
assert.deepEqual(loadedState.gym.templates[0].exercises, ['Alongamento']);
assert.equal(loadedState.gym.templates[0].id, 'legacy-template');
assert.equal(loadedState.gym.logs[0].id, 'legacy-workout');
assert.equal(loadedState.gym.logs[0].notes, 'Registro preservado');
assert.equal(loadedState.finance.accounts.find((account) => account.id === 'cash-legacy').type, 'checking');
assert.equal(loadedState.finance.accounts.find((account) => account.id === 'card-1').linkedAccountId, 'investment-1');
assert.equal(loadedState.finance.goals.find((goal) => goal.id === 'goal-1').linkedAccountId, 'investment-1');
assert.equal(loadedState.finance.accounts.find((account) => account.id === 'investment-1').initialCents, 12000);
const loadedInvestment = loadedState.finance.accounts.find((account) => account.id === 'investment-1');
for (const field of ['bank', 'limitCents', 'closingDay', 'dueDay']) {
  assert.equal(Object.hasOwn(loadedInvestment, field), false, `Campo opcional ${field} deve ficar ausente quando o banco retorna null`);
}
assert.equal(loadedState.settings.prefs.firstStepsDismissed, true);
assert.equal(loadedState.settings.prefs.firstStepsStarted, true);
assert.equal(loadedState.settings.prefs.releaseNotesSeen, 'release-123');
assert.equal(loadedState.settings.prefs.financeValuesHidden, true);
assert.deepEqual(loadedState.checkins, [{
  date: '2026-11-05', energy: 'low', time: '30m', dismissed: false, deferred: ['legacy-task-id'],
}]);
assert.deepEqual(loadedState.settings.prefs.profileAppearance, {
  avatar: 'flower',
  avatarColor: 'sage',
  greeting: 'oi',
  avatarImage: 'data:image/jpeg;base64,/9j/AAAA',
});
assert.deepEqual(loadedState.settings.prefs.annualPlans, {
  2027: {
    intention: 'Abrir espaço para o que importa.',
    goals: [{ id: 'annual-goal-1', title: 'Viajar', action: 'Pesquisar destinos', quarter: 'q2', done: false, taskId: 'legacy-task-id' }],
  },
});
assert.deepEqual(loadedState.settings.prefs.homeLayout, {
  order: ['today', 'summary', 'quick', 'habits'],
  visible: ['summary', 'today'],
});
assert.equal(loadedState.settings.prefs.homeMode, 'focus');
assert.deepEqual(loadedState.settings.prefs.homeShortcuts, ['task', 'pomodoro']);
assert.equal(loadedState.settings.prefs.homeMessage, 'Um passo de cada vez.');
assert.deepEqual(loadedState.settings.prefs.areaColors, { planning: 'coral', habits: 'sage' });
assert.deepEqual(loadedState.settings.prefs.homeModes.focus, {
  layout: { order: ['quick', 'today', 'habits', 'summary'], visible: ['quick', 'today'] },
  shortcuts: ['task', 'pomodoro'],
});
assert.equal(loadedState.finance.tx[0].settledDate, '2026-10-29');
assert.equal(loadedState.finance.tx[0].interestCents, 34);
assert.equal(loadedState.finance.tx[0].anticipatedDate, '2026-10-30');
assert.equal(loadedState.finance.tx[0].invoiceInstallment, true);
assert.equal(loadedState.finance.tx[1].settledDate, undefined);
assert.equal(loadedState.finance.tx[1].interestCents, undefined);
assert.equal(loadedState.finance.tx[1].anticipatedDate, undefined);
assert.equal(loadedState.finance.tx[1].invoiceInstallment, undefined);
assert.deepEqual(loadedState.cycleLog['2026-10-28'], {
  mood: ['concentration', 'memory'],
  social: ['interaction', 'interaction-helped'],
  weightKg: 65.5,
  ovulationTestResult: 'positive',
  pregnancyTestResult: 'negative',
  medicationTaken: true,
  sexualActivity: true,
  contraceptionMethods: ['condom'],
  masturbationActivity: true,
  sexToysUsed: true,
  libido: 'high',
  orgasmOccurred: true,
  orgasmCount: 2,
  sample: undefined,
});
assert.deepEqual(loadedState.cycleLog['2026-10-29'], {
  sexualActivity: false,
  libido: 'low',
  orgasmOccurred: false,
  sample: undefined,
});
assert.deepEqual(loadedState.cycle, [{ start: '2026-10-25', end: '2026-10-29', sample: undefined }]);
assert.deepEqual(loadedState.water, [{
  id: 'water-log-1',
  ml: 250,
  at: '2026-10-29T12:00:00.000Z',
  sample: undefined,
}]);
assert.equal(loadedState.habits.find((habit) => habit.id === 'water-habit').waterGoalMl, 2750);
const trashedPeriodRecord = loadedState.settings.prefs.trash[0].records[0];
assert.equal(trashedPeriodRecord.collection, 'cycle');
assert.equal(trashedPeriodRecord.key, '2026-10-10|2026-10-12');
assert.deepEqual(trashedPeriodRecord.value, {
  start: '2026-10-10',
  end: '2026-10-12',
  sample: undefined,
});

const restrictedQueries = [];
let restrictedChanges = [];
const restrictedLoadClient = {
  from(table) {
    const query = {
      select() { return this; },
      not(...filter) {
        restrictedQueries.push({ table, filter });
        return this;
      },
      async range() {
        const rows = changeByTable.get(table) || [];
        return {
          data: table === 'trash_records'
            ? rows.filter((row) => !['cycle', 'cycleLog'].includes(row.collection))
            : rows,
          error: null,
        };
      },
    };
    restrictedQueries.push({ table });
    return query;
  },
  async rpc(_name, args) {
    if (_name === 'load_relational_account') {
      return { data: null, error: { code: 'PGRST202', message: 'function not found' } };
    }
    restrictedChanges = args.p_changes;
    return {
      data: args.p_changes.map(({ table, rows }) => ({
        table,
        rows: rows.map((row) => ({
          id: row.id,
          user_id: row.user_id,
          updated_at: versionStamp,
        })),
      })),
      error: null,
    };
  },
};
const restrictedStore = new RelationalAccountStore(restrictedLoadClient, userId);
const restrictedState = await restrictedStore.load({ includeCycle: false });
assert.deepEqual(restrictedState.cycle, []);
assert.deepEqual(restrictedState.cycleLog, {});
assert.equal(restrictedState.settings.prefs.trash.some((entry) => (
  entry.records.some((record) => ['cycle', 'cycleLog'].includes(record.collection))
)), false);
assert.equal(restrictedQueries.some(({ table }) => ['cycle_periods', 'cycle_days'].includes(table)), false);
assert.ok(restrictedQueries.some(({ table, filter }) => (
  table === 'trash_records' && filter?.[0] === 'collection'
    && filter?.[1] === 'in' && filter?.[2] === '("cycle","cycleLog")'
)));
const updatedRestrictedState = structuredClone(restrictedState);
updatedRestrictedState.settings.profile.preferredName = 'Nome atualizado';
await restrictedStore.save(updatedRestrictedState, restrictedState);
for (const table of ['cycle_periods', 'cycle_days', 'trash_records']) {
  const change = restrictedChanges.find((item) => item.table === table);
  assert.equal(change.replace_missing, false, `${table} must not be replaced without Cycle consent`);
  assert.deepEqual(change.rows, [], `${table} must remain untouched without Cycle consent`);
}

const saveErrorClient = {
  async rpc() {
    return {
      error: {
        code: '23514',
        message: 'A alteração não atende a uma regra do banco.',
        details: 'valor privado',
        hint: 'dica interna',
      },
    };
  },
};
const originalConsoleError = console.error;
console.error = () => {};
try {
  await assert.rejects(
    () => new RelationalAccountStore(saveErrorClient, userId).save(state),
    (error) => {
      assert.match(error.message, /Código 23514/);
      assert.match(error.message, /A alteração não atende a uma regra do banco/);
      assert.doesNotMatch(error.message, /valor privado|dica interna/);
      return true;
    },
  );
} finally {
  console.error = originalConsoleError;
}

const versionConflictClient = {
  async rpc() {
    return {
      error: {
        code: 'version_conflict',
        message: 'A linha foi atualizada em outro dispositivo. Recarregue os dados da conta e tente novamente.',
        details: 'conflict',
      },
    };
  },
};
console.error = () => {};
try {
  await assert.rejects(
    () => new RelationalAccountStore(versionConflictClient, userId).save(state),
    (error) => {
      assert.equal(error.code, 'version_conflict');
      assert.match(error.message, /Recarregue os dados da conta/i);
      return true;
    },
  );
} finally {
  console.error = originalConsoleError;
}

const unconfirmedSaveClient = {
  async rpc() {
    return { data: null, error: null };
  },
};
await assert.rejects(
  () => new RelationalAccountStore(unconfirmedSaveClient, userId).save(state),
  (error) => {
    assert.match(error.message, /20261030100000_relational_version_conflict\.sql/);
    assert.match(error.message, /apply_relational_changes\(jsonb\) retorna jsonb/);
    assert.match(error.message, /A gravação pode ter sido concluída/);
    return true;
  },
);

const accountRows = {
  user_settings: [{
    id: userId,
    user_id: userId,
    preferences: { onboardingComplete: true, introSeen: true },
    enabled_areas: { finances: true },
  }],
  task_lists: [{
    id: '36a24b2c-0d9c-48c6-ae92-f1ad4b2e01d5',
    user_id: userId,
    name: 'Compras',
    color: '#72a578',
    sort_order: 1,
    is_test_data: false,
    deleted_at: null,
    updated_at: versionStamp,
  }],
  tasks: [{
    id: '68a24b2c-0d9c-48c6-ae92-f1ad4b2e01d5',
    title: 'Tarefa válida',
    is_completed: false,
    tag: null,
    list_id: null,
    group_key: null,
    group_title: null,
    due_date: null,
    priority: 'normal',
    task_created_at: '2026-10-30T12:00:00.000Z',
    completed_at: null,
    planned_time: null,
    repeat_rule: 'none',
    remind_minutes: null,
    notes: null,
    sort_order: 0,
    focus_seconds: 0,
    icon_key: 'book',
    is_test_data: false,
    deleted_at: null,
    updated_at: versionStamp,
  }, {
    id: '68a24b2c-0d9c-48c6-ae92-f1ad4b2e01d6',
    title: 'Tarefa antiga',
    is_completed: false,
    tag: null,
    list_id: null,
    group_key: null,
    group_title: null,
    due_date: null,
    priority: 'normal',
    task_created_at: '2026-10-30T12:00:00.000Z',
    completed_at: null,
    planned_time: null,
    repeat_rule: 'none',
    remind_minutes: null,
    notes: null,
    sort_order: 0,
    focus_seconds: 0,
    icon_key: null,
    is_test_data: false,
    deleted_at: null,
    updated_at: versionStamp,
  }, {
    id: '68a24b2c-0d9c-48c6-ae92-f1ad4b2e01d7',
    title: 'Comprar frutas',
    is_completed: false,
    tag: null,
    list_id: '36a24b2c-0d9c-48c6-ae92-f1ad4b2e01d5',
    group_key: null,
    group_title: null,
    due_date: null,
    priority: 'normal',
    task_created_at: '2026-10-30T12:00:00.000Z',
    completed_at: null,
    planned_time: null,
    repeat_rule: 'none',
    remind_minutes: null,
    notes: null,
    sort_order: 1,
    focus_seconds: 0,
    icon_key: null,
    is_test_data: false,
    deleted_at: null,
    updated_at: versionStamp,
  }],
};
const loadingClient = {
  from(table) {
    return {
      select() { return this; },
      async range() { return { data: accountRows[table] || [], error: null }; },
    };
  },
};
const loaded = await new RelationalAccountStore(loadingClient, userId).load();
assert.ok(Array.isArray(loaded.tasks));
assert.equal(loaded.tasks.length, 3);
assert.equal(loaded.tasks[0].title, 'Tarefa válida');
assert.equal(loaded.tasks[0].dueDate, null);
assert.equal(loaded.tasks[0].priority, 'normal');
assert.equal(loaded.tasks[0].focusSeconds, 0);
assert.equal(loaded.tasks[0].icon, 'book');
assert.equal(Object.values(loaded.tasks[0]).includes(undefined), false);
assert.equal(loaded.tasks[1].icon, undefined, 'tarefas antigas sem ícone continuam sem o campo');
assert.equal(loaded.tasks[2].list, 'Compras', 'itens vinculados à lista precisam sobreviver à leitura relacional');
for (const field of ['tag', 'list', 'groupId', 'groupTitle', 'doneAt', 'time', 'repeat', 'remind', 'notes', 'tags', 'subtasks', 'sample']) {
  assert.equal(Object.hasOwn(loaded.tasks[0], field), false, `${field} should be omitted when empty`);
}
assert.ok(Array.isArray(loaded.habits));
assert.deepEqual(loaded.finance.budgets, {});
assert.equal(loaded.settings.onboardingComplete, true);
assert.equal(loaded.settings.introSeen, true);
assert.deepEqual(loaded.settings.areas, { finances: true });

const snapshotTableNames = [
  'profiles', 'user_settings', 'task_lists', 'tags', 'tasks', 'subtasks',
  'task_tag_assignments', 'weekly_reflections', 'daily_checkins',
  'habits', 'habit_logs', 'water_logs', 'gym_templates',
  'gym_template_exercises', 'gym_logs', 'finance_accounts', 'finance_recurrences',
  'finance_transactions', 'finance_budgets', 'finance_goals', 'cycle_periods',
  'cycle_days', 'weight_logs', 'trash_records',
];
for (const table of snapshotTableNames) {
  assert.ok(accountSnapshotMigration.includes(`'${table}'`), `o snapshot deve incluir ${table}`);
}
const snapshotData = Object.fromEntries(snapshotTableNames.map((table) => [table, accountRows[table] || []]));
const snapshotCalls = [];
const snapshotStore = new RelationalAccountStore({
  async rpc(name, args) {
    snapshotCalls.push({ name, args });
    return { data: snapshotData, error: null };
  },
  from() {
    throw new Error('A leitura agrupada não deve consultar tabelas individualmente.');
  },
}, userId);
const snapshotState = await snapshotStore.load({ includeCycle: false });
assert.deepEqual(snapshotCalls, [{ name: 'load_relational_account', args: { p_include_cycle: false } }]);
assert.equal(snapshotState.tasks.length, 3);
assert.equal(snapshotState.tasks[0].title, 'Tarefa válida');
assert.equal(snapshotState.tasks[2].list, 'Compras');
assert.equal(snapshotStore.rowVersions.get('tasks').get(snapshotState.tasks[0].id), versionStamp);
assert.deepEqual(snapshotState.cycle, []);
assert.deepEqual(snapshotState.cycleLog, {});

const recoveryCalls = [];
let recoveryAttempts = 0;
const recoveryClient = {
  from(table) {
    return {
      select() { return this; },
      async range() { return { data: accountRows[table] || [], error: null }; },
    };
  },
  async rpc(name, args) {
    if (name === 'load_relational_account') {
      return { data: null, error: { code: 'PGRST202', message: 'function not found' } };
    }
    recoveryCalls.push({ name, args });
    recoveryAttempts += 1;
    if (recoveryAttempts === 1) {
      return { data: null, error: { code: '08006', message: 'connection dropped' } };
    }
    return {
      data: args.p_changes.map(({ table, rows }) => ({
        table,
        rows: rows.map((row) => ({
          id: row.id,
          user_id: row.user_id,
          updated_at: '2026-10-30T12:01:00.000Z',
        })),
      })),
      error: null,
    };
  },
};
const recoveryStore = new RelationalAccountStore(recoveryClient, userId);
const recoveryBaseline = await recoveryStore.load();
const recoveryDraft = structuredClone(recoveryBaseline);
recoveryDraft.tasks[0].title = 'Rascunho recuperável';
const taskVersion = recoveryStore.rowVersions.get('tasks').get(recoveryDraft.tasks[0].id);
console.error = () => {};
try {
  await assert.rejects(
    () => recoveryStore.save(recoveryDraft, recoveryBaseline),
    /Não foi possível salvar as alterações na conta/,
  );
} finally {
  console.error = originalConsoleError;
}
assert.equal(recoveryDraft.tasks[0].title, 'Rascunho recuperável', 'a falha não deve mutar o estado de origem');
assert.equal(recoveryStore.rowVersions.get('tasks').get(recoveryDraft.tasks[0].id), taskVersion);
await recoveryStore.save(recoveryDraft, recoveryBaseline);
const failedAttempt = recoveryCalls[0].args.p_changes.find(({ table }) => table === 'tasks');
const retryAttempt = recoveryCalls[1].args.p_changes.find(({ table }) => table === 'tasks');
assert.equal(failedAttempt.rows[0].expected_updated_at, taskVersion);
assert.equal(retryAttempt.rows[0].expected_updated_at, taskVersion, 'a nova tentativa deve usar a versão confirmada anterior');
assert.equal(recoveryStore.rowVersions.get('tasks').get(recoveryDraft.tasks[0].id), '2026-10-30T12:01:00.000Z');

const failedClient = {
  from() {
    return {
      select() { return this; },
      async range() { return { data: null, error: new Error('unavailable') }; },
    };
  },
};
console.error = () => {};
try {
  await assert.rejects(
    () => new RelationalAccountStore(failedClient, userId).load(),
    /Não foi possível carregar todos os dados da conta/,
  );
} finally {
  console.error = originalConsoleError;
}

// O banco precisa aceitar todo valor de `tracking` que o app grava (o hábito de peso usa 'weight')
{
  const dir = new URL('../supabase/migrations/', import.meta.url);
  const files = (await readdir(dir)).filter((name) => name.endsWith('.sql')).sort();
  let rule = '';
  for (const name of files) {
    const text = await readFile(new URL(name, dir), 'utf8');
    if (/habits_tracking_check|tracking text check/.test(text)) rule = text.match(/tracking[^;]*?\)\s*(?:,|;|$)/m)?.[0] || text;
  }
  for (const value of ['water', 'weight']) {
    assert.ok(rule.includes(`'${value}'`), `a regra de habits.tracking no banco deve aceitar '${value}'`);
  }
}

// Alternar um dia de hábito entre concluído e pulado reutiliza o mesmo UUID (sem colidir com unique(habit_id, log_date)).
const legacyHabitUuid = '68a24b2c-0d9c-48c6-ae92-f1ad4b2e0201';
const legacyLogUuid = '68a24b2c-0d9c-48c6-ae92-f1ad4b2e0202';
const habitToggleWrites = [];
const habitToggleClient = {
  from(table) {
    const tables = {
      habits: [{
        id: legacyHabitUuid,
        user_id: userId,
        legacy_id: 'habit-toggle',
        name: 'Caminhar',
        scheduled_days: [0, 1, 2, 3, 4, 5, 6],
        status: 'active',
        paused_from: null,
        paused_days: [],
        tracking: null,
        icon: null,
        color: null,
        weekly_goal: null,
        is_test_data: false,
        deleted_at: null,
        updated_at: versionStamp,
      }],
      habit_logs: [{
        id: legacyLogUuid,
        user_id: userId,
        legacy_id: 'habit-toggle|completed|2026-11-20',
        habit_id: legacyHabitUuid,
        log_date: '2026-11-20',
        status: 'completed',
        note: null,
        is_test_data: false,
        deleted_at: null,
        updated_at: versionStamp,
      }],
    };
    return {
      select() { return this; },
      async range() { return { data: tables[table] || [], error: null }; },
    };
  },
  async rpc(name, args) {
    if (name === 'load_relational_account') {
      return { data: null, error: { code: 'PGRST202', message: 'function not found' } };
    }
    habitToggleWrites.push(args.p_changes);
    return {
      data: args.p_changes.map(({ table, rows }) => ({
        table,
        rows: rows.map((row) => ({
          id: table === 'profiles' || table === 'user_settings' ? `stored-${table}` : row.id,
          user_id: row.user_id,
          updated_at: '2026-11-20T12:01:00.000Z',
        })),
      })),
      error: null,
    };
  },
};
const habitToggleStore = new RelationalAccountStore(habitToggleClient, userId);
const habitLoaded = await habitToggleStore.load();
assert.deepEqual(habitLoaded.habits[0].completions, ['2026-11-20']);
const habitSwitched = structuredClone(habitLoaded);
habitSwitched.habits[0].completions = [];
habitSwitched.habits[0].skipped = ['2026-11-20'];
await habitToggleStore.save(habitSwitched, habitLoaded);
const toggledLogs = habitToggleWrites[0].find(({ table }) => table === 'habit_logs').rows;
assert.equal(toggledLogs.length, 1);
assert.equal(toggledLogs[0].id, legacyLogUuid);
assert.equal(toggledLogs[0].status, 'skipped');
assert.equal(toggledLogs[0].deleted_at, null);
assert.equal(toggledLogs[0].expected_updated_at, versionStamp);

// Migration aditiva de segurança e limpeza relacional.
const hardeningMigration = await readFile(
  new URL('../supabase/migrations/20261125213000_security_and_cleanup_hardening.sql', import.meta.url),
  'utf8',
);
assert.match(hardeningMigration, /revoke all on function public\.submit_public_suggestion\(text, text\) from public, anon, authenticated/i);
assert.match(hardeningMigration, /grant execute on function public\.submit_public_suggestion\(text, text\) to service_role/i);
assert.match(hardeningMigration, /drop policy if exists "Owners can manage their own tasks" on public\.tasks/i);
assert.match(hardeningMigration, /'finance_transactions', 'finance_recurrences'/i);
assert.match(hardeningMigration, /array\['checking', 'savings', 'investment'\]::text\[\]/i);
assert.match(hardeningMigration, /if metadata \? 'age' then[\s\S]*metadata_age::integer < 16/i);

// AbortSignal em save() impede que uma resposta tardia contamine rowVersions após timeout.
let releaseSlowRpc;
const slowRpcClient = {
  rpc(_name, args) {
    return new Promise((resolve) => {
      releaseSlowRpc = () => resolve({
        data: args.p_changes.map(({ table, rows }) => ({
          table,
          rows: rows.map((row) => ({
            id: table === 'profiles' || table === 'user_settings' ? `stored-${table}` : row.id,
            user_id: row.user_id,
            updated_at: '2026-11-25T23:59:59.000Z',
          })),
        })),
        error: null,
      });
    });
  },
};
const abortStore = new RelationalAccountStore(slowRpcClient, userId);
const abortController = new AbortController();
const pendingSave = abortStore.save(state, null, { signal: abortController.signal });
abortController.abort();
releaseSlowRpc();
await assert.rejects(pendingSave, /A nuvem não respondeu a tempo/);
assert.equal(abortStore.rowVersions.get('tasks').size, 0, 'save abortado não deve mutar rowVersions');

console.log('relational-store-check: all checks passed');
