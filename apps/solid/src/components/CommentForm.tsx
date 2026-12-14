import { useSubmissions } from "@solidjs/router";
import { createEffect, For, on, Show } from "solid-js";
import { formText, textContent, type FormFailure } from "~/lib/task-form";
import { postComment } from "~/lib/tasks";

// コメントの投稿。送っている間は、送信中の submission の本文を一覧の下に薄く出す。
// 確定したコメントは、action の後にルーターが読み直す getComments の結果（CommentList）に入る
export default function CommentForm(props: { taskId: number; userName: string }) {
  let form: HTMLFormElement | undefined;
  const submissions = useSubmissions(
    postComment,
    ([input]) => formText(input, "taskId") === String(props.taskId)
  );
  const latest = () => submissions[submissions.length - 1];
  const sending = () => [...submissions].filter(submission => submission.pending);
  const failure = (): FormFailure | undefined => {
    const current = latest();
    const result = current?.result;
    return current && !current.pending && result && result.ok === false ? result : undefined;
  };
  // 失敗したら、送った文を入力欄に戻す（JS なしで戻ってきたときも、サーバーの描画でここから入る）
  const failedBody = () => {
    const current = latest();
    return failure() && current ? formText(current.input[0], "body") : "";
  };

  // 送り始めたら入力を空にする。フォームの onSubmit で空にすると、ルーターが読む前に中身まで空になる。
  // 前の失敗の submission も消す（成功した submission はルーターが消すので、残しておくと前の失敗がまた最新に見える）
  createEffect(
    on(
      () => submissions.length,
      (count, previous) => {
        if (previous === undefined || count <= previous) return;
        form?.reset();
        for (const old of [...submissions].slice(0, -1)) if (!old.pending) old.clear();
      }
    )
  );

  return (
    <>
      <Show when={sending().length > 0}>
        <ul class="mt-2 space-y-2" aria-label="送信中のコメント">
          <For each={sending()}>
            {submission => (
              <li class="rounded border p-2 opacity-50">
                <p class="text-sm text-gray-600">{props.userName}（送信中）</p>
                <p class="whitespace-pre-wrap">{formText(submission.input[0], "body")}</p>
              </li>
            )}
          </For>
        </ul>
      </Show>
      <form ref={form} action={postComment} method="post" class="mt-3 flex flex-col gap-2">
        <input type="hidden" name="taskId" value={props.taskId} />
        <label class="flex flex-col gap-1 text-sm">
          コメント
          <textarea
            name="body"
            required
            rows={3}
            // textContent はサーバーの HTML 用（TaskForm と同じく、中身があるときだけ）
            value={failedBody()}
            {...textContent(failedBody())}
            class="rounded border px-2 py-1"
          />
        </label>
        <Show when={failure()}>
          {failure => (
            <p role="alert" class="text-red-700">
              {failure().fieldErrors.body
                ? `コメントを確かめてください（${failure().fieldErrors.body}）`
                : failure().message}
            </p>
          )}
        </Show>
        <button
          type="submit"
          disabled={submissions.pending}
          class="self-start rounded bg-blue-600 px-3 py-1 text-white disabled:opacity-50"
        >
          {submissions.pending ? "投稿中…" : "投稿"}
        </button>
      </form>
    </>
  );
}
