import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getComments, getTask, parseId } from "@/lib/projects";
import { CommentListView, TaskDetailView } from "./task-detail-view";

export default async function TaskPage({
  params,
}: PageProps<"/projects/[projectId]/tasks/[taskId]">) {
  const { projectId, taskId } = await params;
  const projectIdNum = parseId(projectId);
  const taskIdNum = parseId(taskId);
  if (projectIdNum === null || taskIdNum === null) notFound();
  const task = await getTask(taskIdNum);
  // 別のプロジェクトのタスクを、このプロジェクトの URL では出さない
  if (task.projectId !== projectIdNum) notFound();
  return (
    <>
      <TaskDetailView task={task} />
      {/* コメントは別の <Suspense>。タスクの本文を先に出し、コメントは後から流す */}
      <Suspense fallback={<p>コメントを読み込み中…</p>}>
        <Comments taskId={taskIdNum} />
      </Suspense>
    </>
  );
}

async function Comments({ taskId }: { taskId: number }) {
  return <CommentListView comments={await getComments(taskId)} />;
}
