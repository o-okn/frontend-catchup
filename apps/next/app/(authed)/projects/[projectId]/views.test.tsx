import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { ProjectHeaderView } from "./project-header-view";
import { TaskListView } from "./task-list-view";
import {
  CommentListView,
  TaskDetailView,
} from "./tasks/[taskId]/task-detail-view";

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
  tags: [{ id: 1, name: "画面" }],
  createdAt: at,
  updatedAt: at,
};

test("プロジェクトの名前とメンバーを出す", () => {
  render(
    <ProjectHeaderView
      project={{
        id: 1,
        name: "社内ポータルの刷新",
        description: "",
        createdAt: at,
        updatedAt: at,
        members: [
          { id: "user-aoi", name: "佐藤 葵", email: "a", role: "owner" },
          { id: "user-ren", name: "鈴木 蓮", email: "r", role: "member" },
        ],
        tags: [],
      }}
    />,
  );
  expect(screen.getByRole("heading").textContent).toBe("社内ポータルの刷新");
  expect(screen.getByText("メンバー: 佐藤 葵、鈴木 蓮")).toBeDefined();
});

test("タスクの一覧は詳細へのリンク", () => {
  render(
    <TaskListView
      projectId={1}
      page={{ items: [task], page: 1, perPage: 20, total: 1, totalPages: 1 }}
      query={{}}
    />,
  );
  const link = screen.getByRole("link", { name: task.title });
  expect(link.getAttribute("href")).toBe("/projects/1/tasks/7");
  expect(screen.getByText("進行中・高・2026-12-20・佐藤 葵")).toBeDefined();
  expect(screen.queryByRole("navigation")).toBeNull();
});

test("ページ送りは絞り込みを残してページだけを変える", () => {
  render(
    <TaskListView
      projectId={1}
      page={{ items: [task], page: 2, perPage: 10, total: 25, totalPages: 3 }}
      query={{ status: "doing", q: "画面", page: 2 }}
    />,
  );
  expect(screen.getByRole("link", { name: "前へ" }).getAttribute("href")).toBe(
    "/projects/1?status=doing&q=%E7%94%BB%E9%9D%A2",
  );
  expect(screen.getByRole("link", { name: "次へ" }).getAttribute("href")).toBe(
    "/projects/1?status=doing&q=%E7%94%BB%E9%9D%A2&page=3",
  );
  expect(screen.getByText("2 / 3 ページ")).toBeDefined();
});

test("絞り込みで 0 件なら、そう出す", () => {
  render(
    <TaskListView
      projectId={1}
      page={{ items: [], page: 1, perPage: 10, total: 0, totalPages: 0 }}
      query={{ status: "done" }}
    />,
  );
  expect(screen.getByText("条件に合うタスクはありません")).toBeDefined();
});

test("タスクの詳細とコメント", () => {
  render(
    <>
      <TaskDetailView task={task} />
      <CommentListView
        comments={[
          {
            id: 1,
            taskId: 7,
            body: "見ました",
            createdAt: at,
            author: { id: "user-ren", name: "鈴木 蓮" },
          },
        ]}
      />
    </>,
  );
  expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
    task.title,
  );
  expect(screen.getByText("佐藤 葵")).toBeDefined();
  expect(screen.getByText("見ました")).toBeDefined();
});

test("タスクの詳細に編集へのリンクと、ステータスの欄に差し込む部品を出す", () => {
  render(
    <TaskDetailView task={task} statusControl={<button>完了にする</button>} />,
  );
  expect(
    screen.getByRole("link", { name: "編集" }).getAttribute("href"),
  ).toBe(`/projects/${task.projectId}/tasks/${task.id}/edit`);
  expect(screen.getByRole("button", { name: "完了にする" })).toBeDefined();
});
