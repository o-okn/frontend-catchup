import { useSearchParams, useSubmission } from "@solidjs/router";
import { Show } from "solid-js";
import { login } from "~/lib/auth";

export default function Login() {
  const [searchParams] = useSearchParams();
  const submission = useSubmission(login);
  const redirect = () => {
    const value = searchParams.redirect;
    return typeof value === "string" ? value : "/";
  };

  return (
    <main class="mx-auto max-w-sm p-6">
      <h1 class="mb-4 text-2xl font-bold">ログイン</h1>
      <form action={login} method="post" class="space-y-3">
        <input type="hidden" name="redirect" value={redirect()} />
        <label class="block">
          メールアドレス
          <input
            name="email"
            type="email"
            autocomplete="username"
            required
            class="mt-1 block w-full rounded border px-2 py-1"
          />
        </label>
        <label class="block">
          パスワード
          <input
            name="password"
            type="password"
            autocomplete="current-password"
            required
            class="mt-1 block w-full rounded border px-2 py-1"
          />
        </label>
        <Show when={submission.result ?? submission.error}>
          {error => (
            <p role="alert" class="text-red-600">
              {error() instanceof Error ? (error() as Error).message : "ログインできませんでした"}
            </p>
          )}
        </Show>
        <button
          type="submit"
          disabled={submission.pending}
          class="rounded bg-blue-600 px-3 py-1 text-white disabled:opacity-50"
        >
          {submission.pending ? "ログイン中…" : "ログイン"}
        </button>
      </form>
    </main>
  );
}
