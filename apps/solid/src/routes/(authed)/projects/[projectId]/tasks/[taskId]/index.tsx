import {
  createAsync,
  revalidate,
  useLocation,
  type RouteDefinition,
  type RouteSectionProps
} from "@solidjs/router";
import { ErrorBoundary, Show, Suspense } from "solid-js";
import NotFound from "~/components/NotFound";
import RouteError from "~/components/RouteError";
import CommentForm from "~/components/CommentForm";
import { CommentList, TaskDetail } from "~/components/TaskDetail";
import TaskStatusControl from "~/components/TaskStatusControl";
import { getUser } from "~/lib/auth";
import { getComments, getTask } from "~/lib/projects";

export const route = {
  matchFilters: { taskId: /^[1-9]\d*$/ },
  // 本文とコメントを同時に取り始める
  preload: ({ params }) => {
    void getTask(Number(params.taskId));
    void getComments(Number(params.taskId));
  }
} satisfies RouteDefinition<"/projects/:projectId/tasks/:taskId">;

export default function TaskPage(props: RouteSectionProps) {
  const projectId = () => Number(props.params.projectId);
  const taskId = () => Number(props.params.taskId);

  return (
    <ErrorBoundary
      fallback={(error, reset) => (
        <RouteError
          error={error}
          what="タスク"
          retry={() => {
            void revalidate([getTask.keyFor(taskId()), getComments.keyFor(taskId())]);
            reset();
          }}
        />
      )}
    >
      <Suspense fallback={<p>タスクを読み込み中…</p>}>
        <Task projectId={projectId()} taskId={taskId()} />
      </Suspense>
    </ErrorBoundary>
  );
}

function Task(props: { projectId: number; taskId: number }) {
  // 本文は deferStream（404 のステータスを返せるように）。コメントは待たずに HTML を流し、届いたら差し込む
  const task = createAsync(() => getTask(props.taskId), { deferStream: true });

  // 別のプロジェクトのタスク（/projects/2/tasks/1 など）も 404。API のタスクの詳細はプロジェクトを見ない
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
          <>
            <TaskDetail
              task={task()}
              statusControl={<TaskStatusControl taskId={task().id} status={task().status} />}
            />
            <section class="mt-6">
              <ErrorBoundary
                fallback={(error, reset) => (
                  <RouteError
                    error={error}
                    what="コメント"
                    retry={() => {
                      void revalidate(getComments.keyFor(props.taskId));
                      reset();
                    }}
                  />
                )}
              >
                <Suspense fallback={<p>コメントを読み込み中…</p>}>
                  <Comments taskId={props.taskId} />
                </Suspense>
              </ErrorBoundary>
            </section>
          </>
        )}
      </Show>
    </>
  );
}

function Comments(props: { taskId: number }) {
  const comments = createAsync(() => getComments(props.taskId));
  // 送信中のコメントに出す名前。(authed).tsx と同じ引数（同じキー）なので、API は呼ばずにそちらの結果を使う
  const location = useLocation();
  const user = createAsync(() => getUser(location.pathname + location.search));
  return (
    <Show when={comments()}>
      {comments => (
        <CommentList
          comments={comments()}
          form={<CommentForm taskId={props.taskId} userName={user()?.name ?? ""} />}
        />
      )}
    </Show>
  );
}
