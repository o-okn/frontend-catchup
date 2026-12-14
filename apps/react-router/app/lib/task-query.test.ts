import { expect, test } from "vitest";
import { parseTaskQuery, toApiQuery, toSearchParams } from "./task-query";

const parse = (search: string) => parseTaskQuery(new URLSearchParams(search));

test("URL の検索パラメータを読む。既定値は undefined にする", () => {
  expect(
    parse("status=todo&assigneeId=user-ren&q=+画面+&sort=dueAt&order=asc&page=3"),
  ).toEqual({
    status: "todo",
    assigneeId: "user-ren",
    q: "画面",
    sort: "dueAt",
    order: "asc",
    page: 3,
  });
  // JS なしの GET のフォームは空の項目も送る
  expect(parse("q=&status=&assigneeId=&sort=createdAt&order=desc")).toEqual({});
});

test("知らない値は捨てる（API に投げて 400 にしない）", () => {
  expect(parse("status=archived&sort=id&order=up&page=-1")).toEqual({});
  expect(parse("page=1.5")).toEqual({});
  expect(parse("status=done&status=todo")).toEqual({ status: "done" });
  expect(parse(`q=${"a".repeat(150)}`).q).toHaveLength(100);
});

test("URL と API のクエリを作る", () => {
  expect(toSearchParams({}).toString()).toBe("");
  expect(toSearchParams({ status: "doing", page: 2 }).toString()).toBe(
    "status=doing&page=2",
  );
  expect(toApiQuery({ page: 2 })).toMatchObject({ page: "2", perPage: "10" });
});
