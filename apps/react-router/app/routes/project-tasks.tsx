import { useRouteLoaderData } from "react-router";
import type { Route } from "./+types/project-tasks";
import type { loader as projectLoader } from "./project";
import { RouteErrorView } from "~/components/route-error-view";
import { TaskFilters } from "~/components/task-filters";
import { TaskListView } from "~/components/task-list-view";
import { apiFailure, createServerClient, parseId } from "~/lib/api.server";
import { requestCookie } from "~/lib/session.server";
import { parseTaskQuery, toApiQuery } from "~/lib/task-query";

// 絞り込みは URL の検索パラメータ。loader は request.url から読む（フォームの GET と同じ形）
export async function loader({ request, params }: Route.LoaderArgs) {
  const projectId = parseId(params.projectId);
  const query = parseTaskQuery(new URL(request.url).searchParams);
  const client = createServerClient(requestCookie(request));
  const res = await client.api.projects[":projectId"].tasks.$get(
    {
      param: { projectId: String(projectId) },
      query: toApiQuery(query),
    },
    // 次の遷移に追い越されると React Router がこのリクエストを取り消す。API への問い合わせも止める
    { init: { signal: request.signal } },
  );
  if (res.status !== 200) apiFailure(request, res, "タスク");
  return { projectId, query, page: await res.json() };
}

export default function ProjectTasks({ loaderData }: Route.ComponentProps) {
  // 担当者の選択肢は親（プロジェクトのレイアウト）の loader の結果から取る。並んで動いているので待ちは増えない
  const members =
    useRouteLoaderData<typeof projectLoader>("routes/project")?.project
      .members ?? [];
  return (
    <TaskFilters members={members} query={loaderData.query}>
      <TaskListView
        projectId={loaderData.projectId}
        page={loaderData.page}
        query={loaderData.query}
      />
    </TaskFilters>
  );
}

// ここで受けるので、親（プロジェクトの名前）は残る
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <RouteErrorView error={error} />;
}
