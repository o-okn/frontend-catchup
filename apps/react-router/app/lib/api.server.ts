import { createClient } from "api/client";
import { data } from "react-router";
import { redirectToLogin } from "./session.server";

export const apiUrl = () => process.env.API_URL ?? "http://localhost:8787";

export const createServerClient = (cookie: string) =>
  createClient(apiUrl(), { headers: { cookie } });

// URL の `:projectId` などは文字列。正の整数でなければ、API を呼ばずに 404 にする
export function parseId(value: string | undefined): number {
  if (value === undefined || !/^[1-9]\d*$/.test(value)) {
    throw data("ページが見つかりません", { status: 404 });
  }
  return Number(value);
}

// API の失敗を、loader が投げる Response に変える。投げた Response は一番近い ErrorBoundary が受ける。
// 401 はログイン画面へ、404 と 403（メンバーでない）は 404 に、それ以外はそのステータスのまま
export function apiFailure(
  request: Request,
  res: { status: number },
  what: string,
): never {
  if (res.status === 401) throw redirectToLogin(request);
  if (res.status === 404 || res.status === 403) {
    throw data(`${what}が見つかりません`, { status: 404 });
  }
  throw data(`${what}を読み込めませんでした（${res.status}）`, {
    status: res.status,
  });
}
