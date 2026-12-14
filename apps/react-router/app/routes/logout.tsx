import { redirect } from "react-router";
import type { Route } from "./+types/logout";
import { apiUrl } from "~/lib/api.server";
import {
  browserOrigin,
  requestCookie,
  setCookieHeaders,
} from "~/lib/session.server";

// 画面のないルート。フォームの POST を受けて、API でログアウトしてログイン画面へ
export async function action({ request }: Route.ActionArgs) {
  const res = await fetch(`${apiUrl()}/api/auth/sign-out`, {
    method: "POST",
    headers: { cookie: requestCookie(request), ...browserOrigin(request) },
  });
  if (!res.ok) {
    throw new Error(`ログアウトできませんでした（${res.status}）`);
  }
  return redirect("/login", { headers: setCookieHeaders(res) });
}

// GET で来たら（URL を直接開いたなど）トップへ
export function loader() {
  return redirect("/");
}
