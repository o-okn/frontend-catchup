import type { Route } from "./+types/project-tasks";
import { RouteErrorView } from "~/components/route-error-view";
import { TaskListView } from "~/components/task-list-view";
import { apiFailure, createServerClient, parseId } from "~/lib/api.server";
import { requestCookie } from "~/lib/session.server";

export async function loader({ request, params }: Route.LoaderArgs) {
  const projectId = parseId(params.projectId);
  const client = createServerClient(requestCookie(request));
  const res = await client.api.projects[":projectId"].tasks.$get({
    param: { projectId: String(projectId) },
    query: {},
  });
  if (res.status !== 200) apiFailure(request, res, "タスク");
  return { projectId, page: await res.json() };
}

export default function ProjectTasks({ loaderData }: Route.ComponentProps) {
  return (
    <TaskListView projectId={loaderData.projectId} page={loaderData.page} />
  );
}

// ここで受けるので、親（プロジェクトの名前）は残る
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <RouteErrorView error={error} />;
}
