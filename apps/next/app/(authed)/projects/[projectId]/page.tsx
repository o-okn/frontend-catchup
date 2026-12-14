import { notFound } from "next/navigation";
import { getTasks, parseId } from "@/lib/projects";
import { TaskListView } from "./task-list-view";

// params を読むのでリクエストごとに描く。待っている間は同じフォルダの loading.tsx が出る
export default async function ProjectTasksPage({
  params,
}: PageProps<"/projects/[projectId]">) {
  const id = parseId((await params).projectId);
  if (id === null) notFound();
  const page = await getTasks(id);
  return <TaskListView projectId={id} page={page} />;
}
