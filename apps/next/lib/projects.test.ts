import { afterEach, beforeEach, expect, test, vi } from "vitest";

const requestHeaders = new Headers();
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));

// 本物の redirect()・notFound() は特別なエラーを投げて描画を止める。テストではどちらかだけを見る
class Interrupt extends Error {}
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Interrupt(`redirect ${url}`);
  },
  notFound: () => {
    throw new Interrupt("notFound");
  },
}));

const { getProject, getTask, getTasks, parseId } = await import("./projects");

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  requestHeaders.set("cookie", "better-auth.session_token=abc.def");
});
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

const json = (body: unknown, status = 200) =>
  Response.json(body, { status });

test("URL の ID は正の整数だけを受ける", () => {
  expect(parseId("12")).toBe(12);
  for (const bad of ["0", "-1", "1.5", "abc", "01", ""]) {
    expect(parseId(bad)).toBeNull();
  }
});

test("Cookie を転送してプロジェクトを取る", async () => {
  fetchMock.mockResolvedValue(json({ id: 1, name: "社内ポータル" }));
  expect(await getProject(1)).toMatchObject({ id: 1 });
  const [input, init] = fetchMock.mock.calls[0];
  expect(String(input)).toBe("http://localhost:8787/api/projects/1");
  expect(new Headers(init?.headers).get("cookie")).toBe(
    "better-auth.session_token=abc.def",
  );
});

test("404 と 403 は notFound()", async () => {
  fetchMock.mockResolvedValueOnce(json({}, 404));
  await expect(getTask(999)).rejects.toThrow("notFound");
  fetchMock.mockResolvedValueOnce(json({}, 403));
  await expect(getTasks(2)).rejects.toThrow("notFound");
});

test("401 はログイン画面へ", async () => {
  fetchMock.mockResolvedValue(json({}, 401));
  await expect(getTask(1)).rejects.toThrow("redirect /login");
});

test("それ以外の失敗は例外（error.tsx が受ける）", async () => {
  fetchMock.mockResolvedValue(json({}, 503));
  await expect(getTasks(1)).rejects.toThrow(
    "タスクを読み込めませんでした（503）",
  );
});

test("絞り込みをクエリにして API に渡す", async () => {
  fetchMock.mockResolvedValue(
    json({ items: [], page: 2, perPage: 10, total: 0, totalPages: 0 }),
  );
  await getTasks(1, { status: "todo", q: "画面", page: 2 });
  const url = new URL(String(fetchMock.mock.calls[0][0]));
  expect(url.pathname).toBe("/api/projects/1/tasks");
  expect(Object.fromEntries(url.searchParams)).toEqual({
    status: "todo",
    q: "画面",
    page: "2",
    perPage: "10",
  });
});
