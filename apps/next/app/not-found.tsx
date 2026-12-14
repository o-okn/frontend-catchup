import Link from "next/link";

// notFound() を受ける一番外側の境界。どのルートにも合わない URL もここに来る
export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-2xl p-8">
      <h1 className="mb-4 text-2xl font-bold">見つかりません</h1>
      <p>
        ページがないか、見る権限がありません。{" "}
        <Link href="/" className="underline">
          プロジェクトの一覧へ
        </Link>
      </p>
    </main>
  );
}
