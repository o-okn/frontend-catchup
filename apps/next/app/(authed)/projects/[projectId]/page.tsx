import { notFound } from "next/navigation";
import { getProject, getTasks, parseId } from "@/lib/projects";
import { parseTaskQuery } from "@/lib/task-query";
import { TaskFilters } from "./task-filters";
import { TaskListView } from "./task-list-view";

// params と searchParams を読むのでリクエストごとに描く。待っている間は同じフォルダの loading.tsx が出る。
// 絞り込みを変えたとき（URL の検索パラメータだけが変わる遷移）も、このページがサーバーで描き直される
export default async function ProjectTasksPage({
  params,
  searchParams,
}: PageProps<"/projects/[projectId]">) {
  const id = parseId((await params).projectId);
  if (id === null) notFound();
  const query = parseTaskQuery(await searchParams);
  // 担当者の選択肢（メンバー）とタスクを並べて取る。getProject はレイアウトと同じ cache() なので、
  // この描画で API を呼ぶのは 1 回
  const [project, page] = await Promise.all([
    getProject(id),
    getTasks(id, query),
  ]);
  return (
    <TaskFilters members={project.members} query={query}>
      <TaskListView projectId={id} page={page} query={query} />
    </TaskFilters>
  );
}
