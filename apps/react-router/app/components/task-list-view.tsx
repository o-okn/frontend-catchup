import { Link } from "react-router";
import type { TaskPage } from "~/lib/api";
import { priorityLabel, statusLabel } from "~/lib/labels";
import { type TaskQuery, toSearchParams } from "~/lib/task-query";

export function TaskListView({
  projectId,
  page,
  query,
}: {
  projectId: number;
  page: TaskPage;
  query: TaskQuery;
}) {
  const filtered =
    query.status !== undefined ||
    query.assigneeId !== undefined ||
    query.q !== undefined;
  // ページ送りのリンク。絞り込みと並べ替えはそのままにページだけを変える
  const pageTo = (n: number) => {
    const search = toSearchParams({ ...query, page: n > 1 ? n : undefined });
    return `/projects/${projectId}${search.size > 0 ? `?${search}` : ""}`;
  };
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-semibold">タスク（{page.total} 件）</h2>
        <Link to={`/projects/${projectId}/tasks/new`} className="text-sm underline">
          タスクを作る
        </Link>
      </div>
      {page.items.length === 0 ? (
        <p>
          {page.total > 0
            ? "このページにはタスクがありません"
            : filtered
              ? "条件に合うタスクはありません"
              : "タスクはまだありません"}
        </p>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded border border-zinc-200">
          {page.items.map((task) => (
            <li key={task.id} className="flex justify-between gap-4 p-3">
              <Link
                to={`/projects/${projectId}/tasks/${task.id}`}
                className="underline"
              >
                {task.title}
              </Link>
              <span className="shrink-0 text-sm text-zinc-600">
                {statusLabel[task.status]}・{priorityLabel[task.priority]}
                {task.dueAt && `・${task.dueAt}`}
                {task.assignee && `・${task.assignee.name}`}
              </span>
            </li>
          ))}
        </ul>
      )}
      {page.totalPages > 1 && (
        <nav
          aria-label="ページ送り"
          className="mt-3 flex items-center gap-4 text-sm"
        >
          {page.page > 1 ? (
            <Link to={pageTo(page.page - 1)} preventScrollReset className="underline">
              前へ
            </Link>
          ) : (
            <span className="text-zinc-400">前へ</span>
          )}
          <span>
            {page.page} / {page.totalPages} ページ
          </span>
          {page.page < page.totalPages ? (
            <Link to={pageTo(page.page + 1)} preventScrollReset className="underline">
              次へ
            </Link>
          ) : (
            <span className="text-zinc-400">次へ</span>
          )}
        </nav>
      )}
    </section>
  );
}
