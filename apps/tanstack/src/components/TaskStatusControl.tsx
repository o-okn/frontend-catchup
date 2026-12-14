import { useMutation } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useRef } from 'react'
import { taskStatuses } from 'api/client'
import type { TaskStatus } from 'api/client'
import { statusLabel } from '#/lib/labels'
import type { SaveResult } from '#/lib/task-form'
import { changeStatus } from '#/server/tasks'

// ステータスを押したらすぐに変わって見える（楽観的更新）。TanStack Query の「UI で見せる」形:
// 送っている間は mutation.variables（送った値）を出し、終わったら loader の結果に戻す
export function TaskStatusControl({
  taskId,
  status,
}: {
  taskId: number
  status: TaskStatus
}) {
  const router = useRouter()
  // isPending は次の描画まで変わらない。続けて押された・Enter が押されたときの 2 回目はここで止める（二重送信の防止）
  const sending = useRef(false)
  const changeStatusFn = useServerFn(changeStatus)
  const mutation = useMutation({
    // 401 のときはサーバー関数が redirect を投げ、useServerFn が遷移して undefined を返す
    mutationFn: (next: TaskStatus): Promise<SaveResult<null> | undefined> =>
      changeStatusFn({ data: { taskId, status: next } }),
    // loader を動かし直し、それが終わるまで（新しい status が届くまで）pending のままにする。
    // Promise を返さないと、送信が終わった瞬間に古い status に一度戻って見える
    onSettled: async () => {
      // キャッシュにある別の画面（一覧など）の古い loader の結果は捨てる。
      // 残すと、次に開いたとき古い値を出したまま裏で取り直すので、変える前の値が一瞬見える
      router.clearCache()
      await router.invalidate({ sync: true })
      sending.current = false
    },
  })
  const shown = mutation.isPending ? mutation.variables : status
  const failed = mutation.data?.ok === false ? mutation.data : undefined
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span>{statusLabel[shown]}</span>
      {taskStatuses.map((value) => (
        <button
          key={value}
          type="button"
          // 送っている間は押せない。続けて押すと 2 つの PATCH が並んで走り、着く順番によっては後の値が負ける
          disabled={value === shown || mutation.isPending}
          aria-pressed={value === shown}
          onClick={() => {
            if (sending.current) return
            sending.current = true
            mutation.mutate(value)
          }}
          className="rounded border border-zinc-300 px-2 text-xs disabled:opacity-40"
        >
          {statusLabel[value]}にする
        </button>
      ))}
      {(failed || mutation.isError) && (
        <span role="alert" className="text-red-700">
          {failed?.message ?? 'ステータスを変えられませんでした'}
        </span>
      )}
    </div>
  )
}
