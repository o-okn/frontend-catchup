import { notFound } from "next/navigation";
import { getProject, getTask, parseId } from "@/lib/projects";
import { updateTask } from "../../../task-actions";
import { TaskForm } from "../../../task-form";

export default async function EditTaskPage({
  params,
}: PageProps<"/projects/[projectId]/tasks/[taskId]/edit">) {
  const ids = await params;
  const projectId = parseId(ids.projectId);
  const taskId = parseId(ids.taskId);
  if (projectId === null || taskId === null) notFound();
  const [project, task] = await Promise.all([
    getProject(projectId),
    getTask(taskId),
  ]);
  // 別のプロジェクトのタスクを、このプロジェクトの URL では出さない
  if (task.projectId !== projectId) notFound();
  return (
    <section>
      <h2 className="mb-3 text-xl font-bold">タスクを編集する</h2>
      <TaskForm
        action={updateTask.bind(null, projectId, taskId)}
        members={project.members}
        task={task}
        cancelHref={`/projects/${projectId}/tasks/${taskId}`}
      />
    </section>
  );
}
