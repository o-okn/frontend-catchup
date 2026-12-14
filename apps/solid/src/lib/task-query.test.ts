import { describe, expect, it } from "vitest";
import { parseTaskQuery, toApiQuery, toSearchString } from "./task-query";

describe("parseTaskQuery", () => {
  it("URL の検索パラメータを読む。既定値は undefined にする", () => {
    expect(
      parseTaskQuery({ status: "todo", assigneeId: "user-ren", q: " 画面 ", sort: "dueAt", order: "asc", page: "3" })
    ).toEqual({ status: "todo", assigneeId: "user-ren", q: "画面", sort: "dueAt", order: "asc", page: 3 });
    // JS なしの GET のフォームは空の項目も送る
    expect(
      toSearchString(parseTaskQuery({ q: "", status: "", assigneeId: "", sort: "createdAt", order: "desc" }))
    ).toBe("");
  });

  it("知らない値は捨てる（API に投げて 400 にしない）", () => {
    expect(toSearchString(parseTaskQuery({ status: "archived", sort: "id", order: "up", page: "-1" }))).toBe("");
    expect(parseTaskQuery({ page: "1.5" }).page).toBeUndefined();
    expect(parseTaskQuery({ status: ["done", "todo"] }).status).toBe("done");
    expect(parseTaskQuery({ q: "a".repeat(150) }).q).toHaveLength(100);
    // サーバー関数の引数は型どおりとは限らない
    expect(toSearchString(parseTaskQuery({ status: 1, q: { x: 1 }, page: 2 }))).toBe("");
  });

  it("URL と API のクエリを作る", () => {
    expect(toSearchString({})).toBe("");
    expect(toSearchString({ status: "doing", page: 2 })).toBe("?status=doing&page=2");
    expect(toApiQuery({ page: 2 })).toMatchObject({ page: "2", perPage: "10" });
  });
});
