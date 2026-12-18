import { reminders } from '@/test/fakeTasksBackend';

/** Reminders waiting for whoever picks the task up (`tasks.pickup_remind_at`), by task id (ISO timestamps). */
export const pickupReminders = new Map<string, string>();

/** Like `pick_up_task()`: the reminder waiting for the picker becomes theirs, if its time is still ahead. */
export function givePickupReminderTo(userId: string, taskId: string) {
  const remindAt = pickupReminders.get(taskId);
  pickupReminders.delete(taskId);
  if (remindAt === undefined || new Date(remindAt).getTime() <= Date.now()) return;
  reminders.set(userId, new Map(reminders.get(userId)).set(taskId, remindAt));
}
