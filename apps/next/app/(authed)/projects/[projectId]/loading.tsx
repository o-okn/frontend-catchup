// page.tsx（とこの下のルート）を包む <Suspense> の fallback になる。
// レイアウト（プロジェクトの名前）は包まないので、残ったまま中身だけがこれに替わる
export default function Loading() {
  return <p>タスクを読み込み中…</p>;
}
