import { type TaskStatus, taskStatuses } from "api/client";
import { useFetcher } from "react-router";
import { statusLabel } from "~/lib/labels";
import type { FormFailure } from "~/lib/task-form";

// ステータスを押したらすぐに変わって見える（楽観的更新）。
// fetcher は URL を変えずに action を呼ぶ。送っている間（action と、その後の loader の読み直しの間）は
// fetcher.formData に送った値が残るので、それを出す。終われば loader の新しい値になる
export function TaskStatusControl({
  status,
  failure,
}: {
  status: TaskStatus;
  // JS なしで送って失敗したときの action の結果（JS ありなら fetcher.data に入る）
  failure?: FormFailure;
}) {
  const fetcher = useFetcher<FormFailure | { ok: true }>();
  const sending = fetcher.formData?.get("status");
  const shown =
    taskStatuses.find((value) => value === sending) ?? status;
  const busy = fetcher.state !== "idle";
  // 送っている間は前の失敗を出さない（fetcher.data は次の送信の間も前の結果のまま）
  const error = busy
    ? undefined
    : fetcher.data?.ok === false
      ? fetcher.data
      : failure;
  return (
    <fetcher.Form method="post" className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="intent" value="status" />
      <span>{statusLabel[shown]}</span>
      {taskStatuses.map((value) => (
        <button
          key={value}
          type="submit"
          name="status"
          value={value}
          // 送っている間は押せない。同じ fetcher で続けて送ると、前の送信は（サーバーでは動いたまま）取り消される
          disabled={value === shown || busy}
          aria-pressed={value === shown}
          className="rounded border border-zinc-300 px-2 text-xs disabled:opacity-40"
        >
          {statusLabel[value]}にする
        </button>
      ))}
      {error && (
        <span role="alert" className="text-red-700">
          {error.message}
        </span>
      )}
    </fetcher.Form>
  );
}
