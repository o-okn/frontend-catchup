import Link from "next/link";

// この下のページの notFound()（ないタスク・別のプロジェクトのタスク）を受ける。
// プロジェクトそのものがないときは layout.tsx で投げるので、外側の app/not-found.tsx へ行く
export default function TaskNotFound() {
  return (
    <div>
      <p className="font-semibold">タスクが見つかりません</p>
      <Link href="/" className="text-sm underline">
        プロジェクトの一覧へ
      </Link>
    </div>
  );
}
