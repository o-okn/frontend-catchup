import { Link } from '@tanstack/react-router'
import type { Comment, Task } from '#/lib/api'
import { priorityLabel, statusLabel } from '#/lib/labels'

// statusControl: ステータスの欄に出す部品（ステータスを変えるボタン）。なければ文字だけ
export function TaskDetailView({
  task,
  statusControl,
}: {
  task: Task
  statusControl?: React.ReactNode
}) {
  return (
    <article>
      <div className="flex gap-4 text-sm">
        <Link
          to="/projects/$projectId"
          params={{ projectId: task.projectId }}
          className="underline"
        >
          タスクの一覧へ
        </Link>
        <Link
          to="/projects/$projectId/tasks/$taskId/edit"
          params={{ projectId: task.projectId, taskId: task.id }}
          className="underline"
        >
          編集
        </Link>
      </div>
      <h2 className="mt-2 text-xl font-bold">{task.title}</h2>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 text-sm">
        <dt>ステータス</dt>
        <dd>{statusControl ?? statusLabel[task.status]}</dd>
        <dt>優先度</dt>
        <dd>{priorityLabel[task.priority]}</dd>
        <dt>担当</dt>
        <dd>{task.assignee?.name ?? 'なし'}</dd>
        <dt>期限</dt>
        <dd>{task.dueAt ?? 'なし'}</dd>
        <dt>タグ</dt>
        <dd>{task.tags.map((tag) => tag.name).join('、') || 'なし'}</dd>
      </dl>
      {task.body && <p className="mt-4 whitespace-pre-wrap">{task.body}</p>}
    </article>
  )
}

// form: 一覧の下に出す投稿のフォーム（送信中のコメントもそこに出る）
export function CommentListView({
  comments,
  form,
}: {
  comments: Array<Comment>
  form?: React.ReactNode
}) {
  return (
    <section className="mt-6">
      <h3 className="mb-2 font-semibold">コメント（{comments.length} 件）</h3>
      {comments.length === 0 ? (
        <p className="text-sm text-zinc-600">コメントはまだありません</p>
      ) : (
        <ul className="space-y-2">
          {comments.map((comment) => (
            <li key={comment.id} className="rounded border border-zinc-200 p-2">
              <p className="text-sm text-zinc-600">{comment.author.name}</p>
              <p className="whitespace-pre-wrap">{comment.body}</p>
            </li>
          ))}
        </ul>
      )}
      {form}
    </section>
  )
}
