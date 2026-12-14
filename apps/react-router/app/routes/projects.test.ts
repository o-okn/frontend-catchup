import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { loader as projectLoader, shouldRevalidate } from "./project";
import { loader as tasksLoader } from "./project-tasks";
import { loader as taskLoader } from "./task";

// loader は Request と params を受けるただの関数なので、そのまま呼べる
// 使わない引数（context など）は省く。3 つの loader で引数の型が違うので never にする
const args = (url: string, params: Record<string, string>) =>
  ({ request: new Request(url), params }) as never;

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

const json = (body: unknown, status = 200) =>
  Response.json(body, { status });

// loader が投げた data() は、status と data を持つ値として届く
async function thrown(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error as { data?: unknown; init?: { status?: number } } & Response;
  }
  throw new Error("投げなかった");
}

test("ID が数でなければ、API を呼ばずに 404", async () => {
  const error = await thrown(
    projectLoader(args("http://localhost:3003/projects/abc", { projectId: "abc" })),
  );
  expect(error.init?.status).toBe(404);
  expect(fetchMock).not.toHaveBeenCalled();
});

test("API の 403（メンバーでない）は 404 にする", async () => {
  fetchMock.mockResolvedValue(json({}, 403));
  const error = await thrown(
    projectLoader(args("http://localhost:3003/projects/2", { projectId: "2" })),
  );
  expect(error).toMatchObject({
    data: "プロジェクトが見つかりません",
    init: { status: 404 },
  });
});

test("API の 503 はそのステータスで投げる（ErrorBoundary が受ける）", async () => {
  fetchMock.mockResolvedValue(json({}, 503));
  const error = await thrown(
    tasksLoader(args("http://localhost:3003/projects/1", { projectId: "1" })),
  );
  expect(error).toMatchObject({
    data: "タスクを読み込めませんでした（503）",
    init: { status: 503 },
  });
});

test("API の 401 はログイン画面へ", async () => {
  fetchMock.mockResolvedValue(json({}, 401));
  const error = await thrown(
    tasksLoader(args("http://localhost:3003/projects/1", { projectId: "1" })),
  );
  expect(error.headers.get("location")).toBe("/login?redirect=%2Fprojects%2F1");
});

test("タスクとコメントを取る。別のプロジェクトのタスクなら 404", async () => {
  const task = { id: 7, projectId: 1, title: "お知らせ" };
  fetchMock.mockImplementation(async (input) =>
    String(input).endsWith("/comments")
      ? json({ items: [] })
      : json(task),
  );
  expect(
    await taskLoader(
      args("http://localhost:3003/projects/1/tasks/7", {
        projectId: "1",
        taskId: "7",
      }),
    ),
  ).toEqual({ task, comments: [] });

  const error = await thrown(
    taskLoader(
      args("http://localhost:3003/projects/2/tasks/7", {
        projectId: "2",
        taskId: "7",
      }),
    ),
  );
  expect(error.init?.status).toBe(404);
});

test("URL の検索パラメータを API のクエリにし、リクエストの signal を渡す", async () => {
  fetchMock.mockResolvedValue(
    json({ items: [], page: 2, perPage: 10, total: 0, totalPages: 0 }),
  );
  const request = new Request(
    "http://localhost:3003/projects/1?status=todo&sort=nope&page=2",
  );
  const result = await tasksLoader({ request, params: { projectId: "1" } } as never);
  expect(result.query).toEqual({ status: "todo", page: 2 });
  const [input, init] = fetchMock.mock.calls[0];
  const url = new URL(String(input));
  expect(Object.fromEntries(url.searchParams)).toEqual({
    status: "todo",
    page: "2",
    perPage: "10",
  });
  expect(init?.signal).toBe(request.signal);
});

test("同じプロジェクトの中の GET の遷移では、プロジェクトの loader を動かさない", () => {
  const args = (from: string, to: string, formMethod?: "GET" | "POST") =>
    ({
      currentUrl: new URL(from, "http://localhost:3003"),
      nextUrl: new URL(to, "http://localhost:3003"),
      currentParams: { projectId: from.split("/")[2]?.split("?")[0] },
      nextParams: { projectId: to.split("/")[2]?.split("?")[0] },
      formMethod,
      defaultShouldRevalidate: true,
    }) as never;
  expect(shouldRevalidate(args("/projects/1", "/projects/1?status=todo"))).toBe(false);
  expect(shouldRevalidate(args("/projects/1", "/projects/1/tasks/7"))).toBe(false);
  // 別のプロジェクト、「もう一度」（同じ URL）、POST は既定どおり動かす
  expect(shouldRevalidate(args("/projects/1", "/projects/2"))).toBe(true);
  expect(shouldRevalidate(args("/projects/1", "/projects/1"))).toBe(true);
  expect(shouldRevalidate(args("/projects/1", "/projects/1/tasks/7", "POST"))).toBe(true);
});
