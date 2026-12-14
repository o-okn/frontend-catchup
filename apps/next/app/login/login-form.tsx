"use client";

import { useActionState } from "react";
import { login, type LoginState } from "../auth-actions";

export function LoginForm({ redirectTo }: { redirectTo: string }) {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(
    login,
    {},
  );
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="redirect" value={redirectTo} />
      <label className="flex flex-col gap-1">
        メールアドレス
        <input
          type="email"
          name="email"
          required
          autoComplete="username"
          defaultValue={state.email}
          className="rounded border border-zinc-300 px-2 py-1"
        />
      </label>
      <label className="flex flex-col gap-1">
        パスワード
        <input
          type="password"
          name="password"
          required
          autoComplete="current-password"
          className="rounded border border-zinc-300 px-2 py-1"
        />
      </label>
      {state.error && <p role="alert">{state.error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="rounded bg-zinc-900 px-3 py-1 text-white disabled:opacity-50"
      >
        {pending ? "ログイン中…" : "ログイン"}
      </button>
    </form>
  );
}
