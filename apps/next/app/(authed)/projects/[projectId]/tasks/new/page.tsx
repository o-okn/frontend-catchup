import { notFound } from "next/navigation";
import { getProject, parseId } from "@/lib/projects";
import { createTask } from "../../task-actions";
import { TaskForm } from "../../task-form";

// tasks/[taskId] より tasks/new（固定の名前）が先に合う
export default async function NewTaskPage({
  params,
}: PageProps<"/projects/[projectId]/tasks/new">) {
  const projectId = parseId((await params).projectId);
  if (projectId === null) notFound();
  // 担当者の選択肢。レイアウトと同じ cache() なので API を呼ぶのは 1 回
  const project = await getProject(projectId);
  return (
    <section>
      <h2 className="mb-3 text-xl font-bold">タスクを作る</h2>
      <TaskForm
        action={createTask.bind(null, projectId)}
        members={project.members}
        cancelHref={`/projects/${projectId}`}
      />
    </section>
  );
}
