"use client";

import { type TaskStatus, taskStatuses } from "api/client";
import { useOptimistic, useState } from "react";
import { statusLabel } from "@/lib/labels";
import { changeStatus } from "../../task-actions";

// ステータスを押したらすぐに変わって見える（楽観的更新）。
// useOptimistic の値は、action（transition）が終わるまでの間だけ使われる。
// 成功すれば Server Action の応答で描き直された新しい status が、失敗すれば元の status が出る
export function TaskStatusControl({
  taskId,
  status,
}: {
  taskId: number;
  status: TaskStatus;
}) {
  const [optimisticStatus, setOptimisticStatus] = useOptimistic(status);
  const [error, setError] = useState<string>();
  return (
    <form
      action={async (formData) => {
        const next = String(formData.get("status"));
        setError(undefined);
        setOptimisticStatus(next as TaskStatus);
        const result = await changeStatus(taskId, next);
        if (result.error) setError(result.error);
      }}
      className="flex flex-wrap items-center gap-2"
    >
      <span>{statusLabel[optimisticStatus]}</span>
      {taskStatuses.map((value) => (
        <button
          key={value}
          type="submit"
          name="status"
          value={value}
          disabled={value === optimisticStatus}
          aria-pressed={value === optimisticStatus}
          className="rounded border border-zinc-300 px-2 text-xs disabled:opacity-40"
        >
          {statusLabel[value]}にする
        </button>
      ))}
      {error && (
        <span role="alert" className="text-red-700">
          {error}
        </span>
      )}
    </form>
  );
}
