import { useNavigate, useRouterState } from '@tanstack/react-router'
import { taskSortKeys, taskStatuses } from 'api/client'
import { useEffect, useRef } from 'react'
import type { ProjectDetail } from '#/lib/api'
import { sortLabel, statusLabel } from '#/lib/labels'
import { validateTaskSearch } from '#/lib/task-search'
import type { TaskSearch } from '#/lib/task-search'

// キーワードを打ち終わってから URL を変えるまでの待ち時間
const debounceMs = 300

// 絞り込みのフォーム。JS が動く前（や JS なし）は普通の GET のフォームとして送られ、
// 動いた後は navigate で URL の検索パラメータだけを変える（loaderDeps が変わり、loader が動く）
export function TaskFilters({
  members,
  search,
  children,
}: {
  members: ProjectDetail['members']
  search: TaskSearch
  children: React.ReactNode
}) {
  const navigate = useNavigate({ from: '/projects/$projectId/' })
  const formRef = useRef<HTMLFormElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  // 遷移先の loader を待っている間は true
  const loading = useRouterState({ select: (state) => state.isLoading })

  // 戻る・進むや、ページ送りのリンクで URL が変わったら、フォームの中身を URL に合わせる
  useEffect(() => {
    const fields = formRef.current?.elements
    if (!fields) return
    for (const [name, value] of [
      ['status', search.status],
      ['assigneeId', search.assigneeId],
      ['q', search.q],
      ['sort', search.sort],
      ['order', search.order],
    ] as const) {
      const field = fields.namedItem(name) as HTMLInputElement | null
      if (field && document.activeElement !== field) field.value = value ?? ''
    }
  }, [search.status, search.assigneeId, search.q, search.sort, search.order])

  useEffect(() => () => clearTimeout(timer.current), [])

  // フォームの今の値から検索パラメータを作る。条件を変えたら 1 ページ目に戻す
  function apply() {
    clearTimeout(timer.current)
    const form = formRef.current
    if (!form) return
    const next = validateTaskSearch(Object.fromEntries(new FormData(form)))
    // replace: 文字を打つたびに履歴を増やさない。resetScroll: false: 一番上に戻さない
    void navigate({
      search: { ...next, page: undefined },
      replace: true,
      resetScroll: false,
    })
  }

  return (
    <>
      <form
        ref={formRef}
        method="get"
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          apply()
        }}
        onChange={(event) => {
          if ((event.target as HTMLElement).getAttribute('name') === 'q') {
            clearTimeout(timer.current)
            timer.current = setTimeout(apply, debounceMs)
          } else {
            apply()
          }
        }}
        className="mb-4 flex flex-wrap items-end gap-3 text-sm"
      >
        <label className="flex flex-col gap-1">
          キーワード
          <input
            type="search"
            name="q"
            defaultValue={search.q}
            maxLength={100}
            className="rounded border border-zinc-300 px-2 py-1"
          />
        </label>
        <label className="flex flex-col gap-1">
          ステータス
          <select
            name="status"
            defaultValue={search.status ?? ''}
            className="rounded border border-zinc-300 px-2 py-1"
          >
            <option value="">すべて</option>
            {taskStatuses.map((status) => (
              <option key={status} value={status}>
                {statusLabel[status]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          担当者
          <select
            name="assigneeId"
            defaultValue={search.assigneeId ?? ''}
            className="rounded border border-zinc-300 px-2 py-1"
          >
            <option value="">すべて</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          並べ替え
          <select
            name="sort"
            defaultValue={search.sort ?? 'createdAt'}
            className="rounded border border-zinc-300 px-2 py-1"
          >
            {taskSortKeys.map((key) => (
              <option key={key} value={key}>
                {sortLabel[key]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          順
          <select
            name="order"
            defaultValue={search.order ?? 'desc'}
            className="rounded border border-zinc-300 px-2 py-1"
          >
            <option value="desc">降順</option>
            <option value="asc">昇順</option>
          </select>
        </label>
        <button
          type="submit"
          className="rounded border border-zinc-300 px-3 py-1"
        >
          絞り込む
        </button>
      </form>
      {/* 新しい結果が届くまでは前の結果を薄く出しておく */}
      <div aria-busy={loading} className={loading ? 'opacity-50' : undefined}>
        {children}
      </div>
    </>
  )
}
