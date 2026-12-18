import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';

import { paths } from '@/app/paths';
import { LoadingMessage } from '@/components/ui/LoadingMessage';
import { PageHeader } from '@/components/ui/PageHeader';
import { ChildTaskForm } from '@/features/tasks/ChildTaskForm';
import { useDefaultPoints } from '@/features/tasks/defaultPoints';
import { canChange, type NewTask, type Task } from '@/features/tasks/task';
import { TaskForm } from '@/features/tasks/TaskForm';
import { type DraftImage, isImagesNotSavedState } from '@/features/tasks/taskImages';
import { useHouseholdMembers } from '@/features/tasks/useHelpers';
import { useDeleteTask, useMembership, useTasks, useUpdateTask } from '@/features/tasks/useTasks';
import { useLoggedInUser } from '@/lib/auth';
import { type Messages, useMessages } from '@/lib/i18n/i18n';

export function EditTaskPage() {
  const user = useLoggedInUser();
  const { taskId } = useParams();
  const tasks = useTasks(user.id);
  const membership = useMembership(user.id);
  const isChild = membership.data?.isChild ?? false;
  const found = tasks.data?.find((candidate) => candidate.id === taskId);
  // A child reaching an adult's task by its address sees it as unavailable, like the database.
  const task = found && canChange(found, user.id, isChild) ? found : undefined;
  const t = useMessages();

  return (
    <>
      <PageHeader title={t.taskForm.edit.title} />
      <ImagesNotSavedNotice />
      {task && !membership.isPending ? (
        <EditTask task={task} userId={user.id} isChild={isChild} />
      ) : tasks.isPending || membership.isPending ? (
        <LoadingMessage />
      ) : (
        <p className="border-line-strong bg-surface text-ink-muted rounded-2xl border border-dashed p-6 text-sm">
          {t.taskForm.edit.notOnBoard}{' '}
          <Link to={paths.tasks} className="text-brand-900 font-semibold underline">
            {t.taskForm.edit.backToTasks}
          </Link>
        </p>
      )}
    </>
  );
}

/**
 * Where to go after saving or deleting: back to a child's page (`paths.member`) when it opened the form with
 * `{ returnToChild }` in its state, else to the list the task is on. Only an id, so it can't lead elsewhere.
 */
function useReturnTo(): string | null {
  const state: unknown = useLocation().state;
  if (typeof state !== 'object' || state === null || !('returnToChild' in state)) return null;
  const { returnToChild } = state;
  return typeof returnToChild === 'string' ? paths.member(returnToChild) : null;
}

/**
 * Whether an adult is editing a task for children, which has the same form as adding one for a child; other tasks,
 * and a child's edits, have the full form.
 */
function isChildrensTask(task: Task, isChild: boolean): boolean {
  return !isChild && task.forChildren && !task.isPrivate;
}

/** After a new task was added without its pictures (`imagesNotSavedState`), asks to add them again. */
function ImagesNotSavedNotice() {
  const t = useMessages().taskForm.edit;
  if (!isImagesNotSavedState(useLocation().state)) return null;
  return (
    <p role="status" className="bg-notice-50 text-notice-900 rounded-xl p-3 text-sm">
      {t.imagesNotSaved}
    </p>
  );
}

function EditTask({ task, userId, isChild }: { task: Task; userId: string; isChild: boolean }) {
  const updateTask = useUpdateTask(userId);
  const membership = useMembership(userId).data;
  const householdId = membership?.householdId ?? '';
  // The pictures the form opened with: live updates may change the task's meanwhile.
  const [imagesBefore] = useState(task.images);
  const navigate = useNavigate();
  const returnTo = useReturnTo();
  // What a private task made shared starts with.
  const [defaultPoints] = useDefaultPoints(userId);
  const t = useMessages();

  async function save(changed: NewTask, images: DraftImage[]) {
    await updateTask.mutateAsync({
      taskId: task.id,
      task: changed,
      images,
      householdId,
      before: imagesBefore,
    });
    await navigate(returnTo ?? paths.taskList(changed), { replace: returnTo !== null });
  }

  return (
    <div className="flex flex-col gap-8">
      {isChildrensTask(task, isChild) ? (
        <ChildTaskForm
          initial={task}
          taskId={task.id}
          initialImages={imagesBefore}
          childId={task.assignedTo}
          currentUserId={userId}
          isSaving={updateTask.isPending}
          cancelTo={returnTo ?? paths.taskList(task)}
          onSave={save}
        />
      ) : (
        <TaskForm
          canRemind={false}
          initial={task}
          initialImages={imagesBefore}
          isChild={isChild}
          canShare={membership?.canAddTasks === true}
          currentUserId={userId}
          defaultPoints={defaultPoints}
          submitLabel={t.taskForm.edit.submit}
          isSaving={updateTask.isPending}
          onSave={save}
        />
      )}
      <DeleteTask task={task} userId={userId} />
    </div>
  );
}

/** Deleting asks for confirmation first, since it can't be undone. */
function DeleteTask({ task, userId }: { task: Task; userId: string }) {
  const deleteTask = useDeleteTask(userId);
  const navigate = useNavigate();
  const returnTo = useReturnTo();
  const [isConfirming, setIsConfirming] = useState(false);
  const members = useHouseholdMembers(userId);
  const { common, taskForm } = useMessages();
  const t = taskForm.edit;
  const childName =
    members.data?.find((member) => member.id === task.assignedTo)?.name ?? common.someone;

  if (!isConfirming) {
    return (
      <button
        type="button"
        onClick={() => {
          setIsConfirming(true);
        }}
        className="border-danger-300 text-danger-700 hover:bg-danger-50 w-fit rounded-xl border px-4 py-2.5 font-semibold"
      >
        {t.delete}
      </button>
    );
  }
  return (
    <section
      aria-label={t.delete}
      className="border-danger-200 bg-danger-50 flex flex-col gap-3 rounded-2xl border p-4"
    >
      <p className="text-danger-900 text-sm">{deleteQuestion(task, { userId, childName }, t)}</p>
      {deleteTask.isError && (
        <p role="alert" className="text-danger-700 text-sm">
          {t.deleteFailed}
        </p>
      )}
      <div className="flex gap-3">
        <button
          type="button"
          disabled={deleteTask.isPending}
          onClick={() => {
            // Not mutate()'s onSuccess: the refetch after deleting removes the task, which unmounts
            // this form before that callback would run. A failure shows through isError.
            deleteTask.mutateAsync(task).then(
              () => navigate(returnTo ?? paths.taskList(task), { replace: returnTo !== null }),
              () => undefined,
            );
          }}
          className="bg-danger-700 hover:bg-danger-900 rounded-xl px-4 py-2.5 font-bold text-white disabled:opacity-60"
        >
          {common.yesDelete}
        </button>
        <button
          type="button"
          onClick={() => {
            setIsConfirming(false);
          }}
          className="border-line-strong bg-surface text-ink hover:bg-page rounded-xl border px-4 py-2.5 font-semibold"
        >
          {common.keepIt}
        </button>
      </div>
    </section>
  );
}

/**
 * Whom deleting the task affects: only the user for their private task or a child's own, only the child for a
 * task given to them, and everyone for a shared one.
 */
function deleteQuestion(
  task: Task,
  { userId, childName }: { userId: string; childName: string },
  t: Messages['taskForm']['edit'],
): string {
  if (task.isPrivate || task.assignedTo === userId) return t.confirmDeleteOwn(task.title);
  if (task.assignedTo !== null) return t.confirmDeleteChild(task.title, childName);
  return t.confirmDelete(task.title);
}
