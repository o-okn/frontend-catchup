import { Link, useRouter } from '@tanstack/react-router'
import type { ErrorComponentProps } from '@tanstack/react-router'

// errorComponent に渡す。loader の失敗は reset() ではなく router.invalidate() で
// loader からやり直す（公式ガイドの「Data Loading」）
export function RouteError({ error }: ErrorComponentProps) {
  const router = useRouter()
  return (
    <div role="alert" className="rounded border border-red-300 p-4">
      <p>{error instanceof Error ? error.message : '読み込めませんでした'}</p>
      <button
        type="button"
        className="mt-2 underline"
        onClick={() => router.invalidate()}
      >
        もう一度
      </button>
    </div>
  )
}

export function NotFoundView({ what }: { what: string }) {
  return (
    <div>
      <p className="font-semibold">{what}が見つかりません</p>
      <Link to="/" className="text-sm underline">
        プロジェクトの一覧へ
      </Link>
    </div>
  )
}

export function Pending({ what }: { what: string }) {
  return <p>{what}を読み込み中…</p>
}
