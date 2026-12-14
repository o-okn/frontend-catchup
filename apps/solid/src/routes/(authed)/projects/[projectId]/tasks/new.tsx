import { createAsync, type RouteSectionProps } from "@solidjs/router";
import { Show } from "solid-js";
import TaskForm from "~/components/TaskForm";
import { getProject } from "~/lib/projects";

export default function NewTask(props: RouteSectionProps) {
  const projectId = () => Number(props.params.projectId);
  // 担当者の選択肢。親のレイアウトと同じ query（同じキー）なので、API は呼ばずにそちらの結果を使う
  const project = createAsync(() => getProject(projectId()));
  return (
    <section>
      <h2 class="mb-3 text-xl font-bold">タスクを作る</h2>
      <Show when={project()}>
        {project => (
          <TaskForm
            projectId={projectId()}
            members={project().members}
            cancelHref={`/projects/${projectId()}`}
          />
        )}
      </Show>
    </section>
  );
}
