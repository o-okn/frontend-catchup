"use client";

import { useOptimistic, useRef, useState } from "react";
import { postComment } from "../../task-actions";

type PendingComment = { key: string; body: string };

// コメントの投稿。送った瞬間に入力を空にし、薄い「送信中」のコメントを出す。
// 確定したコメントはサーバーで描いた一覧（CommentListView）に入り、送信中のものは消える
export function CommentForm({
  taskId,
  userName,
}: {
  taskId: number;
  userName: string;
}) {
  const [pending, addPending] = useOptimistic<PendingComment[], PendingComment>(
    [],
    (current, comment) => [...current, comment],
  );
  const [error, setError] = useState<string>();
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <>
      {pending.length > 0 && (
        <ul className="mt-2 space-y-2" aria-label="送信中のコメント">
          {pending.map((comment) => (
            <li
              key={comment.key}
              className="rounded border border-zinc-200 p-2 opacity-50"
            >
              <p className="text-sm text-zinc-600">{userName}（送信中）</p>
              <p className="whitespace-pre-wrap">{comment.body}</p>
            </li>
          ))}
        </ul>
      )}
      <form
        ref={formRef}
        action={async (formData) => {
          const body = String(formData.get("body") ?? "");
          setError(undefined);
          if (!body.trim()) {
            setError("コメントを入れてください");
            return;
          }
          // transition の中では useState の更新は終わるまで反映されないが、
          // useOptimistic と DOM の操作（reset）はすぐに効く
          formRef.current?.reset();
          addPending({ key: crypto.randomUUID(), body });
          const result = await postComment(taskId, body);
          if (result.error) {
            setError(result.error);
            // 失敗したら、打った文を入力欄に戻す（送信中のコメントは transition が終わると消える）
            const field = formRef.current?.elements.namedItem("body");
            if (field instanceof HTMLTextAreaElement && !field.value) {
              field.value = body;
            }
          }
        }}
        className="mt-3 flex flex-col gap-2"
      >
        <label className="flex flex-col gap-1 text-sm">
          コメント
          <textarea
            name="body"
            required
            rows={3}
            className="rounded border border-zinc-300 px-2 py-1"
          />
        </label>
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
        <button
          type="submit"
          className="self-start rounded bg-zinc-900 px-3 py-1 text-white"
        >
          投稿
        </button>
      </form>
    </>
  );
}
