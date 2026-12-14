import { expect, test } from "vitest";
import { parseTaskForm, toFieldErrors } from "./task-form";

test("フォームの値を API の本文にする。知らない選択肢は送らず、空の期限・担当者は null", () => {
  const data = new FormData();
  data.set("title", "タイトル");
  data.set("status", "archived");
  data.set("priority", "low");
  const { json, values } = parseTaskForm(data);
  expect(json).toEqual({
    title: "タイトル",
    body: "",
    status: undefined,
    priority: "low",
    dueAt: null,
    assigneeId: null,
  });
  expect(values.status).toBe("archived");
});

test("422 の issues を入力欄ごとに分け、入力欄にないものは全体へ", () => {
  expect(
    toFieldErrors([
      { path: "title", message: "短すぎる" },
      { path: "title", message: "2 つ目" },
      { path: "tagIds.0", message: "このプロジェクトにないタグ" },
    ]),
  ).toEqual({
    fieldErrors: { title: "短すぎる" },
    others: ["このプロジェクトにないタグ"],
  });
});
