import { data, redirect, useRouteLoaderData } from "react-router";
import type { Route } from "./+types/task-edit";
import type { loader as projectLoader } from "./project";
import { RouteErrorView } from "~/components/route-error-view";
import { TaskForm } from "~/components/task-form";
import { apiFailure, createServerClient, parseId } from "~/lib/api.server";
import { requestCookie } from "~/lib/session.server";
import { toTaskJson, toTaskValues } from "~/lib/task-form";
import { actionFailure, mutationClient } from "~/lib/tasks.server";

export async function loader({ request, params }: Route.LoaderArgs) {
  const projectId = parseId(params.projectId);
  const taskId = parseId(params.taskId);
  const res = await createServerClient(requestCookie(request)).api.tasks[
    ":taskId"
  ].$get({ param: { taskId: String(taskId) } });
  if (res.status !== 200) apiFailure(request, res, "タスク");
  const task = await res.json();
  // 別のプロジェクトのタスクを、このプロジェクトの URL では出さない
  if (task.projectId !== projectId) {
    throw data("タスクが見つかりません", { status: 404 });
  }
  return { task };
}

export async function action({ request, params }: Route.ActionArgs) {
  const projectId = parseId(params.projectId);
  const taskId = parseId(params.taskId);
  const values = toTaskValues(await request.formData());
  const res = await mutationClient(request).api.tasks[":taskId"].$patch({
    param: { taskId: String(taskId) },
    json: toTaskJson(values),
  });
  if (res.status !== 200) return actionFailure(request, res, values);
  return redirect(`/projects/${projectId}/tasks/${taskId}`);
}

export default function EditTask({
  loaderData,
  actionData,
}: Route.ComponentProps) {
  const members =
    useRouteLoaderData<typeof projectLoader>("routes/project")?.project
      .members ?? [];
  const { task } = loaderData;
  return (
    <section>
      <h2 className="mb-3 text-xl font-bold">タスクを編集する</h2>
      <TaskForm
        members={members}
        task={task}
        failure={actionData}
        cancelTo={`/projects/${task.projectId}/tasks/${task.id}`}
      />
    </section>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <RouteErrorView error={error} />;
}
