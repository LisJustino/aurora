begin;

alter table public.reminders drop constraint if exists reminders_kind_check;
alter table public.reminders
  add constraint reminders_kind_check check (kind in ('summary', 'bills', 'tasks', 'habits', 'cycle', 'test'));

commit;
