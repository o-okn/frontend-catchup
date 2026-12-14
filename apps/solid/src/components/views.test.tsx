import { describe, expect, it, vi } from "vitest";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { fireEvent, render, screen } from "@solidjs/testing-library";
import type { JSX } from "solid-js";
import NotFound from "./NotFound";
import ProjectList from "./ProjectList";
import RouteError from "./RouteError";
import { CommentList, TaskDetail } from "./TaskDetail";
import TaskList from "./TaskList";

const task = {
  id: 3,
  projectId: 1,
  title: "トップページのデザイン案",
  body: "本文",
  status: "doing" as const,
  priority: "high" as const,
  dueAt: null,
  assignee: { id: "user-aoi", name: "佐藤 葵" },
  tags: [{ id: 1, name: "デザイン" }],
  createdAt: "",
  updatedAt: ""
};

// <A> はルーターの中でしか描けないので、メモリのルーターの 1 つのルートとして描く
// （@solidjs/testing-library の location は子をルートの定義として渡さないため、Router 1.0 では使えない）
const renderInRouter = (ui: () => JSX.Element, path: string) => {
  const history = createMemoryHistory();
  history.set({ value: path, scroll: false, replace: true });
  return render(() => (
    <MemoryRouter history={history}>
      <Route path="*" component={ui} />
    </MemoryRouter>
  ));
};

describe("<ProjectList />", () => {
  it("プロジェクトの詳細へのリンクを並べる", async () => {
    renderInRouter(
      () => (
        <ProjectList
          projects={[
            { id: 1, name: "Web サイトのリニューアル", description: "説明 1", createdAt: "", updatedAt: "" },
            { id: 2, name: "社内ツール", description: "説明 2", createdAt: "", updatedAt: "" }
          ]}
        />
      ),
      "/"
    );

    // ルーターの中では非同期に描かれるので、最初は find で待つ
    expect(await screen.findAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "社内ツール" })).toHaveAttribute("href", "/projects/2");
  });
});

describe("<TaskList />", () => {
  const page = (total: number, current = 1) => ({
    items: total > 0 ? [task] : [],
    page: current,
    perPage: 10,
    total,
    totalPages: Math.ceil(total / 10)
  });

  it("タスクの詳細へのリンクと、ステータス・優先度・担当者を並べる", async () => {
    renderInRouter(() => <TaskList projectId={1} page={page(1)} query={{}} />, "/projects/1");

    expect(await screen.findByText("タスク（1 件）")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "トップページのデザイン案" })).toHaveAttribute(
      "href",
      "/projects/1/tasks/3"
    );
    expect(screen.getByText("進行中・高・佐藤 葵")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "タスクを作る" })).toHaveAttribute("href", "/projects/1/tasks/new");
    expect(screen.queryByRole("navigation", { name: "ページ送り" })).not.toBeInTheDocument();
  });

  it("ページ送りのリンクは、絞り込みを残してページだけを変える", async () => {
    renderInRouter(
      () => <TaskList projectId={1} page={page(21, 2)} query={{ status: "doing", page: 2 }} />,
      "/projects/1?status=doing&page=2"
    );

    expect(await screen.findByText("2 / 3 ページ")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "前へ" })).toHaveAttribute("href", "/projects/1?status=doing");
    expect(screen.getByRole("link", { name: "次へ" })).toHaveAttribute(
      "href",
      "/projects/1?status=doing&page=3"
    );
  });

  it.each([
    [{ status: "done" as const }, page(0), "条件に合うタスクはありません"],
    [{}, page(0), "タスクはまだありません"],
    [{ page: 9 }, { ...page(16), items: [], page: 9 }, "このページにはタスクがありません"]
  ])("0 件の文言（%j）", async (query, body, text) => {
    renderInRouter(() => <TaskList projectId={1} page={body} query={query} />, "/projects/1");

    expect(await screen.findByText(text)).toBeInTheDocument();
  });
});

describe("<TaskDetail /> と <CommentList />", () => {
  it("タスクの項目と、タスクの一覧へ戻るリンクを出す", async () => {
    renderInRouter(() => <TaskDetail task={task} />, "/projects/1/tasks/3");

    expect(await screen.findByRole("heading", { name: "トップページのデザイン案" })).toBeInTheDocument();
    expect(screen.getByText("高")).toBeInTheDocument();
    expect(screen.getByText("デザイン")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "タスクの一覧へ" })).toHaveAttribute("href", "/projects/1");
    expect(screen.getByRole("link", { name: "編集" })).toHaveAttribute("href", "/projects/1/tasks/3/edit");
  });

  it("ステータスの欄に、差し込んだ部品（ステータスを変えるボタン）を出す", async () => {
    const view = renderInRouter(
      () => <TaskDetail task={task} statusControl={<button type="button">完了にする</button>} />,
      "/projects/1/tasks/3"
    );

    const button = await view.findByRole("button", { name: "完了にする" });
    expect(button.closest("dd")).toHaveTextContent(/^完了にする$/);
  });

  it("コメントがなければ、そう出す", () => {
    const view = render(() => <CommentList comments={[]} />);

    expect(view.getByText("コメント（0 件）")).toBeInTheDocument();
    expect(view.getByText("コメントはまだありません")).toBeInTheDocument();
  });
});

describe("<NotFound /> と <RouteError />", () => {
  it("何が見つからないかを出す", async () => {
    renderInRouter(() => <NotFound what="プロジェクト" />, "/projects/999");

    expect(await screen.findByRole("alert")).toHaveTextContent("プロジェクトが見つかりません。");
  });

  it("エラーの理由と「もう一度」を出す", () => {
    const retry = vi.fn();
    const view = render(() => (
      <RouteError error={new Error("意図的な失敗です")} what="タスク" retry={retry} />
    ));

    expect(view.getByRole("alert")).toHaveTextContent("タスクを読み込めませんでした: 意図的な失敗です");
    fireEvent.click(view.getByRole("button", { name: "もう一度" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
