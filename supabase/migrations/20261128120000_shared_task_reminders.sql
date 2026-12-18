-- Reminders for an adults' shared task (ADR 0004): an adult adding a time-dependent task can ask for every adult in
-- the household to be reminded of it, whoever picks it up. Each adult gets their own reminder row, so each can
-- still remove theirs with clear_task_reminder().

-- Sets (or moves) the reminder of every adult in the household for an open adults' shared task. Raises
-- no_data_found (P0002) if the caller is a child or the task isn't an open shared task for adults in their
-- household, and invalid_parameter_value (22023) for a time in the past or more than a year ahead.
create function public.set_task_reminder_for_adults(task_id uuid, remind_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if remind_at is null or remind_at < now() - interval '1 minute' or remind_at > now() + interval '1 year' then
    raise exception 'A reminder must be within the next year' using errcode = '22023';
  end if;
  if private.is_child(auth.uid()) or not exists (
    select 1 from public.tasks t
      where t.id = set_task_reminder_for_adults.task_id
        and t.household_id = (select private.current_household_id())
        and t.completed_at is null and not t.is_private and not t.for_children
  ) then
    raise exception 'No open shared task for adults with this id' using errcode = 'P0002';
  end if;
  insert into public.task_reminders (task_id, user_id, remind_at)
  select set_task_reminder_for_adults.task_id, m.user_id, set_task_reminder_for_adults.remind_at
    from public.household_members m
    where m.household_id = (select private.current_household_id()) and not m.is_child
  on conflict on constraint task_reminders_pkey do update set remind_at = excluded.remind_at;
end;
$$;

revoke execute on function public.set_task_reminder_for_adults(uuid, timestamptz) from public, anon;
grant execute on function public.set_task_reminder_for_adults(uuid, timestamptz) to authenticated;

-- As before (20261011100000_children.sql), and an open adults' shared task reminds every adult it was set for,
-- not only the one who picked it up.
create or replace function public.take_due_reminders()
returns table (user_id uuid, task_title text)
language sql
security definer
set search_path = ''
as $$
  with due as (
    delete from public.task_reminders r where r.remind_at <= now()
      returning r.task_id, r.user_id, r.remind_at
  )
  select due.user_id, t.title
    from due join public.tasks t on t.id = due.task_id
    where due.remind_at > now() - interval '1 hour'
      and (t.for_children or not private.is_child(due.user_id))
      and (
        private.is_task_to_do_by(t, due.user_id)
        or (t.completed_at is null and not t.is_private and not t.for_children)
      );
$$;
