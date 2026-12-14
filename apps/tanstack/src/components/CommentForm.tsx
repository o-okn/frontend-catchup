import { useMutation } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useRef } from 'react'
import type { SaveResult } from '#/lib/task-form'
import { postComment } from '#/server/tasks'

// コメントの投稿。送った瞬間に入力を空にし、送っている間は mutation.variables を薄く出す。
// 確定したコメントは loader の結果（CommentListView）に入る
export function CommentForm({
  taskId,
  userName,
}: {
  taskId: number
  userName: string
}) {
  const router = useRouter()
  // isPending は次の描画まで変わらない。続けて押された・Enter が押されたときの 2 回目はここで止める（二重送信の防止）
  const sending = useRef(false)
  const postCommentFn = useServerFn(postComment)
  const mutation = useMutation({
    // 401 のときはサーバー関数が redirect を投げ、useServerFn が遷移して undefined を返す
    mutationFn: (body: string): Promise<SaveResult<null> | undefined> =>
      postCommentFn({ data: { taskId, body } }),
    // 一覧を取り直し終わるまで pending にしておく（送信中のコメントと確定したコメントが二重に見えない・消えない）
    onSettled: async () => {
      // キャッシュにある別の画面（一覧など）の古い loader の結果は捨てる。
      // 残すと、次に開いたとき古い値を出したまま裏で取り直すので、変える前の値が一瞬見える
      router.clearCache()
      await router.invalidate({ sync: true })
      sending.current = false
    },
  })
  const failed = mutation.data?.ok === false ? mutation.data : undefined
  return (
    <>
      {mutation.isPending && (
        <ul className="mt-2 space-y-2" aria-label="送信中のコメント">
          <li className="rounded border border-zinc-200 p-2 opacity-50">
            <p className="text-sm text-zinc-600">{userName}（送信中）</p>
            <p className="whitespace-pre-wrap">{mutation.variables}</p>
          </li>
        </ul>
      )}
      <form
        method="post"
        onSubmit={(event) => {
          event.preventDefault()
          const form = event.currentTarget
          const body = String(new FormData(form).get('body') ?? '')
          if (!body.trim() || sending.current) return
          sending.current = true
          form.reset()
          // 失敗したら、打った文を入力欄に戻す
          const restore = () => {
            const field = form.elements.namedItem('body')
            if (field instanceof HTMLTextAreaElement && !field.value) {
              field.value = body
            }
          }
          mutation.mutate(body, {
            onSuccess: (result) => {
              if (result?.ok === false) restore()
            },
            onError: restore,
          })
        }}
        className="mt-3 flex flex-col gap-2"
      >
        <label className="flex flex-col gap-1 text-sm">
          コメント
          <textarea
            name="body"
            required
            rows={3}
            className="rounded border border-zinc-300 px-2 py-1"
          />
        </label>
        {(failed || mutation.isError) && (
          <p role="alert" className="text-red-700">
            {failed?.fieldErrors.body
              ? `コメントを確かめてください（${failed.fieldErrors.body}）`
              : (failed?.message ?? 'コメントを投稿できませんでした')}
          </p>
        )}
        <button
          type="submit"
          disabled={mutation.isPending}
          className="self-start rounded bg-zinc-900 px-3 py-1 text-white disabled:opacity-50"
        >
          {mutation.isPending ? '投稿中…' : '投稿'}
        </button>
      </form>
    </>
  )
}
