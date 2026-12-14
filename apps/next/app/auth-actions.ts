"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { apiUrl } from "@/lib/api";
import { safeRedirect } from "@/lib/redirect";
import { copySetCookie, requestCookie } from "@/lib/session";

export type LoginState = { error?: string; email?: string };

// Better Auth は Origin を確かめる。ブラウザが Server Action の POST に付けた Origin
// （Next.js が Host と同じかを確かめ済み）を API にそのまま渡す
async function browserOrigin(): Promise<Record<string, string>> {
  const origin = (await headers()).get("origin");
  return origin ? { Origin: origin } : {};
}

export async function login(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const res = await fetch(`${apiUrl()}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await browserOrigin()) },
    body: JSON.stringify({ email, password }),
  });
  if (res.status === 401) {
    return { error: "メールアドレスかパスワードが違います", email };
  }
  if (!res.ok) {
    return { error: `ログインできませんでした（${res.status}）`, email };
  }
  await copySetCookie(res);
  redirect(safeRedirect(formData.get("redirect")));
}

export async function logout(): Promise<void> {
  const res = await fetch(`${apiUrl()}/api/auth/sign-out`, {
    method: "POST",
    headers: { cookie: await requestCookie(), ...(await browserOrigin()) },
  });
  if (!res.ok) {
    throw new Error(`ログアウトできませんでした（${res.status}）`);
  }
  await copySetCookie(res);
  redirect("/login");
}
