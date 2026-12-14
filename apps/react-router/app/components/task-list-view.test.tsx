import { cleanup, render, screen } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { afterEach, expect, test } from "vitest";
import { TaskListView } from "./task-list-view";

afterEach(cleanup);

const at = "2026-12-01T00:00:00.000Z";
const task = {
  id: 7,
  projectId: 1,
  title: "お知らせ一覧の画面を作る",
  body: "一覧と詳細",
  status: "doing" as const,
  priority: "high" as const,
  dueAt: "2026-12-20",
  assignee: { id: "user-aoi", name: "佐藤 葵" },
  tags: [],
  createdAt: at,
  updatedAt: at,
};

// <Link> はルーターの中でしか描けないので、部品だけを描くルートに入れる
function renderInRouter(ui: React.ReactNode) {
  const Stub = createRoutesStub([{ path: "/", Component: () => ui }]);
  render(<Stub initialEntries={["/"]} />);
}

test("ページ送りは絞り込みを残してページだけを変える", async () => {
  renderInRouter(
    <TaskListView
      projectId={1}
      page={{ items: [task], page: 2, perPage: 10, total: 25, totalPages: 3 }}
      query={{ status: "doing", page: 2 }}
    />,
  );
  const prev = await screen.findByRole("link", { name: "前へ" });
  expect(prev.getAttribute("href")).toBe("/projects/1?status=doing");
  expect(screen.getByRole("link", { name: "次へ" }).getAttribute("href")).toBe(
    "/projects/1?status=doing&page=3",
  );
  expect(screen.getByText("進行中・高・2026-12-20・佐藤 葵")).toBeDefined();
});

test("絞り込みで 0 件なら、そう出す", async () => {
  renderInRouter(
    <TaskListView
      projectId={1}
      page={{ items: [], page: 1, perPage: 10, total: 0, totalPages: 0 }}
      query={{ status: "done" }}
    />,
  );
  expect(await screen.findByText("条件に合うタスクはありません")).toBeDefined();
  expect(screen.queryByRole("navigation")).toBeNull();
});
