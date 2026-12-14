import { redirect, useRouteLoaderData } from "react-router";
import type { Route } from "./+types/task-new";
import type { loader as projectLoader } from "./project";
import { RouteErrorView } from "~/components/route-error-view";
import { TaskForm } from "~/components/task-form";
import { parseId } from "~/lib/api.server";
import { toTaskJson, toTaskValues } from "~/lib/task-form";
import { actionFailure, mutationClient } from "~/lib/tasks.server";

// 作成に成功したら、作ったタスクの詳細へ redirect する。
// action の後、React Router は（redirect 先の）loader を動かすので、一覧も詳細も新しい値になる
export async function action({ request, params }: Route.ActionArgs) {
  const projectId = parseId(params.projectId);
  const values = toTaskValues(await request.formData());
  const res = await mutationClient(request).api.projects[":projectId"].tasks.$post({
    param: { projectId: String(projectId) },
    json: toTaskJson(values),
  });
  if (res.status !== 201) return actionFailure(request, res, values);
  const task = await res.json();
  return redirect(`/projects/${projectId}/tasks/${task.id}`);
}

export default function NewTask({ actionData, params }: Route.ComponentProps) {
  // 担当者の選択肢は親（プロジェクトのレイアウト）の loader の結果
  const members =
    useRouteLoaderData<typeof projectLoader>("routes/project")?.project
      .members ?? [];
  return (
    <section>
      <h2 className="mb-3 text-xl font-bold">タスクを作る</h2>
      <TaskForm
        members={members}
        failure={actionData}
        cancelTo={`/projects/${params.projectId}`}
      />
    </section>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <RouteErrorView error={error} />;
}
