import {
  createAsync,
  revalidate,
  type RouteDefinition,
  type RouteSectionProps
} from "@solidjs/router";
import { ErrorBoundary, Show, Suspense } from "solid-js";
import NotFound from "~/components/NotFound";
import RouteError from "~/components/RouteError";
import TaskForm from "~/components/TaskForm";
import { getProject, getTask } from "~/lib/projects";

export const route = {
  matchFilters: { taskId: /^[1-9]\d*$/ },
  preload: ({ params }) => {
    void getTask(Number(params.taskId));
  }
} satisfies RouteDefinition<"/projects/:projectId/tasks/:taskId/edit">;

export default function EditTask(props: RouteSectionProps) {
  const projectId = () => Number(props.params.projectId);
  const taskId = () => Number(props.params.taskId);

  return (
    <ErrorBoundary
      fallback={(error, reset) => (
        <RouteError
          error={error}
          what="タスク"
          retry={() => {
            void revalidate(getTask.keyFor(taskId()));
            reset();
          }}
        />
      )}
    >
      <Suspense fallback={<p>タスクを読み込み中…</p>}>
        <Edit projectId={projectId()} taskId={taskId()} />
      </Suspense>
    </ErrorBoundary>
  );
}

function Edit(props: { projectId: number; taskId: number }) {
  const task = createAsync(() => getTask(props.taskId), { deferStream: true });
  const project = createAsync(() => getProject(props.projectId));
  // 別のプロジェクトのタスクは 404（詳細と同じ）
  const visibleTask = () => {
    const current = task();
    return current && current.projectId === props.projectId ? current : undefined;
  };
  const notFound = () => {
    const current = task();
    return current === null || (current !== undefined && current.projectId !== props.projectId);
  };

  return (
    <>
      <Show when={notFound()}>
        <NotFound what="タスク" />
      </Show>
      <Show when={visibleTask()}>
        {task => (
          <section>
            <h2 class="mb-3 text-xl font-bold">タスクを編集する</h2>
            <Show when={project()}>
              {project => (
                <TaskForm
                  projectId={props.projectId}
                  members={project().members}
                  task={task()}
                  cancelHref={`/projects/${props.projectId}/tasks/${props.taskId}`}
                />
              )}
            </Show>
          </section>
        )}
      </Show>
    </>
  );
}
