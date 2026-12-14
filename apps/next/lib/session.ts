import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { apiUrl } from "./api";
import { parseSetCookie } from "./set-cookie";

export type User = { id: string; name: string; email: string };

// ブラウザから来たリクエストの Cookie ヘッダーを、そのまま API に転送する
export async function requestCookie(): Promise<string> {
  return (await headers()).get("cookie") ?? "";
}

// ログイン中のユーザー。いなければログイン画面へ（proxy は Cookie があるかしか見ないので、
// 期限切れやログアウト済みの Cookie はここで弾く）
export const getCurrentUser = cache(async (): Promise<User> => {
  const res = await fetch(`${apiUrl()}/api/auth/get-session`, {
    headers: { cookie: await requestCookie() },
  });
  if (!res.ok) {
    throw new Error(`ログインの状態を確かめられませんでした（${res.status}）`);
  }
  const body = (await res.json()) as { user: User } | null;
  if (!body) {
    redirect("/login");
  }
  const { id, name, email } = body.user;
  return { id, name, email };
});

// API の `Set-Cookie` をブラウザへの応答に書き写す（Server Action の中でだけ使える）
export async function copySetCookie(res: Response): Promise<void> {
  const store = await cookies();
  for (const header of res.headers.getSetCookie()) {
    store.set(parseSetCookie(header));
  }
}
