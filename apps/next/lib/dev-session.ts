import { apiUrl } from "./api";

// #6 でログインを作るまでの仮の仕組み。#6 でこのファイルごと消す
const seedUser = { email: "aoi@example.com", password: "password1234" };
const appOrigin = "http://localhost:3001";

export async function devSessionCookie(): Promise<string> {
  const res = await fetch(`${apiUrl()}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: appOrigin },
    body: JSON.stringify(seedUser),
  });
  if (!res.ok) {
    throw new Error(`シードのユーザーでログインできませんでした（${res.status}）`);
  }
  return res.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}
