import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getComments, getTask, parseId } from "@/lib/projects";
import { getCurrentUser } from "@/lib/session";
import { CommentForm } from "./comment-form";
import { TaskStatusControl } from "./task-status";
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
      <TaskDetailView
        task={task}
        statusControl={
          <TaskStatusControl taskId={task.id} status={task.status} />
        }
      />
      {/* コメントは別の <Suspense>。タスクの本文を先に出し、コメントは後から流す */}
      <Suspense fallback={<p>コメントを読み込み中…</p>}>
        <Comments taskId={taskIdNum} />
      </Suspense>
    </>
  );
}

async function Comments({ taskId }: { taskId: number }) {
  // 送信中のコメントに出す名前。ヘッダーと同じ cache() なので API を呼ぶのは 1 回
  const [comments, user] = await Promise.all([
    getComments(taskId),
    getCurrentUser(),
  ]);
  return (
    <CommentListView
      comments={comments}
      form={<CommentForm taskId={taskId} userName={user.name} />}
    />
  );
}
