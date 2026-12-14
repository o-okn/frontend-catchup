"use client";

import { ErrorView } from "./error-view";

// この下のページ・レイアウトで投げられた例外を受ける（ヘッダーは残る）。
// エラーの境界はブラウザで動く React の機能なので Client Component
export default function AuthedError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return <ErrorView error={error} retry={retry} />;
}
