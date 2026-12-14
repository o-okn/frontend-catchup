import { expect, test } from "vitest";
import { safeRedirect } from "./redirect";

test("アプリの中のパスはそのまま", () => {
  expect(safeRedirect("/projects/1?tab=tasks")).toBe("/projects/1?tab=tasks");
});

test("外のサイトや空はトップに", () => {
  expect(safeRedirect("https://evil.example.com")).toBe("/");
  expect(safeRedirect("//evil.example.com")).toBe("/");
  expect(safeRedirect("/\\evil.example.com")).toBe("/");
  expect(safeRedirect(null)).toBe("/");
});

test("タブ・改行・制御文字を挟んだ戻り先もトップに", () => {
  // ブラウザは URL を解析するときにタブ・改行を取り除くので、/\t/evil.example.com は //evil.example.com になる
  expect(new URL("/\t/evil.example.com", "http://localhost").host).toBe("evil.example.com");
  expect(safeRedirect("/\t/evil.example.com")).toBe("/");
  expect(safeRedirect("/\n/evil.example.com")).toBe("/");
  expect(safeRedirect("/\r/evil.example.com")).toBe("/");
  expect(safeRedirect("/\u0000/evil.example.com")).toBe("/");
  expect(safeRedirect("/\u007f/evil.example.com")).toBe("/");
  expect(safeRedirect("/projects\\evil")).toBe("/");
});
