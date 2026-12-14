// 詳細（同じレイアウトの下）から来たとき、詳細の loading.tsx は共有されていて出し直されない。
// この画面を待つ間の fallback をここに置く（ないと「Suspense の外で fetch している」と叱られる）
export default function Loading() {
  return <p>読み込み中…</p>;
}
