import { cleanup, render, screen } from "@testing-library/react";
import { createRoutesStub } from "react-router";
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

// <Link> はルーターの中でしか描けない。createRoutesStub で部品だけを入れたルーターを作る
function renderInRouter(ui: React.ReactNode) {
  const Stub = createRoutesStub([{ path: "/", Component: () => ui }]);
  render(<Stub initialEntries={["/"]} />);
}

test("プロジェクトの名前と説明を並べ、詳細へリンクする", async () => {
  renderInRouter(<ProjectListView projects={[project]} />);
  const link = await screen.findByRole("link", { name: project.name });
  expect(link.getAttribute("href")).toBe("/projects/1");
  expect(screen.getByText(project.description)).toBeDefined();
});

test("プロジェクトがなければそう書く", async () => {
  renderInRouter(<ProjectListView projects={[]} />);
  expect(await screen.findByText("プロジェクトはまだありません")).toBeDefined();
});
