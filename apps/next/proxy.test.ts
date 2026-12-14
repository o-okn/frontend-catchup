import { NextRequest } from "next/server";
import { expect, test } from "vitest";
import { proxy } from "./proxy";

test("Cookie がなければログイン画面へ、元のパスを redirect に付けて飛ばす", () => {
  const res = proxy(new NextRequest("http://localhost:3001/?page=2"));
  expect(res.status).toBe(307);
  const location = new URL(res.headers.get("location")!);
  expect(location.pathname).toBe("/login");
  expect(location.searchParams.get("redirect")).toBe("/?page=2");
});

test("Cookie があれば通す", () => {
  const req = new NextRequest("http://localhost:3001/", {
    headers: { cookie: "better-auth.session_token=abc.def" },
  });
  const res = proxy(req);
  expect(res.headers.get("location")).toBeNull();
  expect(res.headers.get("x-middleware-next")).toBe("1");
});

test("ログイン画面そのものは Cookie がなくても通す", () => {
  const res = proxy(new NextRequest("http://localhost:3001/login"));
  expect(res.headers.get("location")).toBeNull();
});

test("実験のページ（/lab/...）は Cookie がなくても通す", () => {
  const res = proxy(new NextRequest("http://localhost:3001/lab/reactivity"));
  expect(res.headers.get("location")).toBeNull();
});
