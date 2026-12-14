import { data } from "react-router";
import type { Route } from "./+types/task";
import { RouteErrorView } from "~/components/route-error-view";
import {
  CommentListView,
  TaskDetailView,
} from "~/components/task-detail-view";
import { apiFailure, createServerClient, parseId } from "~/lib/api.server";
import { requestCookie } from "~/lib/session.server";

export async function loader({ request, params }: Route.LoaderArgs) {
  const projectId = parseId(params.projectId);
  const taskId = parseId(params.taskId);
  const client = createServerClient(requestCookie(request));
  const param = { taskId: String(taskId) };
  // タスクとコメントは互いに依存しないので、同時に取る
  const [taskRes, commentsRes] = await Promise.all([
    client.api.tasks[":taskId"].$get({ param }),
    client.api.tasks[":taskId"].comments.$get({ param }),
  ]);
  if (taskRes.status !== 200) apiFailure(request, taskRes, "タスク");
  if (commentsRes.status !== 200) apiFailure(request, commentsRes, "コメント");
  const task = await taskRes.json();
  // 別のプロジェクトのタスクを、このプロジェクトの URL では出さない
  if (task.projectId !== projectId) {
    throw data("タスクが見つかりません", { status: 404 });
  }
  return { task, comments: (await commentsRes.json()).items };
}

export default function TaskPage({ loaderData }: Route.ComponentProps) {
  return (
    <>
      <TaskDetailView task={loaderData.task} />
      <CommentListView comments={loaderData.comments} />
    </>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <RouteErrorView error={error} />;
}
