import { useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import type { FormFailure } from "~/lib/task-form";

// コメントの投稿。送っている間は fetcher.formData の本文を薄く出す。
// 確定したコメントは、action の後に React Router が自動で動かし直す loader の結果（CommentListView）に入る
export function CommentForm({
  userName,
  failure,
}: {
  userName: string;
  // JS なしで送って失敗したときの action の結果（JS ありなら fetcher.data に入る）
  failure?: FormFailure;
}) {
  const fetcher = useFetcher<FormFailure | { ok: true }>();
  const formRef = useRef<HTMLFormElement>(null);
  const sending = fetcher.formData?.get("body");
  const busy = fetcher.state !== "idle";
  // 送っている間は前の失敗を出さない（fetcher.data は次の送信の間も前の結果のまま）
  const error = busy
    ? undefined
    : fetcher.data?.ok === false
      ? fetcher.data
      : failure;

  // 送った回数。失敗した本文を戻す textarea の key に混ぜ、同じ本文でまた失敗しても作り直す。
  // 送り始めた描画の中で数える（前の描画の fetcher.state と比べる）
  const [attempt, setAttempt] = useState(0);
  const [prevState, setPrevState] = useState(fetcher.state);
  if (fetcher.state !== prevState) {
    setPrevState(fetcher.state);
    if (fetcher.state === "submitting") setAttempt((n) => n + 1);
  }
  // 送り始めたら入力を空にする。fetcher.Form の onSubmit で空にすると、送る中身まで空になる
  useEffect(() => {
    if (fetcher.state === "submitting") formRef.current?.reset();
  }, [fetcher.state]);

  return (
    <>
      {typeof sending === "string" && (
        <ul className="mt-2 space-y-2" aria-label="送信中のコメント">
          <li className="rounded border border-zinc-200 p-2 opacity-50">
            <p className="text-sm text-zinc-600">{userName}（送信中）</p>
            <p className="whitespace-pre-wrap">{sending}</p>
          </li>
        </ul>
      )}
      <fetcher.Form
        ref={formRef}
        method="post"
        className="mt-3 flex flex-col gap-2"
      >
        <input type="hidden" name="intent" value="comment" />
        <label className="flex flex-col gap-1 text-sm">
          コメント
          <textarea
            name="body"
            required
            rows={3}
            // 失敗したら、送った文を入力欄に戻す
            key={`${attempt}:${error?.values?.body ?? ""}`}
            defaultValue={error?.values?.body}
            className="rounded border border-zinc-300 px-2 py-1"
          />
        </label>
        {error && (
          <p role="alert" className="text-red-700">
            {error.fieldErrors.body
              ? `コメントを確かめてください（${error.fieldErrors.body}）`
              : error.message}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="self-start rounded bg-zinc-900 px-3 py-1 text-white disabled:opacity-50"
        >
          {busy ? "投稿中…" : "投稿"}
        </button>
      </fetcher.Form>
    </>
  );
}
