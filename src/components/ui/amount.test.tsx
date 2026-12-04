import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Amount, toPence } from "./amount";

const shown = (value: number) => {
  const { container } = render(<Amount value={value} />);
  const span = container.querySelector("span")!;
  return { text: span.textContent, className: span.className };
};

describe("Amount", () => {
  it("shows zero as positive and green, however it was reached", () => {
    for (const zero of [0, -0, 0.1 + 0.2 - 0.3 - 1e-17, -1e-13, -0.004]) {
      expect(shown(zero), String(zero)).toEqual({
        text: "£0.00",
        className: "text-green-600",
      });
    }
  });

  it("shows negatives in red and positives in green", () => {
    expect(shown(-12.5)).toEqual({
      text: "-£12.50",
      className: "text-red-600",
    });
    expect(shown(12.5)).toEqual({
      text: "£12.50",
      className: "text-green-600",
    });
  });

  it("rounds to pence without a negative zero", () => {
    expect(Object.is(toPence(-0), 0)).toBe(true);
    expect(Object.is(toPence(-0.001), 0)).toBe(true);
    expect(toPence(-0.006)).toBe(-0.01);
    expect(toPence(1.005 + 1e-9)).toBe(1.01);
  });
});
