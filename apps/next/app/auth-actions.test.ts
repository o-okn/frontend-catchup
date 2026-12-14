import { afterEach, beforeEach, expect, test, vi } from "vitest";

const requestHeaders = new Headers();
const setCookie = vi.fn();

vi.mock("next/headers", () => ({
  headers: async () => requestHeaders,
  cookies: async () => ({ set: setCookie }),
}));

// 本物の redirect() は特別なエラーを投げて描画を止める。テストでは行き先だけを見る
class Redirect extends Error {
  constructor(public url: string) {
    super(`redirect ${url}`);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Redirect(url);
  },
}));

const { login, logout } = await import("./auth-actions");

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  requestHeaders.set("origin", "http://localhost:3001");
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  setCookie.mockReset();
  for (const key of [...requestHeaders.keys()]) requestHeaders.delete(key);
});

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

test("ログインできる: API の Cookie を書き写し、元のページへ戻す", async () => {
  fetchMock.mockResolvedValue(
    new Response("{}", {
      headers: {
        "set-cookie":
          "better-auth.session_token=abc.def; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax",
      },
    }),
  );
  await expect(
    login(
      {},
      form({
        email: "aoi@example.com",
        password: "password1234",
        redirect: "/?page=2",
      }),
    ),
  ).rejects.toEqual(new Redirect("/?page=2"));

  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe("http://localhost:8787/api/auth/sign-in/email");
  expect(new Headers(init?.headers).get("origin")).toBe(
    "http://localhost:3001",
  );
  expect(setCookie).toHaveBeenCalledWith(
    expect.objectContaining({
      name: "better-auth.session_token",
      value: "abc.def",
      httpOnly: true,
    }),
  );
});

test("パスワードが違えばエラーを返し、Cookie は付けない", async () => {
  fetchMock.mockResolvedValue(new Response("{}", { status: 401 }));
  const state = await login(
    {},
    form({ email: "aoi@example.com", password: "wrong" }),
  );
  expect(state).toEqual({
    error: "メールアドレスかパスワードが違います",
    email: "aoi@example.com",
  });
  expect(setCookie).not.toHaveBeenCalled();
});

test("外のサイトには戻さない", async () => {
  fetchMock.mockResolvedValue(new Response("{}"));
  await expect(
    login(
      {},
      form({ email: "a", password: "b", redirect: "https://evil.example.com" }),
    ),
  ).rejects.toEqual(new Redirect("/"));
});

test("ログアウトできる: Cookie と Origin を付けて API を呼び、Cookie を消してログイン画面へ", async () => {
  requestHeaders.set("cookie", "better-auth.session_token=abc.def");
  fetchMock.mockResolvedValue(
    new Response("{}", {
      headers: {
        "set-cookie": "better-auth.session_token=; Max-Age=0; Path=/; HttpOnly",
      },
    }),
  );
  await expect(logout()).rejects.toEqual(new Redirect("/login"));

  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe("http://localhost:8787/api/auth/sign-out");
  const sent = new Headers(init?.headers);
  expect(sent.get("cookie")).toBe("better-auth.session_token=abc.def");
  expect(sent.get("origin")).toBe("http://localhost:3001");
  expect(setCookie).toHaveBeenCalledWith(
    expect.objectContaining({ name: "better-auth.session_token", maxAge: 0 }),
  );
});
