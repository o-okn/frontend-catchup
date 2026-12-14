import { redirect } from "react-router";
import { apiUrl } from "./api.server";

export type User = { id: string; name: string; email: string };

// ブラウザから来たリクエストの Cookie ヘッダーを、そのまま API に転送する
export function requestCookie(request: Request): string {
  return request.headers.get("cookie") ?? "";
}

// Better Auth は Origin を確かめる。ブラウザがフォームの POST に付けた Origin をそのまま渡し、
// 許可するかは API（WEB_ORIGINS）に決めさせる
export function browserOrigin(request: Request): Record<string, string> {
  const origin = request.headers.get("origin");
  return origin ? { Origin: origin } : {};
}

// 戻り先を付けたログイン画面への redirect
export function redirectToLogin(request: Request): Response {
  const url = new URL(request.url);
  const params = new URLSearchParams({ redirect: url.pathname + url.search });
  return redirect(`/login?${params}`);
}

// ログイン中のユーザー。いなければ null
export async function getUser(request: Request): Promise<User | null> {
  const res = await fetch(`${apiUrl()}/api/auth/get-session`, {
    headers: { cookie: requestCookie(request) },
  });
  if (!res.ok) {
    throw new Error(`ログインの状態を確かめられませんでした（${res.status}）`);
  }
  const body = (await res.json()) as { user: User } | null;
  if (!body) return null;
  const { id, name, email } = body.user;
  return { id, name, email };
}

// ログイン必須の loader の先頭で呼ぶ。いなければ redirect を投げる
export async function requireUser(request: Request): Promise<User> {
  const user = await getUser(request);
  if (!user) {
    throw redirectToLogin(request);
  }
  return user;
}

// API の Set-Cookie を、ブラウザへの応答のヘッダーに書き写す
export function setCookieHeaders(res: Response): Headers {
  const headers = new Headers();
  for (const cookie of res.headers.getSetCookie()) {
    headers.append("Set-Cookie", cookie);
  }
  return headers;
}
