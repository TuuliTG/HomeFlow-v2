import { useNavigate, useSearchParams } from 'react-router';

import { paths } from '@/app/paths';
import { LoadingMessage } from '@/components/ui/LoadingMessage';
import { PageHeader } from '@/components/ui/PageHeader';
import { useDefaultPoints } from '@/features/tasks/defaultPoints';
import { parseToDoView, startFromLink } from '@/features/tasks/schedule';
import { canDoTask, type NewTask } from '@/features/tasks/task';
import {
  type DraftImage,
  ImagesNotSavedError,
  imagesNotSavedState,
} from '@/features/tasks/taskImages';
import { notMarkedDoneState } from '@/features/tasks/notMarkedDone';
import { TaskForm } from '@/features/tasks/TaskForm';
import { type SaveOptions } from '@/features/tasks/taskFormValues';
import { taskFromLink } from '@/features/tasks/taskLink';
import { usePlanNewTask } from '@/features/tasks/useSchedules';
import {
  useAddTask,
  useCompleteTask,
  useFavouriteTasks,
  useMembership,
  useSetFavouriteTask,
  useTaskSuggestions,
} from '@/features/tasks/useTasks';
import type { ReminderToSave } from '@/features/tasks/reminder';
import { useSetReminder, useSetSharedReminder } from '@/features/tasks/useReminders';
import { useLoggedInUser } from '@/lib/auth';
import { useMessages } from '@/lib/i18n/i18n';
import { reportError } from '@/lib/monitoring';

export function CreateTaskPage() {
  const user = useLoggedInUser();
  const membership = useMembership(user.id);
  const t = useMessages();

  return (
    <>
      <PageHeader title={t.tasks.newTask} />
      {membership.isPending ? (
        <LoadingMessage />
      ) : membership.data?.canAddTasks === false ? (
        <p className="border-line-strong bg-surface text-ink-muted rounded-2xl border border-dashed p-6 text-sm">
          {t.taskForm.create.askAnAdult}
        </p>
      ) : (
        <NewTaskForm
          userId={user.id}
          isChild={membership.data?.isChild ?? false}
          householdId={membership.data?.householdId ?? null}
        />
      )}
    </>
  );
}

interface NewTaskFormProps {
  userId: string;
  isChild: boolean;
  householdId: string | null;
}

function NewTaskForm({ userId, isChild, householdId }: NewTaskFormProps) {
  const saveTask = useSaveNewTask(userId, isChild, householdId);
  const suggestions = useTaskSuggestions(userId);
  const favourites = useFavouriteTasks(userId);
  const setFavourite = useSetFavouriteTask(userId);
  const [defaultPoints] = useDefaultPoints(userId);
  const t = useMessages();
  const [searchParams] = useSearchParams();
  const fromLink = taskFromLink(searchParams);
  /** When the task goes in the user's timetable, if they are adding it from there (`paths.newTaskAt`). */
  const startsAt = startFromLink(searchParams);

  return (
    <>
      {startsAt !== null && (
        <p className="bg-brand-50 text-brand-900 mb-4 rounded-xl px-4 py-3 text-sm">
          {t.schedule.addingAt(
            t.common.shortDate(new Date(startsAt)),
            t.common.time(new Date(startsAt)),
          )}
        </p>
      )}
      <TaskForm
        prefill={fromLink && { ...fromLink, points: defaultPoints }}
        defaultPoints={defaultPoints}
        suggestions={suggestions.data ?? []}
        favourites={{
          keys: suggestions.isSuccess ? favourites.data : undefined,
          isSaving: setFavourite.isPending,
          onChange: (title, isFavourite) => {
            setFavourite.mutate({ title, isFavourite });
          },
        }}
        isChild={isChild}
        currentUserId={userId}
        submitLabel={t.taskForm.create.submit}
        isSaving={saveTask.isSaving}
        canRemind
        canBeDoneAlready={saveTask.canBeDoneAlready}
        onSave={saveTask.save}
      />
    </>
  );
}

/**
 * Adds a new task, then marks it done if the user said it is already, or plans it in their timetable if
 * they are adding it from there (`paths.newTaskAt`), and opens where it shows.
 */
function useSaveNewTask(userId: string, isChild: boolean, householdId: string | null) {
  const addTask = useAddTask(userId);
  const planNewTask = usePlanNewTask(userId);
  const completeTask = useCompleteTask(userId);
  const setReminder = useSetReminder(userId);
  const setSharedReminder = useSetSharedReminder(userId);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const startsAt = startFromLink(searchParams);

  async function markDone(taskId: string, task: NewTask) {
    const { title, points, isPrivate } = task;
    try {
      await completeTask.mutateAsync({ id: taskId, title, points, isPrivate });
    } catch (error) {
      // The task was added, so saving it again would add it twice: the user marks it done from its card.
      void reportError(error);
      await navigate(paths.taskList(task), { state: notMarkedDoneState });
      return;
    }
    await navigate(paths.me);
  }

  async function plan(taskId: string, task: NewTask, at: string) {
    try {
      await planNewTask.mutateAsync({ taskId, isPrivate: task.isPrivate, startsAt: at });
    } catch (error) {
      // The task was added, so the form isn't the place to say so: the user finds it among their
      // tasks (shared ones on the board) and can schedule it again.
      void reportError(error);
    }
    await navigate(paths.meAs(parseToDoView(searchParams.get('view'))));
  }

  async function remind(taskId: string, task: NewTask, { remindAt, recipients }: ReminderToSave) {
    try {
      if (task.isPrivate) await setReminder.mutateAsync({ taskId, remindAt });
      else await setSharedReminder.mutateAsync({ taskId, remindAt, recipients });
    } catch (error) {
      // The task was added, so the form isn't the place to say so: its card offers "Remind me" again.
      void reportError(error);
    }
  }

  async function save(task: NewTask, images: DraftImage[], { isDone, reminder }: SaveOptions) {
    let taskId: string;
    try {
      taskId = await addTask.mutateAsync({
        task,
        images,
        householdId: householdId ?? '',
      });
    } catch (error) {
      if (!(error instanceof ImagesNotSavedError)) throw error;
      // The task was added: adding its pictures again on the edit page doesn't add it twice.
      await navigate(paths.editTask(error.taskId), { state: imagesNotSavedState });
      return;
    }
    if (reminder && !isDone) await remind(taskId, task, reminder);
    if (isDone) await markDone(taskId, task);
    // Only children plan tasks for children.
    else if (startsAt === null || !canDoTask(task, isChild)) await navigate(paths.taskList(task));
    else await plan(taskId, task, startsAt);
  }

  return {
    isSaving:
      addTask.isPending ||
      planNewTask.isPending ||
      completeTask.isPending ||
      setReminder.isPending ||
      setSharedReminder.isPending,
    // A task done already isn't planned in the timetable.
    canBeDoneAlready: startsAt === null,
    save,
  };
}
