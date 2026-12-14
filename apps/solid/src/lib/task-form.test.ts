import { describe, expect, it } from "vitest";
import { parseFormId, textContent, toFieldErrors, toTaskJson, toTaskValues } from "./task-form";

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

describe("フォームの値 → API の本文", () => {
  it("空の期限・担当者は null、知らないステータス・優先度は送らない（API の既定に任せる）", () => {
    const values = toTaskValues(
      form({ title: "タイトル", body: "", status: "archived", priority: "high", dueAt: "", assigneeId: "" })
    );
    expect(toTaskJson(values)).toEqual({
      title: "タイトル",
      body: "",
      status: undefined,
      priority: "high",
      dueAt: null,
      assigneeId: null
    });
  });

  it("URLSearchParams（enctype が既定のフォーム）と Map（JS なしで戻った送信）からも読める", () => {
    expect(toTaskValues(new URLSearchParams("title=a&dueAt=2027-01-15")).dueAt).toBe("2027-01-15");
    expect(toTaskValues(new Map([["title", "b"]])).title).toBe("b");
    expect(toTaskValues(new Map()).title).toBe("");
  });

  it("hidden の ID は正の整数だけを通す", () => {
    expect(parseFormId(form({ id: "12" }), "id")).toBe(12);
    for (const bad of ["0", "-1", "1.5", "abc", "", "01"]) {
      expect(parseFormId(form({ id: bad }), "id")).toBeUndefined();
    }
  });
});

describe("toFieldErrors", () => {
  it("422 の issues を入力欄ごとに振り分け、入力欄にないものは別にする", () => {
    expect(
      toFieldErrors([
        { path: "title", message: "Too small" },
        { path: "title", message: "2 つ目は捨てる" },
        { path: "assigneeId", message: "メンバーではありません" },
        { path: "tagIds.0", message: "タグがありません" }
      ])
    ).toEqual({
      fieldErrors: { title: "Too small", assigneeId: "メンバーではありません" },
      others: ["タグがありません"]
    });
  });
});

describe("textContent", () => {
  it("空なら付けない（サーバーが空白 1 文字を出さないように）", () => {
    expect(textContent("")).toEqual({});
    expect(textContent("本文")).toEqual({ textContent: "本文" });
  });
});
