import { Form, data, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/login";
import { apiUrl } from "~/lib/api.server";
import { safeRedirect } from "~/lib/redirect";
import { browserOrigin, setCookieHeaders } from "~/lib/session.server";

export function meta({}: Route.MetaArgs) {
  return [{ title: "ログイン（React Router）" }];
}

export function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  return { redirectTo: safeRedirect(url.searchParams.get("redirect")) };
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const email = String(form.get("email") ?? "");
  const password = String(form.get("password") ?? "");
  const res = await fetch(`${apiUrl()}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...browserOrigin(request) },
    body: JSON.stringify({ email, password }),
  });
  if (res.status === 401) {
    return data(
      { error: "メールアドレスかパスワードが違います" },
      { status: 401 },
    );
  }
  if (!res.ok) {
    return data(
      { error: `ログインできませんでした（${res.status}）` },
      { status: res.status },
    );
  }
  // API の Set-Cookie をそのまま redirect の応答に載せる
  return redirect(safeRedirect(form.get("redirect")), {
    headers: setCookieHeaders(res),
  });
}

export default function Login({ loaderData, actionData }: Route.ComponentProps) {
  const navigation = useNavigation();
  const pending = navigation.state !== "idle";
  return (
    <main className="mx-auto w-full max-w-sm p-8">
      <h1 className="mb-4 text-2xl font-bold">ログイン</h1>
      <Form method="post" className="flex flex-col gap-3">
        <input type="hidden" name="redirect" value={loaderData.redirectTo} />
        <label className="flex flex-col gap-1">
          メールアドレス
          <input
            type="email"
            name="email"
            required
            autoComplete="username"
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
        {actionData?.error && <p role="alert">{actionData.error}</p>}
        <button
          type="submit"
          disabled={pending}
          className="rounded bg-zinc-900 px-3 py-1 text-white disabled:opacity-50"
        >
          {pending ? "ログイン中…" : "ログイン"}
        </button>
      </Form>
    </main>
  );
}
