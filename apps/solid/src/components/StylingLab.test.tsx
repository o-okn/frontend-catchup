import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import StylingLab from "./StylingLab";

afterEach(cleanup);

describe("スタイリングの実験", () => {
  it("見出しとカード 3 枚を描き、押したカードに選択が移る", () => {
    render(() => <StylingLab />);
    expect(screen.getByTestId("page-title").textContent).toBe("スタイリングの実験（SolidStart）");
    const cards = screen.getAllByTestId("card");
    expect(cards).toHaveLength(3);
    expect(cards.map(card => card.getAttribute("aria-pressed"))).toEqual(["true", "false", "false"]);

    fireEvent.click(cards[1]);
    expect(cards.map(card => card.getAttribute("aria-pressed"))).toEqual(["false", "true", "false"]);
  });

  it("強調の色を切り替えると、選択中のカードの枠の色が変わる", () => {
    render(() => <StylingLab />);
    const cards = screen.getAllByTestId("card");
    // jsdom は色を rgb() に直して返す
    expect(cards[0].style.borderColor).toBe("rgb(180, 83, 9)");
    expect(cards[1].style.borderColor).toBe("");

    fireEvent.click(screen.getByTestId("accent"));
    expect(cards[0].style.borderColor).toBe("rgb(124, 58, 237)");
    expect(screen.getByTestId("accent").textContent).toContain("紫");
  });
});
