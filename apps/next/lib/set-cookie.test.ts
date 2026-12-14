import { expect, test } from "vitest";
import { parseSetCookie } from "./set-cookie";

test("API の Set-Cookie を cookies().set() の形にする", () => {
  expect(
    parseSetCookie(
      "better-auth.session_token=abc.d%2Be%3D; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax",
    ),
  ).toEqual({
    name: "better-auth.session_token",
    value: "abc.d+e=",
    maxAge: 604800,
    path: "/",
    httpOnly: true,
    sameSite: "lax",
  });
});

test("ログアウトの Set-Cookie は Max-Age=0", () => {
  expect(
    parseSetCookie("better-auth.session_token=; Max-Age=0; Path=/; HttpOnly"),
  ).toMatchObject({ value: "", maxAge: 0 });
});
