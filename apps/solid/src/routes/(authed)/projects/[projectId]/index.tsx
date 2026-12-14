import {
  createAsync,
  revalidate,
  useSearchParams,
  type RouteDefinition,
  type RouteSectionProps
} from "@solidjs/router";
import { createMemo, ErrorBoundary, Show, Suspense } from "solid-js";
import NotFound from "~/components/NotFound";
import RouteError from "~/components/RouteError";
import TaskFilters from "~/components/TaskFilters";
import TaskList from "~/components/TaskList";
import { getProject, getTasks } from "~/lib/projects";
import { parseTaskQuery, type TaskQuery } from "~/lib/task-query";

export const route = {
  // 検索パラメータだけが変わる遷移でも動く。location.query から条件を読んで、描画より先に取り始める
  preload: ({ params, location }) => {
    void getTasks(Number(params.projectId), parseTaskQuery(location.query));
  }
} satisfies RouteDefinition<"/projects/:projectId">;

export default function ProjectTasks(props: RouteSectionProps) {
  const projectId = () => Number(props.params.projectId);
  const [searchParams] = useSearchParams();
  // 知らない値は捨てて既定に戻す。中身が同じなら同じ値（文字列にして比べる）にして、下の effect を無駄に動かさない
  const query = createMemo(() => parseTaskQuery(searchParams), undefined, {
    equals: (a, b) => JSON.stringify(a) === JSON.stringify(b)
  });
  // 担当者の選択肢。親のレイアウトと同じ query（同じキー）なので、API は呼ばずにそちらの結果を使う
  const project = createAsync(() => getProject(projectId()));

  return (
    <>
      <Show when={project()}>
        {project => <TaskFilters members={project().members} query={query()} />}
      </Show>
      {/* ここの境界はタスクの一覧だけを包む。失敗してもヘッダー（親のレイアウト）とフォームは残る */}
      <ErrorBoundary
        fallback={(error, reset) => (
          <RouteError
            error={error}
            what="タスク"
            retry={() => {
              void revalidate(getTasks.keyFor(projectId(), query()));
              reset();
            }}
          />
        )}
      >
        <Suspense fallback={<p>タスクを読み込み中…</p>}>
          <Tasks projectId={projectId()} query={query()} />
        </Suspense>
      </ErrorBoundary>
    </>
  );
}

// createAsync は境界の内側で作る（[(authed)/index.tsx] のコメント）。
// 条件が変わると createAsync が新しい Promise を読む。遷移（transition）の中なので、そろうまで前の一覧が残る
function Tasks(props: { projectId: number; query: TaskQuery }) {
  const page = createAsync(() => getTasks(props.projectId, props.query));
  return (
    <>
      <Show when={page() === null}>
        <NotFound what="プロジェクト" />
      </Show>
      <Show when={page()}>
        {page => <TaskList projectId={props.projectId} page={page()} query={props.query} />}
      </Show>
    </>
  );
}
