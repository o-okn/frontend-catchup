import { Link } from '@tanstack/react-router'
import type { TaskPage } from '#/lib/api'
import { priorityLabel, statusLabel } from '#/lib/labels'
import type { TaskSearch } from '#/lib/task-search'

export function TaskListView({
  projectId,
  page,
  search,
}: {
  projectId: number
  page: TaskPage
  search: TaskSearch
}) {
  const filtered =
    search.status !== undefined ||
    search.assigneeId !== undefined ||
    search.q !== undefined
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-semibold">タスク（{page.total} 件）</h2>
        <Link
          to="/projects/$projectId/tasks/new"
          params={{ projectId }}
          className="text-sm underline"
        >
          タスクを作る
        </Link>
      </div>
      {page.items.length === 0 ? (
        <p>
          {page.total > 0
            ? 'このページにはタスクがありません'
            : filtered
              ? '条件に合うタスクはありません'
              : 'タスクはまだありません'}
        </p>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded border border-zinc-200">
          {page.items.map((task) => (
            <li key={task.id} className="flex justify-between gap-4 p-3">
              <Link
                to="/projects/$projectId/tasks/$taskId"
                params={{ projectId: task.projectId, taskId: task.id }}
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
          {/* 検索パラメータを関数で書き換える。絞り込みはそのままにページだけを変える（型も付く） */}
          {page.page > 1 ? (
            <Link
              to="/projects/$projectId"
              params={{ projectId }}
              search={(prev) => ({
                ...prev,
                page: page.page > 2 ? page.page - 1 : undefined,
              })}
              resetScroll={false}
              className="underline"
            >
              前へ
            </Link>
          ) : (
            <span className="text-zinc-400">前へ</span>
          )}
          <span>
            {page.page} / {page.totalPages} ページ
          </span>
          {page.page < page.totalPages ? (
            <Link
              to="/projects/$projectId"
              params={{ projectId }}
              search={(prev) => ({ ...prev, page: page.page + 1 })}
              resetScroll={false}
              className="underline"
            >
              次へ
            </Link>
          ) : (
            <span className="text-zinc-400">次へ</span>
          )}
        </nav>
      )}
    </section>
  )
}
