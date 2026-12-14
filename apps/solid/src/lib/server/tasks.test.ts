import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// getRequestEvent はリクエストの文脈（SolidStart のサーバー）でしか値を返さないので差し替える
const request = vi.hoisted(() => ({ headers: {} as Record<string, string> }));
vi.mock("solid-js/web", async importOriginal => ({
  ...(await importOriginal<typeof import("solid-js/web")>()),
  getRequestEvent: () => ({
    request: new Request("http://localhost:3005/_server", { headers: request.headers }),
    response: { headers: new Headers() }
  })
}));

const { saveComment, saveNewTask, saveStatus, saveTask } = await import("./tasks");

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  request.headers = {
    cookie: "better-auth.session_token=abc.def",
    origin: "http://localhost:3005",
    referer: "http://localhost:3005/projects/1/tasks/new"
  };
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
const sent = (i = 0) => new Request(fetchMock.mock.calls[i]![0], fetchMock.mock.calls[i]![1]);
// action の結果（json() の Response）の中身。ルーターは customBody で読む
const bodyOf = (res: unknown) => (res as { customBody: () => unknown }).customBody();
// redirect は Response を投げる
const thrown = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as Response;
  }
  throw new Error("投げなかった");
};
const taskForm = { projectId: "1", title: "新しいタスク", body: "", status: "todo", priority: "high", dueAt: "", assigneeId: "user-ren" };

describe("saveNewTask", () => {
  it("Cookie と Origin を付けて POST し、作ったタスクの詳細へ redirect する", async () => {
    fetchMock.mockResolvedValue(Response.json({ id: 31, projectId: 1 }, { status: 201 }));

    const res = await thrown(saveNewTask(form(taskForm)));

    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/projects/1/tasks/31");
    // revalidate を付けない＝ブラウザのルーターは持っている query を全部古いことにする
    expect(res.headers.has("X-Revalidate")).toBe(false);
    const req = sent();
    expect(req.method).toBe("POST");
    expect(new URL(req.url).pathname).toBe("/api/projects/1/tasks");
    expect(req.headers.get("cookie")).toBe("better-auth.session_token=abc.def");
    expect(req.headers.get("origin")).toBe("http://localhost:3005");
    expect(await req.json()).toEqual({
      title: "新しいタスク",
      body: "",
      status: "todo",
      priority: "high",
      dueAt: null,
      assigneeId: "user-ren"
    });
  });

  it("422 は入力欄ごとのエラーと送った値を返し、どの query も読み直させない", async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        { error: { code: "validation_failed", message: "x", issues: [{ path: "title", message: "Too small" }] } },
        { status: 422 }
      )
    );

    const res = await saveNewTask(form({ ...taskForm, title: "  ", body: "残す" }));

    expect(bodyOf(res)).toMatchObject({
      ok: false,
      message: "入力を確かめてください",
      fieldErrors: { title: "Too small" },
      values: { title: "  ", body: "残す", priority: "high" }
    });
    expect((res as Response).headers.get("X-Revalidate")).toBe("");
  });

  it("401 は、フォームを送ってきたページを戻り先にしてログイン画面へ", async () => {
    fetchMock.mockResolvedValue(Response.json({ error: { code: "unauthorized", message: "x" } }, { status: 401 }));

    const res = await thrown(saveNewTask(form(taskForm)));

    expect(res.headers.get("Location")).toBe("/login?redirect=%2Fprojects%2F1%2Ftasks%2Fnew");
  });

  it("hidden のプロジェクトの ID が不正なら API を呼ばない", async () => {
    const res = await saveNewTask(form({ ...taskForm, projectId: "abc" }));

    expect(bodyOf(res)).toMatchObject({ ok: false, message: "不正な送信です" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("saveTask", () => {
  it("PATCH して詳細へ redirect する", async () => {
    fetchMock.mockResolvedValue(Response.json({ id: 3, projectId: 1 }));

    const res = await thrown(saveTask(form({ ...taskForm, taskId: "3" })));

    expect(res.headers.get("Location")).toBe("/projects/1/tasks/3");
    expect(sent().method).toBe("PATCH");
    expect(new URL(sent().url).pathname).toBe("/api/tasks/3");
  });

  it("403・404 は「見つかりません」", async () => {
    fetchMock.mockResolvedValue(Response.json({ error: { code: "forbidden", message: "x" } }, { status: 403 }));

    const res = await saveTask(form({ ...taskForm, taskId: "3" }));

    expect(bodyOf(res)).toMatchObject({ message: "見つかりません（削除されたか、メンバーではありません）" });
  });
});

describe("saveStatus", () => {
  it("ステータスだけを PATCH し、成功したら何も返さない（ルーターが今の画面を読み直す）", async () => {
    fetchMock.mockResolvedValue(Response.json({ id: 3 }));

    expect(await saveStatus(form({ taskId: "3", status: "done" }))).toBeUndefined();
    expect(await sent().json()).toEqual({ status: "done" });
  });

  it("知らないステータスは API を呼ばない", async () => {
    const res = await saveStatus(form({ taskId: "3", status: "archived" }));

    expect(bodyOf(res)).toMatchObject({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("saveComment", () => {
  it("本文を POST する。失敗したら送った本文を返す", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ id: 1 }, { status: 201 }));
    expect(await saveComment(form({ taskId: "3", body: "よろしく" }))).toBeUndefined();
    expect(new URL(sent().url).pathname).toBe("/api/tasks/3/comments");

    fetchMock.mockResolvedValueOnce(Response.json({ error: { code: "x", message: "x" } }, { status: 503 }));
    const res = await saveComment(form({ taskId: "3", body: "もう一度" }));
    expect(bodyOf(res)).toMatchObject({ message: "保存できませんでした（503）", values: { body: "もう一度" } });
  });
});
