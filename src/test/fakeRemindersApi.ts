import type * as remindersApi from '@/features/tasks/remindersApi';
import { fakeAuthBackend } from '@/test/fakeAuthApi';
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

export const setAdultsTaskReminder: typeof remindersApi.setAdultsTaskReminder = (
  taskId,
  remindAt,
) =>
  asCurrentUser((userId) => {
    // Like `set_task_reminder_for_adults()`: an adult's open shared task for adults, for every adult.
    const task = openTaskOf(userId, taskId);
    if (fakeHouseholdBackend.isChild(userId) || task.isPrivate || task.forChildren) {
      throw new Error(`${taskId} is not a shared task for adults`);
    }
    for (const memberId of fakeHouseholdBackend.memberIdsOf(task.householdId)) {
      if (!fakeHouseholdBackend.isChild(memberId)) {
        reminders.set(memberId, new Map(reminders.get(memberId)).set(taskId, remindAt));
      }
    }
  });

export const clearTaskReminder: typeof remindersApi.clearTaskReminder = (taskId) =>
  asCurrentUser((userId) => {
    fakeTasksBackend.clearReminderAs(userId, taskId);
  });
