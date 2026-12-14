import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@solidjs/testing-library";
import ReactivityLab from "./ReactivityLab";

describe("リアクティビティの実験", () => {
  it("100 件を描き、切り替えると完了数とタイトルが変わる", () => {
    render(() => <ReactivityLab />);
    expect(screen.getAllByRole("listitem")).toHaveLength(100);
    expect(screen.getByTestId("completed").textContent).toBe("完了 33 / 100");
    expect(document.title).toBe("完了 33 件 | リアクティビティ");

    fireEvent.click(screen.getByText("タスク 1 を切り替える"));
    expect(screen.getByTestId("completed").textContent).toBe("完了 34 / 100");
    expect(document.title).toBe("完了 34 件 | リアクティビティ");
    expect(screen.getByRole("checkbox", { name: "タスク 1" })).toHaveProperty("checked", true);

    fireEvent.click(screen.getByText("関係ないカウンター: 0"));
    expect(screen.getByText("関係ないカウンター: 1")).toBeTruthy();
  });
});
