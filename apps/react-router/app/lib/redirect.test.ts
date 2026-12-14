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
