import { useState } from 'react';

import { inputClassName } from '@/components/ui/formStyles';
import { MAX_REMINDER_AHEAD_MS, toDateTimeLocal } from '@/features/tasks/reminder';
import { useMessages } from '@/lib/i18n/i18n';

interface TaskReminderFieldProps {
  /** Who the reminder goes to, or null when the task can't be reminded of from the start (`shownFields`). */
  audience: 'owner' | 'adults' | null;
  /** The local "YYYY-MM-DDTHH:mm" picked, or '' for no reminder. */
  value: string;
  onChange: (value: string) => void;
}

/** When to remind the user of a new task of their own, if they want to be: a push notification (ADR 0004). */
export function TaskReminderField({ audience, value, onChange }: TaskReminderFieldProps) {
  const t = useMessages().taskForm.reminder;
  // Fixed while the form is open; the database has the final say.
  const [limits] = useState(() => {
    const now = new Date();
    return {
      min: toDateTimeLocal(now),
      max: toDateTimeLocal(new Date(now.getTime() + MAX_REMINDER_AHEAD_MS)),
    };
  });
  if (audience === null) return null;
  return (
    <label className="text-ink flex flex-col gap-1 text-sm font-medium">
      {audience === 'adults' ? t.remindAdultsAtOptional : t.remindMeAtOptional}
      <input
        type="datetime-local"
        name="remindAt"
        min={limits.min}
        max={limits.max}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className={inputClassName}
      />
    </label>
  );
}
