import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// サーバーのリクエストの外で呼ぶので、Cookie と API の URL を差し替える
vi.mock("./server/session", () => ({
  apiUrl: () => "http://localhost:8787",
  requestCookie: () => "better-auth.session_token=abc.def"
}));

const { getProject, getTask, getTasks } = await import("./projects");

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

const errorBody = (code: string, message: string) => ({ error: { code, message } });

// query はキーと引数で結果を覚えるので、テストごとに別の ID で呼ぶ
describe("API の失敗の振り分け", () => {
  it("成功したら本文を返す。Cookie を API に渡す", async () => {
    fetchMock.mockResolvedValue(Response.json({ id: 1, name: "Web サイトのリニューアル" }));

    expect(await getProject(1)).toMatchObject({ id: 1, name: "Web サイトのリニューアル" });
    const request = new Request(fetchMock.mock.calls[0]![0], fetchMock.mock.calls[0]![1]);
    expect(request.url).toBe("http://localhost:8787/api/projects/1");
    expect(request.headers.get("cookie")).toBe("better-auth.session_token=abc.def");
  });

  it("404 は null（画面が「見つかりません」を出す）", async () => {
    fetchMock.mockResolvedValue(Response.json(errorBody("not_found", "ない"), { status: 404 }));

    expect(await getProject(999)).toBeNull();
  });

  it("403（メンバーでない）も null にして、404 と同じに見せる", async () => {
    fetchMock.mockResolvedValue(Response.json(errorBody("forbidden", "メンバーでない"), { status: 403 }));

    expect(await getProject(2)).toBeNull();
  });

  it("503 は API のメッセージで例外にする（<ErrorBoundary> が受ける）", async () => {
    fetchMock.mockResolvedValue(
      Response.json(errorBody("simulated_failure", "意図的な失敗です"), { status: 503 })
    );

    await expect(getTask(3)).rejects.toThrow("意図的な失敗です");
  });
});

describe("getTasks", () => {
  it("絞り込みの条件を確かめ直して API のクエリにする（1 ページ 10 件）", async () => {
    fetchMock.mockResolvedValue(Response.json({ items: [], page: 2, perPage: 10, total: 0, totalPages: 0 }));

    // ブラウザから届く引数は型どおりとは限らない（知らない並べ替えは捨てる）
    await getTasks(1, { status: "doing", q: "お知らせ", page: 2, sort: "id" as never });

    const url = new URL(new Request(fetchMock.mock.calls[0]![0], fetchMock.mock.calls[0]![1]).url);
    expect(url.pathname).toBe("/api/projects/1/tasks");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      status: "doing",
      q: "お知らせ",
      page: "2",
      perPage: "10"
    });
  });
});
