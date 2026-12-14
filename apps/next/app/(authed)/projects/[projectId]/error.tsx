"use client";

import { ErrorView } from "../../error-view";

// タスクの一覧・詳細の失敗を受ける。同じフォルダの layout.tsx（プロジェクトの名前）は包まないので残る
export default function ProjectError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return <ErrorView error={error} retry={retry} />;
}
