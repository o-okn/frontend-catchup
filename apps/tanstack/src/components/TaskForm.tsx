import { useMutation } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { taskPriorities, taskStatuses } from 'api/client'
import { useRef } from 'react'
import type { ProjectDetail, Task } from '#/lib/api'
import { priorityLabel, statusLabel } from '#/lib/labels'
import { toTaskValues } from '#/lib/task-form'
import type { SaveResult, TaskField, TaskValues } from '#/lib/task-form'

type Saved = { id: number; projectId: number }

// タスクの作成と編集のフォーム。save はサーバー関数（useServerFn で包んだもの）を呼ぶ。
// 送る・待つ・結果を持つ、は TanStack Query の useMutation に任せる
export function TaskForm({
  save,
  members,
  task,
  cancel,
}: {
  save: (values: TaskValues) => Promise<SaveResult<Saved> | undefined>
  members: ProjectDetail['members']
  task?: Task
  cancel: React.ReactNode
}) {
  const router = useRouter()
  // isPending は次の描画まで変わらない。続けて押された・Enter が押されたときの 2 回目はここで止める（二重送信の防止）
  const sending = useRef(false)
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: async (result) => {
      if (!result?.ok) return
      // ルーターのキャッシュにある古い loader の結果（一覧・詳細）を捨ててから、詳細へ移る。
      // invalidate() だと「古い結果を出したまま裏で取り直す」ので、直す前のタスクが一瞬見える
      router.clearCache()
      await router.navigate({
        to: '/projects/$projectId/tasks/$taskId',
        params: {
          projectId: result.value.projectId,
          taskId: result.value.id,
        },
      })
    },
    onSettled: () => {
      sending.current = false
    },
  })
  const failed = mutation.data?.ok === false ? mutation.data : undefined
  const error = (name: TaskField) =>
    failed?.fieldErrors[name] && (
      <span id={`${name}-error`} className="text-sm text-red-700">
        {failed.fieldErrors[name]}
      </span>
    )
  const invalid = (name: TaskField) =>
    failed?.fieldErrors[name]
      ? { 'aria-invalid': true, 'aria-describedby': `${name}-error` }
      : {}

  return (
    // JS なしでは送れない（onSubmit で止めてサーバー関数を呼ぶ）。method="post" は、
    // JS が動く前に押されたとき入力が URL（GET の検索パラメータ）に載らないようにするため
    <form
      method="post"
      onSubmit={(event) => {
        event.preventDefault()
        if (sending.current) return
        sending.current = true
        mutation.mutate(toTaskValues(new FormData(event.currentTarget)))
      }}
      className="flex flex-col gap-3"
    >
      <div className="flex flex-col gap-1">
        <label className="flex flex-col gap-1">
          タイトル
          <input
            name="title"
            required
            defaultValue={task?.title}
            className="rounded border border-zinc-300 px-2 py-1"
            {...invalid('title')}
          />
        </label>
        {error('title')}
      </div>
      <div className="flex flex-col gap-1">
        <label className="flex flex-col gap-1">
          本文
          <textarea
            name="body"
            rows={4}
            defaultValue={task?.body}
            className="rounded border border-zinc-300 px-2 py-1"
            {...invalid('body')}
          />
        </label>
        {error('body')}
      </div>
      <div className="flex flex-wrap gap-3">
        <div className="flex flex-col gap-1">
          <label className="flex flex-col gap-1">
            ステータス
            <select
              name="status"
              defaultValue={task?.status ?? 'todo'}
              className="rounded border border-zinc-300 px-2 py-1"
              {...invalid('status')}
            >
              {taskStatuses.map((status) => (
                <option key={status} value={status}>
                  {statusLabel[status]}
                </option>
              ))}
            </select>
          </label>
          {error('status')}
        </div>
        <div className="flex flex-col gap-1">
          <label className="flex flex-col gap-1">
            優先度
            <select
              name="priority"
              defaultValue={task?.priority ?? 'medium'}
              className="rounded border border-zinc-300 px-2 py-1"
              {...invalid('priority')}
            >
              {taskPriorities.map((priority) => (
                <option key={priority} value={priority}>
                  {priorityLabel[priority]}
                </option>
              ))}
            </select>
          </label>
          {error('priority')}
        </div>
        <div className="flex flex-col gap-1">
          <label className="flex flex-col gap-1">
            期限
            <input
              type="date"
              name="dueAt"
              defaultValue={task?.dueAt ?? ''}
              className="rounded border border-zinc-300 px-2 py-1"
              {...invalid('dueAt')}
            />
          </label>
          {error('dueAt')}
        </div>
        <div className="flex flex-col gap-1">
          <label className="flex flex-col gap-1">
            担当者
            <select
              name="assigneeId"
              defaultValue={task?.assignee?.id ?? ''}
              className="rounded border border-zinc-300 px-2 py-1"
              {...invalid('assigneeId')}
            >
              <option value="">なし</option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
          </label>
          {error('assigneeId')}
        </div>
      </div>
      {failed && (
        <p role="alert" className="text-red-700">
          {failed.message}
        </p>
      )}
      {mutation.isError && (
        <p role="alert" className="text-red-700">
          保存できませんでした（{mutation.error.message}）
        </p>
      )}
      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={mutation.isPending}
          className="rounded bg-zinc-900 px-3 py-1 text-white disabled:opacity-50"
        >
          {mutation.isPending ? '保存中…' : task ? '保存' : '作成'}
        </button>
        {cancel}
      </div>
    </form>
  )
}
