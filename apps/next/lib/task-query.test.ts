import { expect, test } from "vitest";
import { parseTaskQuery, toApiQuery, toSearchString } from "./task-query";

test("URL の検索パラメータを読む。既定値は undefined にする", () => {
  expect(
    parseTaskQuery({
      status: "todo",
      assigneeId: "user-ren",
      q: " 画面 ",
      sort: "dueAt",
      order: "asc",
      page: "3",
    }),
  ).toEqual({
    status: "todo",
    assigneeId: "user-ren",
    q: "画面",
    sort: "dueAt",
    order: "asc",
    page: 3,
  });
  expect(
    parseTaskQuery({ sort: "createdAt", order: "desc", page: "1", q: "" }),
  ).toEqual({});
});

test("知らない値は捨てる（API に投げて 400 にしない）", () => {
  expect(
    parseTaskQuery({
      status: "archived",
      sort: "id",
      order: "up",
      page: "-1",
      assigneeId: "",
    }),
  ).toEqual({});
  expect(parseTaskQuery({ page: "1.5" })).toEqual({});
  expect(parseTaskQuery({ status: ["done", "todo"] })).toEqual({ status: "done" });
  expect(parseTaskQuery({ q: "a".repeat(150) }).q).toHaveLength(100);
});

test("URL と API のクエリを作る", () => {
  expect(toSearchString({})).toBe("");
  expect(toSearchString({ status: "doing", page: 2 })).toBe(
    "?status=doing&page=2",
  );
  expect(toApiQuery({ page: 2 })).toMatchObject({ page: "2", perPage: "10" });
});
