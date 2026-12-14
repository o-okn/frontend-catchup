import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { action as taskAction } from "./task";
import { action as editAction } from "./task-edit";
import { action as newAction } from "./task-new";

// action は Request（フォームの POST）と params を受けるただの関数なので、そのまま呼べる。
// 使わない引数（context など）は省く。3 つの action で引数の型が違うので never にする
function post(path: string, values: Record<string, string>, params: Record<string, string>) {
  const body = new FormData();
  for (const [key, value] of Object.entries(values)) body.set(key, value);
  const request = new Request(`http://localhost:3003${path}`, {
    method: "POST",
    body,
    headers: {
      cookie: "better-auth.session_token=abc.def",
      origin: "http://localhost:3003",
    },
  });
  return { request, params } as never;
}

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

const json = (body: unknown, status = 200) =>
  Response.json(body, { status });

// action が返した data() は、data と init（status）を持つ値になる
type DataResult = { data: Record<string, unknown>; init?: { status?: number } };

const taskForm = {
  title: "お知らせを出す",
  body: "",
  status: "todo",
  priority: "medium",
  dueAt: "",
  assigneeId: "user-ren",
};

test("作成できる: Cookie と Origin を付けて POST し、作ったタスクの詳細へ redirect", async () => {
  fetchMock.mockResolvedValue(json({ id: 31, projectId: 1 }, 201));
  const res = (await newAction(
    post("/projects/1/tasks/new", taskForm, { projectId: "1" }),
  )) as Response;
  expect(res.status).toBe(302);
  expect(res.headers.get("location")).toBe("/projects/1/tasks/31");
  const [input, init] = fetchMock.mock.calls[0];
  expect(String(input)).toBe("http://localhost:8787/api/projects/1/tasks");
  const headers = new Headers(init?.headers);
  expect(headers.get("cookie")).toBe("better-auth.session_token=abc.def");
  expect(headers.get("origin")).toBe("http://localhost:3003");
  expect(JSON.parse(String(init?.body))).toMatchObject({
    dueAt: null,
    assigneeId: "user-ren",
  });
});

test("API の 422 は 422 のまま返す（2xx でないので loader は動き直さない）。送った値も返す", async () => {
  fetchMock.mockResolvedValue(
    json(
      {
        error: {
          code: "validation_failed",
          message: "リクエストの本文が不正です",
          issues: [{ path: "title", message: "Too small" }],
        },
      },
      422,
    ),
  );
  const result = (await editAction(
    post("/projects/1/tasks/2/edit", { ...taskForm, title: " " }, {
      projectId: "1",
      taskId: "2",
    }),
  )) as unknown as DataResult;
  expect(result.init?.status).toBe(422);
  expect(result.data).toMatchObject({
    ok: false,
    message: "入力を確かめてください",
    fieldErrors: { title: "Too small" },
    values: { title: " " },
  });
});

test("401 はログイン画面へ（戻り先付き）", async () => {
  fetchMock.mockResolvedValue(json({}, 401));
  const error = await editAction(
    post("/projects/1/tasks/2/edit", taskForm, { projectId: "1", taskId: "2" }),
  ).catch((e: unknown) => e);
  expect((error as Response).headers.get("location")).toBe(
    "/login?redirect=%2Fprojects%2F1%2Ftasks%2F2%2Fedit",
  );
});

test("タスクの詳細の action: intent でステータスとコメントを分ける", async () => {
  fetchMock.mockResolvedValue(json({ id: 2, status: "done" }));
  expect(
    await taskAction(
      post("/projects/1/tasks/2", { intent: "status", status: "done" }, {
        projectId: "1",
        taskId: "2",
      }),
    ),
  ).toEqual({ ok: true });
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
    status: "done",
  });

  fetchMock.mockResolvedValue(json({ id: 9 }, 201));
  expect(
    await taskAction(
      post("/projects/1/tasks/2", { intent: "comment", body: "見ました" }, {
        projectId: "1",
        taskId: "2",
      }),
    ),
  ).toEqual({ ok: true });
  expect(String(fetchMock.mock.calls[1][0])).toBe(
    "http://localhost:8787/api/tasks/2/comments",
  );
});

test("コメントの失敗は本文を返す（JS なしで送ったときに入力欄へ戻す）", async () => {
  fetchMock.mockResolvedValue(json({}, 503));
  const result = (await taskAction(
    post("/projects/1/tasks/2", { intent: "comment", body: "見ました" }, {
      projectId: "1",
      taskId: "2",
    }),
  )) as unknown as DataResult;
  expect(result.init?.status).toBe(503);
  expect(result.data).toMatchObject({
    ok: false,
    message: "保存できませんでした（503）",
    values: { body: "見ました" },
  });
});

test("知らない intent やステータスは 400（API は呼ばない）", async () => {
  for (const values of <Record<string, string>[]>[
    { intent: "delete" },
    { intent: "status", status: "archived" },
  ]) {
    const error = (await taskAction(
      post("/projects/1/tasks/2", values, { projectId: "1", taskId: "2" }),
    ).catch((e: unknown) => e)) as DataResult;
    expect(error.init?.status).toBe(400);
  }
  expect(fetchMock).not.toHaveBeenCalled();
});
