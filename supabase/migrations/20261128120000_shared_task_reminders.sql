-- Reminders for an adults' shared task (ADR 0004): an adult adding a time-dependent task can ask for the reminder to
-- go to themselves, to whoever picks the task up, or to every adult in the household. Each adult gets their own
-- reminder row, so each can still remove theirs with clear_task_reminder().

-- The time a "whoever picks it up" reminder goes off, until someone picks the task up and it becomes their own
-- reminder. Clients can't write it (no column grants for insert or update); it is as readable as the rest of the task.
alter table public.tasks add column pickup_remind_at timestamptz;

-- Sets (or moves) the reminder of an open adults' shared task for `recipients`: 'me' (the caller), 'picker' (whoever
-- picks the task up, or who has) or 'adults' (every adult in the household). Raises no_data_found (P0002) if the
-- caller is a child or the task isn't an open shared task for adults in their household, and
-- invalid_parameter_value (22023) for a time in the past or more than a year ahead, or other recipients.
create function public.set_shared_task_reminder(task_id uuid, remind_at timestamptz, recipients text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  task public.tasks;
begin
  if remind_at is null or remind_at < now() - interval '1 minute' or remind_at > now() + interval '1 year'
    or recipients is null or recipients not in ('me', 'picker', 'adults') then
    raise exception 'A reminder must be within the next year' using errcode = '22023';
  end if;
  select * into task from public.tasks t
    where t.id = set_shared_task_reminder.task_id
      and t.household_id = (select private.current_household_id())
      and t.completed_at is null and not t.is_private and not t.for_children
    for update;
  if task.id is null or private.is_child(auth.uid()) then
    raise exception 'No open shared task for adults with this id' using errcode = 'P0002';
  end if;
  if recipients = 'picker' and task.picked_up_by is null then
    update public.tasks t set pickup_remind_at = set_shared_task_reminder.remind_at where t.id = task.id;
    return;
  end if;
  -- Choosing other recipients drops a reminder still waiting for whoever picks the task up.
  update public.tasks t set pickup_remind_at = null where t.id = task.id;
  insert into public.task_reminders (task_id, user_id, remind_at)
  select task.id, m.user_id, set_shared_task_reminder.remind_at
    from public.household_members m
    where m.household_id = task.household_id
      and not m.is_child
      and case set_shared_task_reminder.recipients
        when 'me' then m.user_id = auth.uid()
        when 'picker' then m.user_id = task.picked_up_by
        else true
      end
  on conflict on constraint task_reminders_pkey do update set remind_at = excluded.remind_at;
end;
$$;

revoke execute on function public.set_shared_task_reminder(uuid, timestamptz, text) from public, anon;
grant execute on function public.set_shared_task_reminder(uuid, timestamptz, text) to authenticated;

-- As before (20261011100000_children.sql), and whoever picks the task up gets its "whoever picks it up" reminder,
-- if its time is still ahead.
create or replace function public.pick_up_task(task_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  task public.tasks;
begin
  -- Locks the row, so two members picking up at once can't both get it.
  select * into task from public.tasks t
    where t.id = pick_up_task.task_id
      and private.can_see_task(t)
      and t.completed_at is null
    for update;
  if task.id is null then
    raise exception 'No open task with this id in your household' using errcode = 'P0002';
  end if;
  if task.picked_up_by = auth.uid() then
    return;
  end if;
  if task.picked_up_at is not null then
    raise exception 'Someone else has picked up this task' using errcode = '55006';
  end if;
  update public.tasks t set picked_up_by = auth.uid(), picked_up_at = now(), pickup_remind_at = null
    where t.id = task.id;
  if task.pickup_remind_at > now() then
    insert into public.task_reminders (task_id, user_id, remind_at)
    values (task.id, auth.uid(), task.pickup_remind_at)
    on conflict on constraint task_reminders_pkey do update set remind_at = excluded.remind_at;
  end if;
end;
$$;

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
