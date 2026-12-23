-- A tabela diary_entries existe no banco, mas as funções da conta ficaram na versão anterior a ela:
-- o Diário não era lido nem gravado. Também faltavam cinco colunas em cycle_days: três de
-- intimidade, a cor do sangramento e os coágulos.
-- Só acrescenta. Pode rodar mais de uma vez.
alter table public.cycle_days
  add column if not exists sex_toys_used boolean,
  add column if not exists libido_level text,
  add column if not exists orgasm_occurred boolean,
  add column if not exists flow_color text check (char_length(flow_color) <= 40),
  add column if not exists clots text check (char_length(clots) <= 40);

do $$
declare
  change record;
  definition text;
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conname = 'cycle_days_libido_level_check'
      and conrelid = 'public.cycle_days'::regclass
  ) then
    alter table public.cycle_days
      add constraint cycle_days_libido_level_check
      check (libido_level is null or libido_level in ('high', 'low'));
  end if;

  for change in
    select * from (values
      (
        'public.load_relational_account(boolean)'::regprocedure,
        '''habits'', coalesce(',
        '''diary_entries'', coalesce((select jsonb_agg(to_jsonb(t)) from public.diary_entries as t), ''[]''::jsonb),'
          || E'\n    ''habits'', coalesce('
      ),
      ('public.apply_relational_changes(jsonb)'::regprocedure, '''daily_checkins'',', '''daily_checkins'', ''diary_entries'','),
      ('public.clear_relational_data()'::regprocedure, '''daily_checkins'',', '''diary_entries'', ''daily_checkins'',')
    ) as edits (target, before, after)
  loop
    definition := pg_get_functiondef(change.target);
    continue when position('diary_entries' in definition) > 0;
    if position(change.before in definition) = 0 then
      raise exception 'A função % mudou e não aceita esta migration.', change.target;
    end if;
    execute replace(definition, change.before, change.after);
  end loop;
end;
$$;

notify pgrst, 'reload schema';
