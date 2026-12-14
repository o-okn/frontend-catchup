import {
  createAsync,
  revalidate,
  type RouteDefinition,
  type RouteSectionProps
} from "@solidjs/router";
import { ErrorBoundary, Show, Suspense } from "solid-js";
import NotFound from "~/components/NotFound";
import RouteError from "~/components/RouteError";
import TaskList from "~/components/TaskList";
import { getTasks } from "~/lib/projects";

export const route = {
  preload: ({ params }) => {
    void getTasks(Number(params.projectId));
  }
} satisfies RouteDefinition<"/projects/:projectId">;

export default function ProjectTasks(props: RouteSectionProps) {
  const projectId = () => Number(props.params.projectId);

  return (
    // ここの境界はタスクの一覧だけを包む。失敗してもヘッダー（親のレイアウト）は残る
    <ErrorBoundary
      fallback={(error, reset) => (
        <RouteError
          error={error}
          what="タスク"
          retry={() => {
            void revalidate(getTasks.keyFor(projectId()));
            reset();
          }}
        />
      )}
    >
      <Suspense fallback={<p>タスクを読み込み中…</p>}>
        <Tasks projectId={projectId()} />
      </Suspense>
    </ErrorBoundary>
  );
}

function Tasks(props: { projectId: number }) {
  const page = createAsync(() => getTasks(props.projectId));
  return (
    <>
      <Show when={page() === null}>
        <NotFound what="プロジェクト" />
      </Show>
      <Show when={page()}>{page => <TaskList projectId={props.projectId} page={page()} />}</Show>
    </>
  );
}
