// サーバーだけで使う（"use server" の関数の中から呼ぶ）。ブラウザ向けのコードから import しない
import { redirect } from "@solidjs/router";
import { getRequestEvent } from "solid-js/web";
import { safeRedirect } from "../safe-redirect";

export type User = { id: string; name: string; email: string };

export const apiUrl = () => process.env.API_URL ?? "http://localhost:8787";

// いま処理しているリクエスト。@solidjs/start/http の getRequestHeader ではなくこちらを使う。
// action の後に飛び先のデータも同じ応答で返す（single flight）とき、SolidStart は
// action が書いた Set-Cookie を反映したリクエストに差し替えるが、それが見えるのはこちらだけ
const event = () => {
  const current = getRequestEvent();
  if (!current) throw new Error("サーバーのリクエストの外で呼ばれました");
  return current;
};

// ブラウザから来たリクエストの Cookie ヘッダーだけを API に渡す
export const requestCookie = () => event().request.headers.get("cookie") ?? "";

// /api/auth/* への POST には Origin が要る。ブラウザが付けてきたものをそのまま渡し、
// 許可するかは API（WEB_ORIGINS）に決めさせる
export const requestOrigin = (): Record<string, string> => {
  const origin = event().request.headers.get("origin");
  return origin ? { Origin: origin } : {};
};

// API の Set-Cookie を、ブラウザへの応答に書き写す
const copySetCookie = (res: Response) => {
  const { headers } = event().response;
  for (const cookie of res.headers.getSetCookie()) headers.append("set-cookie", cookie);
};

export const loginUrl = (path: string) => `/login?redirect=${encodeURIComponent(path)}`;

export async function fetchUser(): Promise<User | null> {
  const res = await fetch(new URL("/api/auth/get-session", apiUrl()), {
    headers: { cookie: requestCookie() }
  });
  if (!res.ok) throw new Error(`ログインの状態を確かめられませんでした（${res.status}）`);
  const body = (await res.json()) as { user: User } | null;
  if (!body) return null;
  const { id, name, email } = body.user;
  return { id, name, email };
}

// ログインしていなければ、戻り先（path）を付けてログイン画面へ
export async function requireUser(path: string): Promise<User> {
  const user = await fetchUser();
  if (!user) throw redirect(loginUrl(path));
  return user;
}

export async function signIn(formData: FormData): Promise<Error> {
  const email = formData.get("email");
  const password = formData.get("password");
  if (typeof email !== "string" || typeof password !== "string") {
    return new Error("メールアドレスとパスワードを入れてください");
  }
  const res = await fetch(new URL("/api/auth/sign-in/email", apiUrl()), {
    method: "POST",
    headers: { "Content-Type": "application/json", ...requestOrigin() },
    body: JSON.stringify({ email, password })
  });
  if (res.status === 401) return new Error("メールアドレスかパスワードが違います");
  if (!res.ok) return new Error(`ログインできませんでした（${res.status}）`);
    copySetCookie(res);
  throw redirect(safeRedirect(formData.get("redirect")), { revalidate: "user" });
}

export async function signOut(): Promise<never> {
  const res = await fetch(new URL("/api/auth/sign-out", apiUrl()), {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie: requestCookie(), ...requestOrigin() },
    body: "{}"
  });
  if (!res.ok) throw new Error(`ログアウトできませんでした（${res.status}）`);
  copySetCookie(res);
  throw redirect("/login", { revalidate: "user" });
}
