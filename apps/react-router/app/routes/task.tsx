import { taskStatuses } from "api/client";
import { data, useRouteLoaderData } from "react-router";
import type { Route } from "./+types/task";
import type { loader as authedLoader } from "./authed";
import { CommentForm } from "~/components/comment-form";
import { RouteErrorView } from "~/components/route-error-view";
import {
  CommentListView,
  TaskDetailView,
} from "~/components/task-detail-view";
import { TaskStatusControl } from "~/components/task-status-control";
import { apiFailure, createServerClient, parseId } from "~/lib/api.server";
import { requestCookie } from "~/lib/session.server";
import { actionFailure, mutationClient } from "~/lib/tasks.server";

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

// このページの 2 つのフォーム（ステータス・コメント）の送り先。どちらかは intent で分ける。
// 成功（2xx）を返すと、React Router がこのページの loader を自動で動かし直す
export async function action({ request, params }: Route.ActionArgs) {
  const taskId = parseId(params.taskId);
  const form = await request.formData();
  const intent = form.get("intent");
  const client = mutationClient(request);
  const param = { taskId: String(taskId) };
  if (intent === "status") {
    const status = taskStatuses.find((s) => s === form.get("status"));
    if (!status) throw data("ステータスが不正です", { status: 400 });
    const res = await client.api.tasks[":taskId"].$patch({
      param,
      json: { status },
    });
    if (res.status !== 200) return actionFailure(request, res);
    return { ok: true as const };
  }
  if (intent === "comment") {
    const body = String(form.get("body") ?? "");
    const res = await client.api.tasks[":taskId"].comments.$post({
      param,
      json: { body },
    });
    if (res.status !== 201) return actionFailure(request, res, { body });
    return { ok: true as const };
  }
  throw data("不正な送信です", { status: 400 });
}

export default function TaskPage({
  loaderData,
  actionData,
}: Route.ComponentProps) {
  const user = useRouteLoaderData<typeof authedLoader>("routes/authed")?.user;
  // actionData は JS なしで送ったときだけ入る（JS ありなら各 fetcher.data に入る）。どちらのフォームのものかは中身で分ける
  const failure = actionData?.ok === false ? actionData : undefined;
  const commentFailure = failure?.values?.body !== undefined ? failure : undefined;
  return (
    <>
      <TaskDetailView
        task={loaderData.task}
        statusControl={
          <TaskStatusControl
            status={loaderData.task.status}
            failure={commentFailure ? undefined : failure}
          />
        }
      />
      <CommentListView
        comments={loaderData.comments}
        form={
          <CommentForm userName={user?.name ?? ""} failure={commentFailure} />
        }
      />
    </>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <RouteErrorView error={error} />;
}
