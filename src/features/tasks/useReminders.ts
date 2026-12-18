import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  clearTaskReminder,
  fetchReminders,
  setSharedTaskReminder,
  setTaskReminder,
} from '@/features/tasks/remindersApi';
import type { ReminderRecipients } from '@/features/tasks/reminder';
import { tasksKey } from '@/features/tasks/useTasks';

/**
 * The user's upcoming reminders. Under `tasksKey`, so putting a task back or marking it done refreshes
 * them. Reminders whose time has passed are being or have been sent, so they are left out.
 */
export function useReminders(userId: string) {
  return useQuery({
    queryKey: [...tasksKey(userId), 'reminders'],
    queryFn: fetchReminders,
    select: (reminders) =>
      reminders.filter((reminder) => new Date(reminder.remindAt).getTime() > Date.now()),
  });
}

export function useSetReminder(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, remindAt }: { taskId: string; remindAt: string }) =>
      setTaskReminder(taskId, remindAt),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tasksKey(userId) }),
  });
}

/** Reminds the chosen adults of an adults' shared task. */
export function useSetSharedReminder(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      taskId,
      remindAt,
      recipients,
    }: {
      taskId: string;
      remindAt: string;
      recipients: ReminderRecipients;
    }) => setSharedTaskReminder(taskId, remindAt, recipients),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tasksKey(userId) }),
  });
}

export function useClearReminder(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: clearTaskReminder,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tasksKey(userId) }),
  });
}
