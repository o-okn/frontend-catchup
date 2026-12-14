"use client";

import { ErrorView } from "./(authed)/error-view";

// ルートのレイアウトの直下の境界。ログイン中のユーザーを取れなかったとき（ヘッダーごと失敗）など
export default function RootError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <main className="mx-auto w-full max-w-2xl p-8">
      <ErrorView error={error} retry={retry} />
    </main>
  );
}
