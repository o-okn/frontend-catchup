"use client";

export function ErrorView({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  // 本番では、Server Component で投げた例外の message は英語の決まった文に差し替えられて届く
  // （中身を漏らさないため。区別のための digest が付く）。だから message を出すのは開発中だけにする
  const message =
    process.env.NODE_ENV === "development" && error instanceof Error
      ? error.message
      : "読み込めませんでした";
  return (
    <div role="alert" className="rounded border border-red-300 p-4">
      <p>{message}</p>
      <button type="button" className="mt-2 underline" onClick={() => retry()}>
        もう一度
      </button>
    </div>
  );
}
