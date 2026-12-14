import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { RouterContextProvider } from "react-router";
import { userContext } from "~/context";
import { middleware } from "./authed";
import { action as loginAction } from "./login";
import { action as logoutAction } from "./logout";
import { loader as homeLoader } from "./home";

// loader・action は Request を受けて Response（か値）を返すただの関数なので、そのまま呼べる。
// 使わない引数（params・context など）は省く
type Args = Parameters<typeof homeLoader>[0];
const args = (request: Request) => ({ request }) as Args;

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

async function thrown(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("投げなかった");
}

// レイアウト（routes/authed.tsx）の middleware を呼ぶ。使わない引数（params など）は省く
async function runAuthMiddleware(request: Request) {
  const context = new RouterContextProvider();
  const [auth] = middleware;
  await auth({ request, context } as never, async () => new Response());
  return context;
}

test("未ログインなら、middleware が元の URL を redirect に付けてログイン画面へ", async () => {
  fetchMock.mockResolvedValue(Response.json(null));
  const res = await thrown(
    runAuthMiddleware(new Request("http://localhost:3003/projects/1?page=2")),
  );
  expect(res).toBeInstanceOf(Response);
  const location = (res as Response).headers.get("location");
  expect(location).toBe("/login?redirect=%2Fprojects%2F1%3Fpage%3D2");
});

test("ログイン中なら、middleware がユーザーを context に入れる", async () => {
  const user = { id: "user-aoi", name: "佐藤 葵", email: "aoi@example.com" };
  fetchMock.mockResolvedValue(
    Response.json({ session: { token: "secret" }, user }),
  );
  const context = await runAuthMiddleware(
    new Request("http://localhost:3003/", {
      headers: { cookie: "better-auth.session_token=abc.def" },
    }),
  );
  expect(context.get(userContext)).toEqual(user);
});

test("一覧の loader は Cookie を転送して API を呼ぶ", async () => {
  fetchMock.mockResolvedValue(Response.json({ items: [] }));
  const request = new Request("http://localhost:3003/", {
    headers: { cookie: "better-auth.session_token=abc.def" },
  });
  expect(await homeLoader(args(request))).toEqual({ projects: [] });
  const [, init] = fetchMock.mock.calls[0];
  expect(new Headers(init?.headers).get("cookie")).toBe(
    "better-auth.session_token=abc.def",
  );
});

function loginRequest(values: Record<string, string>) {
  return new Request("http://localhost:3003/login", {
    method: "POST",
    headers: { origin: "http://localhost:3003" },
    body: new URLSearchParams(values),
  });
}

test("ログインできる: API の Set-Cookie を載せて元のページへ戻す", async () => {
  const setCookie =
    "better-auth.session_token=abc.def; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax";
  fetchMock.mockResolvedValue(
    new Response("{}", { headers: { "set-cookie": setCookie } }),
  );
  const res = (await loginAction(
    args(
      loginRequest({
        email: "aoi@example.com",
        password: "password1234",
        redirect: "/?page=2",
      }),
    ),
  )) as Response;
  expect(res.status).toBe(302);
  expect(res.headers.get("location")).toBe("/?page=2");
  expect(res.headers.getSetCookie()).toEqual([setCookie]);

  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe("http://localhost:8787/api/auth/sign-in/email");
  expect(new Headers(init?.headers).get("origin")).toBe("http://localhost:3003");
});

test("パスワードが違えば 401 とエラーを返す", async () => {
  fetchMock.mockResolvedValue(new Response("{}", { status: 401 }));
  const result = await loginAction(
    args(loginRequest({ email: "aoi@example.com", password: "wrong" })),
  );
  expect(result).toMatchObject({
    data: { error: "メールアドレスかパスワードが違います" },
    init: { status: 401 },
  });
});

test("外のサイトには戻さない", async () => {
  fetchMock.mockResolvedValue(new Response("{}"));
  const res = (await loginAction(
    args(
      loginRequest({
        email: "a",
        password: "b",
        redirect: "https://evil.example.com",
      }),
    ),
  )) as Response;
  expect(res.headers.get("location")).toBe("/");
});

test("ログアウトできる: Cookie と Origin を付けて API を呼び、Cookie を消してログイン画面へ", async () => {
  const setCookie = "better-auth.session_token=; Max-Age=0; Path=/; HttpOnly";
  fetchMock.mockResolvedValue(
    new Response("{}", { headers: { "set-cookie": setCookie } }),
  );
  const request = new Request("http://localhost:3003/logout", {
    method: "POST",
    headers: {
      cookie: "better-auth.session_token=abc.def",
      origin: "http://localhost:3003",
    },
  });
  const res = await logoutAction(args(request));
  expect(res.headers.get("location")).toBe("/login");
  expect(res.headers.getSetCookie()).toEqual([setCookie]);

  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe("http://localhost:8787/api/auth/sign-out");
  const sent = new Headers(init?.headers);
  expect(sent.get("cookie")).toBe("better-auth.session_token=abc.def");
  expect(sent.get("origin")).toBe("http://localhost:3003");
});
