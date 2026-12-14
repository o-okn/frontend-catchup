import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { StylingLab } from "./styling-lab";

afterEach(cleanup);

const pressed = () => screen.getAllByTestId("card").map((card) => card.getAttribute("aria-pressed"));

test("見出しとカード 3 枚を描き、カード 1 が選択中", () => {
  render(<StylingLab />);
  expect(screen.getByTestId("page-title").textContent).toBe("スタイリングの実験（Next.js）");
  expect(screen.getAllByTestId("card-title").map((el) => el.textContent)).toEqual(["カード 1", "カード 2", "カード 3"]);
  expect(pressed()).toEqual(["true", "false", "false"]);
});

test("カードを押すと選択が移り、強調の色はスタイルで当たる", () => {
  render(<StylingLab />);
  const cards = screen.getAllByTestId("card");
  act(() => fireEvent.click(cards[1]!));
  expect(pressed()).toEqual(["false", "true", "false"]);
  expect(cards[1]!.style.borderColor).toBe("rgb(180, 83, 9)");
  expect(cards[0]!.style.borderColor).toBe("");

  act(() => fireEvent.click(screen.getByTestId("accent")));
  expect(screen.getByTestId("accent").textContent).toContain("紫");
  expect(cards[1]!.style.borderColor).toBe("rgb(124, 58, 237)");
});
