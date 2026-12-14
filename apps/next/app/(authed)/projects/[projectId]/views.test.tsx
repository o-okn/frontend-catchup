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
    />,
  );
  const link = screen.getByRole("link", { name: task.title });
  expect(link.getAttribute("href")).toBe("/projects/1/tasks/7");
  expect(screen.getByText("進行中")).toBeDefined();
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
