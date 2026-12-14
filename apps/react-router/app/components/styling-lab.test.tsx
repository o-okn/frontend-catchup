import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { StylingLab } from "./styling-lab";

afterEach(cleanup);

test("見出しとカード 3 枚を描き、押したカードに選択が移る", () => {
  render(<StylingLab />);
  expect(screen.getByTestId("page-title").textContent).toBe("スタイリングの実験（React Router）");
  const cards = screen.getAllByTestId("card");
  expect(cards).toHaveLength(3);
  expect(cards.map((card) => card.getAttribute("aria-pressed"))).toEqual([
    "true",
    "false",
    "false",
  ]);

  act(() => fireEvent.click(cards[1]));
  expect(cards.map((card) => card.getAttribute("aria-pressed"))).toEqual([
    "false",
    "true",
    "false",
  ]);
});

test("強調の色を切り替えると、選択中のカードの枠の色が変わる", () => {
  render(<StylingLab />);
  const [first, second] = screen.getAllByTestId("card");
  expect(first.style.borderColor).toBe("rgb(180, 83, 9)");
  expect(second.style.borderColor).toBe("");

  act(() => fireEvent.click(screen.getByTestId("accent")));
  expect(first.style.borderColor).toBe("rgb(124, 58, 237)");
  expect(screen.getByTestId("accent").textContent).toBe("強調の色を切り替える（今: 紫）");
});
