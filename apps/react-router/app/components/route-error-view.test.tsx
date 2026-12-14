import { cleanup, render, screen } from "@testing-library/react";
import { createRoutesStub, data } from "react-router";
import { afterEach, expect, test } from "vitest";
import { RouteErrorView } from "./route-error-view";

afterEach(cleanup);

// loader が投げたものを、そのルートの ErrorBoundary が受けて描く
function renderFailingRoute(thrown: unknown) {
  const Stub = createRoutesStub([
    {
      path: "/",
      Component: () => <p>描かれないはず</p>,
      loader: () => {
        throw thrown;
      },
      ErrorBoundary: ({ error }: { error: unknown }) => (
        <RouteErrorView error={error} />
      ),
    },
  ]);
  render(<Stub initialEntries={["/"]} />);
}

test("404 は「見つかりません」と一覧へのリンク", async () => {
  renderFailingRoute(data("タスクが見つかりません", { status: 404 }));
  expect(await screen.findByText("タスクが見つかりません")).toBeDefined();
  expect(screen.getByRole("link").getAttribute("href")).toBe("/");
});

test("それ以外はメッセージと「もう一度」", async () => {
  renderFailingRoute(
    data("タスクを読み込めませんでした（503）", { status: 503 }),
  );
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("タスクを読み込めませんでした（503）");
  expect(screen.getByRole("button", { name: "もう一度" })).toBeDefined();
});
