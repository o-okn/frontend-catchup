import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// getRequestEvent はリクエストの文脈（SolidStart のサーバー）でしか値を返さないので差し替える
const request = vi.hoisted(() => ({
  headers: {} as Record<string, string>,
  setCookie: [] as string[]
}));
vi.mock("solid-js/web", async importOriginal => ({
  ...(await importOriginal<typeof import("solid-js/web")>()),
  getRequestEvent: () => ({
    request: new Request("http://localhost:3005/_server", { headers: request.headers }),
    response: {
      headers: {
        append: (_name: string, value: string) => request.setCookie.push(value)
      }
    }
  })
}));

const { requireUser, signIn, signOut } = await import("./session");

const sessionCookie = "better-auth.session_token=abc.def; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax";
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  request.headers = {};
  request.setCookie = [];
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

const thrown = async (promise: Promise<unknown>): Promise<Response> => {
  try {
    await promise;
  } catch (error) {
    if (error instanceof Response) return error;
    throw error;
  }
  throw new Error("redirect が投げられなかった");
};

describe("requireUser", () => {
  it("ログインしていなければ、戻り先を付けてログイン画面へ飛ばす", async () => {
    fetchMock.mockResolvedValue(Response.json(null));

    const res = await thrown(requireUser("/?page=2"));

    expect(res.headers.get("Location")).toBe("/login?redirect=%2F%3Fpage%3D2");
  });

  it("ブラウザの Cookie を API に渡し、ユーザーを返す", async () => {
    request.headers.cookie = "better-auth.session_token=abc.def";
    fetchMock.mockResolvedValue(
      Response.json({ user: { id: "user-aoi", name: "佐藤 葵", email: "aoi@example.com", image: null } })
    );

    const user = await requireUser("/");

    expect(user).toEqual({ id: "user-aoi", name: "佐藤 葵", email: "aoi@example.com" });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("http://localhost:8787/api/auth/get-session");
    expect(init?.headers).toEqual({ cookie: "better-auth.session_token=abc.def" });
  });
});

describe("signIn", () => {
  it("ログインできたら Set-Cookie を書き写し、戻り先へ飛ばす", async () => {
    request.headers.origin = "http://localhost:3005";
    fetchMock.mockResolvedValue(
      new Response("{}", { status: 200, headers: [["Set-Cookie", sessionCookie]] })
    );

    const res = await thrown(
      signIn(form({ email: "aoi@example.com", password: "password1234", redirect: "/?page=2" }))
    );

    expect(res.headers.get("Location")).toBe("/?page=2");
    expect(request.setCookie).toEqual([sessionCookie]);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("http://localhost:8787/api/auth/sign-in/email");
    expect(init?.headers).toMatchObject({ Origin: "http://localhost:3005" });
    expect(JSON.parse(String(init?.body))).toEqual({ email: "aoi@example.com", password: "password1234" });
  });

  it("パスワードが違えば、エラーを返す", async () => {
    fetchMock.mockResolvedValue(Response.json({ code: "INVALID_EMAIL_OR_PASSWORD" }, { status: 401 }));

    const result = await signIn(form({ email: "aoi@example.com", password: "wrong", redirect: "/" }));

    expect(result.message).toBe("メールアドレスかパスワードが違います");
    expect(request.setCookie).toEqual([]);
  });

  it("外のサイトへは戻さない", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));

    const res = await thrown(
      signIn(form({ email: "aoi@example.com", password: "password1234", redirect: "//evil.example.com" }))
    );

    expect(res.headers.get("Location")).toBe("/");
  });
});

describe("signOut", () => {
  it("Cookie と Origin を付けてログアウトし、Cookie を消す Set-Cookie を書き写してログイン画面へ", async () => {
    request.headers.cookie = "better-auth.session_token=abc.def";
    request.headers.origin = "http://localhost:3005";
    const cleared = "better-auth.session_token=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax";
    fetchMock.mockResolvedValue(new Response("{}", { status: 200, headers: [["Set-Cookie", cleared]] }));

    const res = await thrown(signOut());

    expect(res.headers.get("Location")).toBe("/login");
    expect(request.setCookie).toEqual([cleared]);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("http://localhost:8787/api/auth/sign-out");
    expect(init?.headers).toMatchObject({
      cookie: "better-auth.session_token=abc.def",
      Origin: "http://localhost:3005"
    });
  });
});
