import { useState } from 'react';

import { inputClassName } from '@/components/ui/formStyles';
import {
  MAX_REMINDER_AHEAD_MS,
  type PickedReminder,
  type ReminderRecipients,
  toDateTimeLocal,
} from '@/features/tasks/reminder';
import { useMessages } from '@/lib/i18n/i18n';

interface TaskReminderFieldProps {
  /** Who the reminder goes to, or null when the task can't be reminded of from the start (`shownFields`). */
  audience: 'owner' | 'adults' | null;
  value: PickedReminder;
  onChange: (value: PickedReminder) => void;
}

const RECIPIENTS: ReminderRecipients[] = ['adults', 'picker', 'me'];

/**
 * When to remind about a new task, if the user wants to: a push notification (ADR 0004). A private task's goes to
 * its owner; an adults' shared task's to every adult, whoever picks it up, or the user, once a time is picked.
 */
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
    <div className="flex flex-col gap-3">
      <label className="text-ink flex flex-col gap-1 text-sm font-medium">
        {t.remindMeAtOptional}
        <input
          type="datetime-local"
          name="remindAt"
          min={limits.min}
          max={limits.max}
          value={value.at}
          onChange={(event) => {
            onChange({ ...value, at: event.target.value });
          }}
          className={inputClassName}
        />
      </label>
      {audience === 'adults' && value.at !== '' && (
        <label className="text-ink flex flex-col gap-1 text-sm font-medium">
          {t.recipients.label}
          <select
            name="remindRecipients"
            value={value.recipients}
            onChange={(event) => {
              onChange({ ...value, recipients: event.target.value as ReminderRecipients });
            }}
            className={inputClassName}
          >
            {RECIPIENTS.map((recipients) => (
              <option key={recipients} value={recipients}>
                {t.recipients[recipients]}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
