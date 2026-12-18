import type * as remindersApi from '@/features/tasks/remindersApi';
import { fakeAuthBackend } from '@/test/fakeAuthApi';
import { pickupReminders } from '@/test/fakePickupReminders';
import { fakeHouseholdBackend } from '@/test/fakeHouseholdApi';
import {
  fakeTasksBackend,
  openTaskOf,
  reminderRequestsFailing,
  reminders,
} from '@/test/fakeTasksBackend';
import { asCurrentUser } from '@/test/fakeTasksApi';

/**
 * In-memory stand-in for `@/features/tasks/remindersApi`, installed for every unit test in
 * `setup.ts`. Reminders live in `fakeTasksBackend` with the tasks they belong to.
 */

export const fetchReminders: typeof remindersApi.fetchReminders = () => {
  const user = fakeAuthBackend.currentUser();
  if (reminderRequestsFailing() || !user) return Promise.reject(new Error('Network error'));
  return Promise.resolve(
    [...(reminders.get(user.id) ?? new Map<string, string>())].map(([taskId, remindAt]) => ({
      taskId,
      remindAt,
    })),
  );
};

export const setTaskReminder: typeof remindersApi.setTaskReminder = (taskId, remindAt) =>
  asCurrentUser((userId) => {
    fakeTasksBackend.setReminderAs(userId, taskId, remindAt);
  });

export const setSharedTaskReminder: typeof remindersApi.setSharedTaskReminder = (
  taskId,
  remindAt,
  recipients,
) =>
  asCurrentUser((userId) => {
    // Like `set_shared_task_reminder()`: an adult's open shared task for adults.
    const task = openTaskOf(userId, taskId);
    if (fakeHouseholdBackend.isChild(userId) || task.isPrivate || task.forChildren) {
      throw new Error(`${taskId} is not a shared task for adults`);
    }
    const adults = fakeHouseholdBackend
      .memberIdsOf(task.householdId)
      .filter((memberId) => !fakeHouseholdBackend.isChild(memberId));
    // Nobody has picked the task up yet: the reminder waits for whoever does (`givePickupReminderTo`).
    if (recipients === 'picker' && task.pickedUpBy === null) {
      pickupReminders.set(taskId, remindAt);
      return;
    }
    const chosen =
      recipients === 'adults' ? adults : [recipients === 'me' ? userId : (task.pickedUpBy ?? '')];
    for (const memberId of chosen) {
      reminders.set(memberId, new Map(reminders.get(memberId)).set(taskId, remindAt));
    }
  });

export const clearTaskReminder: typeof remindersApi.clearTaskReminder = (taskId) =>
  asCurrentUser((userId) => {
    fakeTasksBackend.clearReminderAs(userId, taskId);
  });
