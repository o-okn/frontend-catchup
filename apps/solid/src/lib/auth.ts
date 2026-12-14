import { action, query } from "@solidjs/router";
import { requireUser, signIn, signOut } from "./server/session";

// ログイン中のユーザー。いなければログイン画面へ飛ばす（path はログイン後に戻す先）
export const getUser = query(async (path: string) => {
  "use server";
  return await requireUser(path);
}, "user");

export const login = action(async (formData: FormData) => {
  "use server";
  return await signIn(formData);
}, "login");

export const logout = action(async () => {
  "use server";
  return await signOut();
}, "logout");
