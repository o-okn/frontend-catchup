import { Link } from '@tanstack/react-router'
import type { TaskPage } from '#/lib/api'
import { statusLabel } from '#/lib/labels'

export function TaskListView({ page }: { page: TaskPage }) {
  if (page.items.length === 0) {
    return <p>タスクはまだありません</p>
  }
  return (
    <section>
      <h2 className="mb-2 font-semibold">タスク（{page.total} 件）</h2>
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
              {statusLabel[task.status]}
            </span>
          </li>
        ))}
      </ul>
      {page.total > page.items.length && (
        <p className="mt-2 text-sm text-zinc-600">
          先頭の {page.items.length} 件を表示しています
        </p>
      )}
    </section>
  )
}
