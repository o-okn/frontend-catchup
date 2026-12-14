import { afterEach, beforeEach, expect, test, vi } from "vitest";

const requestHeaders = new Headers();
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));

// 本物の redirect() は特別なエラーを投げて止まる。テストでは行き先だけを見る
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
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath }));

const { changeStatus, createTask, postComment, updateTask } = await import(
  "./task-actions"
);

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  requestHeaders.set("cookie", "better-auth.session_token=abc.def");
  requestHeaders.set("origin", "http://localhost:3001");
});
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  revalidatePath.mockReset();
});

const json = (body: unknown, status = 200) =>
  Response.json(body, { status });

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const taskForm = {
  title: "お知らせを出す",
  body: "",
  status: "doing",
  priority: "high",
  dueAt: "",
  assigneeId: "user-ren",
};

test("作成できる: Cookie と Origin を付けて POST し、古い画面を捨ててから詳細へ", async () => {
  fetchMock.mockResolvedValue(json({ id: 31, projectId: 1 }, 201));
  await expect(createTask(1, {}, form(taskForm))).rejects.toThrow(
    "redirect /projects/1/tasks/31",
  );
  const [input, init] = fetchMock.mock.calls[0];
  expect(String(input)).toBe("http://localhost:8787/api/projects/1/tasks");
  expect(init?.method).toBe("POST");
  const headers = new Headers(init?.headers);
  expect(headers.get("cookie")).toBe("better-auth.session_token=abc.def");
  expect(headers.get("origin")).toBe("http://localhost:3001");
  // 空の期限は null（なし）
  expect(JSON.parse(String(init?.body))).toEqual({
    title: "お知らせを出す",
    body: "",
    status: "doing",
    priority: "high",
    dueAt: null,
    assigneeId: "user-ren",
  });
  expect(revalidatePath).toHaveBeenCalledWith(
    "/(authed)/projects/[projectId]",
    "layout",
  );
});

test("API の 422 は入力欄ごとのエラーにし、送った値を返す（React がフォームを初期値に戻しても消えない）", async () => {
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
  const state = await createTask(1, {}, form({ ...taskForm, title: "  " }));
  expect(state.message).toBe("入力を確かめてください");
  expect(state.fieldErrors).toEqual({ title: "Too small" });
  expect(state.values?.title).toBe("  ");
  expect(revalidatePath).not.toHaveBeenCalled();
});

test("編集できる: PATCH して詳細へ", async () => {
  fetchMock.mockResolvedValue(json({ id: 2, projectId: 1 }));
  await expect(updateTask(1, 2, {}, form(taskForm))).rejects.toThrow(
    "redirect /projects/1/tasks/2",
  );
  const [input, init] = fetchMock.mock.calls[0];
  expect(String(input)).toBe("http://localhost:8787/api/tasks/2");
  expect(init?.method).toBe("PATCH");
});

test("401 はログイン画面へ", async () => {
  fetchMock.mockResolvedValue(json({}, 401));
  await expect(updateTask(1, 2, {}, form(taskForm))).rejects.toThrow(
    "redirect /login",
  );
});

test("bind した ID はブラウザから書き換えられるので、正の整数でなければ API を呼ばない", async () => {
  await expect(createTask(-1, {}, form(taskForm))).rejects.toThrow(
    "ID が不正です",
  );
  await expect(
    changeStatus("1; drop" as unknown as number, "done"),
  ).rejects.toThrow("ID が不正です");
  expect(fetchMock).not.toHaveBeenCalled();
});

test("ステータスを変える: 知らない値は送らない、成功したら画面を描き直す", async () => {
  expect(await changeStatus(2, "archived")).toEqual({
    error: "ステータスが不正です",
  });
  expect(fetchMock).not.toHaveBeenCalled();

  fetchMock.mockResolvedValue(json({ id: 2, status: "done" }));
  expect(await changeStatus(2, "done")).toEqual({});
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
    status: "done",
  });
  expect(revalidatePath).toHaveBeenCalledTimes(1);
});

test("コメントの失敗は理由を返す（楽観的に出したコメントは消える）", async () => {
  fetchMock.mockResolvedValue(json({}, 503));
  expect(await postComment(2, "よろしく")).toEqual({
    error: "保存できませんでした（503）",
  });
  expect(revalidatePath).not.toHaveBeenCalled();
});
