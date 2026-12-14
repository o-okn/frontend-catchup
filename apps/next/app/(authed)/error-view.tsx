"use client";

export function ErrorView({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  // 本番では、Server Component で投げた例外の message はブラウザに届かない（digest だけ）
  const message =
    error instanceof Error && error.message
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
