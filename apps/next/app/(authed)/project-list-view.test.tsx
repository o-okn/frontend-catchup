import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { ProjectListView } from "./project-list-view";

afterEach(cleanup);

const project = {
  id: 1,
  name: "社内ポータルの刷新",
  description: "お知らせと申請の画面を作り直す",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};

test("プロジェクトの名前と説明を並べる", () => {
  render(<ProjectListView projects={[project]} />);
  expect(screen.getByRole("listitem").textContent).toContain(project.name);
  expect(screen.getByText(project.description)).toBeDefined();
});

test("プロジェクトがなければそう書く", () => {
  render(<ProjectListView projects={[]} />);
  expect(screen.getByText("プロジェクトはまだありません")).toBeDefined();
});
